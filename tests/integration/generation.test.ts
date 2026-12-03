import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from '@/lib/db';
import { startRun } from '@/lib/game';
import { player, stubServices } from './helpers';

// Live mode with Google News and Gemini stubbed: checks how many AI
// requests real play actually costs.

// Cool-offs on failing models are stored in the database and would leak
// from one test into the next.
const clearBlocks = () => sql(`delete from gen_locks where key like 'quota:%'`);

beforeEach(async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_DAILY_BUDGET = '100';
  await clearBlocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_DAILY_BUDGET;
});

describe('budgeted generation', () => {
  it('shares one daily edition request per country and reserves Flash for it', async () => {
    const log = stubServices();
    await startRun(await player(), 'daily');
    await startRun(await player(), 'daily');
    expect(log.gemini).toHaveLength(1);
    expect(log.gemini[0].model).toBe('gemini-flash-latest');
    expect(log.gemini[0].topics).toEqual([['top', expect.any(Number)]]);
  });

  it('covers all missing training topics in a single Flash-Lite request, then reuses them', async () => {
    const log = stubServices();
    const interests = ['housing', 'politics', 'health'];
    await startRun(await player({ interests }), 'train');
    await startRun(await player({ interests }), 'train');
    const training = log.gemini.filter((g) => !g.topics.some(([t]) => t === 'top'));
    expect(training).toHaveLength(1);
    expect(training[0].model).toBe('gemini-flash-lite-latest');
    expect(training[0].topics.map(([t]) => t).sort()).toEqual([...interests].sort());
  });

  it('drops fakes that name a real person', async () => {
    stubServices();
    await startRun(await player(), 'train');
    const named = await sql(`select 1 from items where headline like '%naming a real person%'`);
    expect(named).toHaveLength(0);
  });

  it('skips a model for the day after a daily-quota error', async () => {
    const log = stubServices({ failModel: 'gemini-flash-latest' });
    await startRun(await player({ country: 'AR' }), 'daily');
    await startRun(await player({ country: 'CO' }), 'daily');
    const flashCalls = log.gemini.filter((g) => g.model.startsWith('gemini-flash-latest'));
    expect(flashCalls).toHaveLength(1);
    expect(log.gemini.filter((g) => g.model === 'gemini-flash-lite-latest')).toHaveLength(2);
  });

  it('stops calling Gemini once the daily budget is spent', async () => {
    process.env.GEMINI_DAILY_BUDGET = '1';
    await sql('delete from ai_usage');
    const log = stubServices();
    await startRun(await player({ country: 'US', locale: 'en' }), 'daily');
    await startRun(await player({ country: 'GB', locale: 'en' }), 'daily');
    expect(log.gemini).toHaveLength(1);
  });
});

describe('a failing daily model', () => {
  const dailyBuckets = async () => sql<{ n: number }>(
    `select count(*)::int as n from daily_sets`,
  );

  // One country per case: a saved daily edition is reused for the whole day.
  const cases = [['forbidden', 'PE'], ['invalid_json', 'CL'], ['empty', 'EC'], ['timeout', 'BO']] as const;
  for (const [kind, country] of cases) {
    it(`falls back to Flash-Lite when Flash answers with: ${kind}`, async () => {
      const log = stubServices({ badModel: { model: 'gemini-flash-latest', kind } });
      const run = await startRun(await player({ country }), 'daily');
      const kinds = await sql<{ kind: string }>(
        `select kind from items where id = any($1)`, [run.items.map((i) => i.id)],
      );
      expect(kinds.filter((k) => k.kind === 'fake').length).toBeGreaterThanOrEqual(2);
      expect(log.gemini.some((g) => g.model === 'gemini-flash-lite-latest')).toBe(true);
    });
  }

  it('stops asking a model that timed out, so the next country does not wait for it again', async () => {
    const log = stubServices({ badModel: { model: 'gemini-flash-latest', kind: 'timeout' } });
    await startRun(await player({ country: 'PY' }), 'daily');
    await startRun(await player({ country: 'VE' }), 'daily');
    const flashCalls = log.gemini.filter((g) => g.model.startsWith('gemini-flash-latest'));
    expect(flashCalls).toHaveLength(1);
  });

  it('does not save a daily edition that has no fakes, so the next player retries', async () => {
    // Both models unusable: the round is still playable (real headlines)...
    stubServices({ failModel: 'gemini-flash-latest' });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/rss')) {
        const items = Array.from({ length: 10 }, (_, i) =>
          `<item><title>Real headline ${i} about current affairs - Outlet</title><link>https://example.org/${crypto.randomUUID()}</link>
           <pubDate>${new Date().toUTCString()}</pubDate><source url="https://example.org">Outlet</source></item>`).join('');
        return new Response(`<rss><channel>${items}</channel></rss>`, { status: 200 });
      }
      return new Response(JSON.stringify({ error: { code: 500, message: 'boom' } }), { status: 500 });
    }));
    const before = (await dailyBuckets())[0].n;
    const run = await startRun(await player({ country: 'UY' }), 'daily');
    expect(run.items).toHaveLength(5);
    // ...but the set was not saved for the day.
    expect((await dailyBuckets())[0].n).toBe(before);
    // Once the AI works again (and the cool-off has passed), the next player
    // gets a proper edition.
    await clearBlocks();
    stubServices();
    const next = await startRun(await player({ country: 'UY' }), 'daily');
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [next.items.map((i) => i.id)]);
    expect(kinds.filter((k) => k.kind === 'fake').length).toBeGreaterThanOrEqual(2);
  });
  it('records why a round ended up without fakes', async () => {
    await sql(`delete from gen_problems`);
    // No Flash fallback, so the only model's empty reply leaves no fakes.
    process.env.GEMINI_DAILY_MODEL = '';
    stubServices({ badModel: { model: 'gemini-flash-lite-latest', kind: 'empty' } });
    try {
      await startRun(await player({ country: 'IT', locale: 'en' }), 'train');
    } finally {
      delete process.env.GEMINI_DAILY_MODEL;
    }
    const rows = await sql<{ segment: string; stage: string; detail: string }>(
      `select segment, stage, detail from gen_problems order by id`,
    );
    expect(rows.map((r) => r.stage)).toEqual([
      'generation skipped', 'training round served without fakes',
    ]);
    expect(rows[0].segment).toBe('en-IT');
    expect(rows[0].detail).toContain('no usable fakes');
  });

  it('retries an overloaded model once before moving on', async () => {
    const log = stubServices({ badModel: { model: 'gemini-flash-lite-latest', kind: 'overloaded_once' } });
    const run = await startRun(await player({ country: 'NZ', locale: 'en' }), 'train');
    expect(log.gemini.map((g) => g.model)).toEqual(['gemini-flash-lite-latest:503', 'gemini-flash-lite-latest']);
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [run.items.map((i) => i.id)]);
    expect(kinds.some((k) => k.kind === 'fake')).toBe(true);
  });

  it('falls back to Flash for training when Flash-Lite stays overloaded', async () => {
    const log = stubServices({ badModel: { model: 'gemini-flash-lite-latest', kind: 'overloaded' } });
    const run = await startRun(await player({ country: 'IE', locale: 'en' }), 'train');
    expect(log.gemini.map((g) => g.model)).toEqual([
      'gemini-flash-lite-latest:503', 'gemini-flash-lite-latest:503', 'gemini-flash-latest',
    ]);
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [run.items.map((i) => i.id)]);
    expect(kinds.some((k) => k.kind === 'fake')).toBe(true);
  });

  it('retries an overload on a model that needs thinking too', async () => {
    const log = stubServices({ badModel: { model: 'gemini-flash-lite-latest', kind: 'thinking_overloaded_once' } });
    const run = await startRun(await player({ country: 'AU', locale: 'en' }), 'train');
    expect(log.gemini.map((g) => g.model)).toEqual([
      'gemini-flash-lite-latest:400', 'gemini-flash-lite-latest:503', 'gemini-flash-lite-latest',
    ]);
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [run.items.map((i) => i.id)]);
    expect(kinds.some((k) => k.kind === 'fake')).toBe(true);
  });
});
