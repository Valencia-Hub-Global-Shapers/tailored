import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from '@/lib/db';
import { startRun } from '@/lib/game';
import { retryDue } from '@/lib/content';
import { DEFAULT_MODEL } from '@/lib/ai/client';
import { player, stubServices } from './helpers';

const MAIN = DEFAULT_MODEL;
const BACKUP = 'backup-model';

// Live mode with Google News and the AI API stubbed: checks how many AI
// requests real play actually costs.

// Cool-offs on failing models are stored in the database and would leak
// from one test into the next.
const clearBlocks = () => sql(`delete from gen_locks where key like 'quota:%'`);

beforeEach(async () => {
  process.env.AI_API_KEY = 'test-key';
  process.env.AI_DAILY_BUDGET = '100';
  process.env.AI_FALLBACK_MODELS = BACKUP;
  await clearBlocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AI_API_KEY;
  delete process.env.AI_DAILY_BUDGET;
  delete process.env.AI_FALLBACK_MODELS;
});

describe('budgeted generation', () => {
  it('shares one daily edition request per country', async () => {
    const log = stubServices();
    await startRun(await player(), 'daily');
    await startRun(await player(), 'daily');
    expect(log.ai).toHaveLength(1);
    expect(log.ai[0].model).toBe(MAIN);
    expect(log.ai[0].topics).toEqual([['top', expect.any(Number)]]);
  });

  it('covers all missing training topics in a single request, then reuses them', async () => {
    const log = stubServices();
    const interests = ['housing', 'politics', 'health'];
    await startRun(await player({ interests }), 'train');
    await startRun(await player({ interests }), 'train');
    const training = log.ai.filter((g) => !g.topics.some(([t]) => t === 'top'));
    expect(training).toHaveLength(1);
    expect(training[0].model).toBe(MAIN);
    expect(training[0].topics.map(([t]) => t).sort()).toEqual([...interests].sort());
  });

  it('uses the model set in AI_MODEL', async () => {
    process.env.AI_MODEL = 'some-other-model';
    try {
      const log = stubServices();
      await startRun(await player({ country: 'FR', locale: 'en' }), 'daily');
      expect(log.ai.map((g) => g.model)).toEqual(['some-other-model']);
    } finally {
      delete process.env.AI_MODEL;
    }
  });

  it('drops fakes that name a real person', async () => {
    stubServices();
    await startRun(await player(), 'train');
    const named = await sql(`select 1 from items where headline like '%naming a real person%'`);
    expect(named).toHaveLength(0);
  });

  it('skips a model for a while after a rate-limit error', async () => {
    const log = stubServices({ failModel: MAIN });
    await startRun(await player({ country: 'AR' }), 'daily');
    await startRun(await player({ country: 'CO' }), 'daily');
    expect(log.ai.filter((g) => g.model.startsWith(MAIN))).toHaveLength(1);
    expect(log.ai.filter((g) => g.model === BACKUP)).toHaveLength(2);
  });

  it('stops calling the AI once the daily budget is spent', async () => {
    process.env.AI_DAILY_BUDGET = '1';
    await sql('delete from ai_usage');
    const log = stubServices();
    await startRun(await player({ country: 'US', locale: 'en' }), 'daily');
    await startRun(await player({ country: 'GB', locale: 'en' }), 'daily');
    expect(log.ai).toHaveLength(1);
  });
});

describe('a failing model', () => {
  const dailyBuckets = async () => sql<{ n: number }>(
    `select count(*)::int as n from daily_sets`,
  );

  // One country per case: a saved daily edition is reused for the whole day.
  const cases = [['forbidden', 'PE'], ['invalid_json', 'CL'], ['empty', 'EC'], ['timeout', 'BO']] as const;
  for (const [kind, country] of cases) {
    it(`falls back to the next model when the main one answers with: ${kind}`, async () => {
      const log = stubServices({ badModel: { model: MAIN, kind } });
      const run = await startRun(await player({ country }), 'daily');
      const kinds = await sql<{ kind: string }>(
        `select kind from items where id = any($1)`, [run.items.map((i) => i.id)],
      );
      expect(kinds.filter((k) => k.kind === 'fake').length).toBeGreaterThanOrEqual(2);
      expect(log.ai.some((g) => g.model === BACKUP)).toBe(true);
    });
  }

  it('stops asking a model that timed out, so the next country does not wait for it again', async () => {
    const log = stubServices({ badModel: { model: MAIN, kind: 'timeout' } });
    await startRun(await player({ country: 'PY' }), 'daily');
    await startRun(await player({ country: 'VE' }), 'daily');
    expect(log.ai.filter((g) => g.model.startsWith(MAIN))).toHaveLength(1);
  });

  it('does not save a daily edition that has no fakes, so the next player retries', async () => {
    // Both models unusable: the round is still playable (real headlines)...
    stubServices({ failModel: MAIN });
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
    // Players do not call the AI while the retry waits; once it is due, the
    // next one does.
    await sql(`update gen_retries set next_at = now() where key = 'es:UY:daily'`);
    const next = await startRun(await player({ country: 'UY' }), 'daily');
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [next.items.map((i) => i.id)]);
    expect(kinds.filter((k) => k.kind === 'fake').length).toBeGreaterThanOrEqual(2);
  });
  it('records why a round ended up without fakes', async () => {
    await sql(`delete from gen_problems`);
    // No fallback model, so the only model's empty reply leaves no fakes.
    process.env.AI_FALLBACK_MODELS = '';
    stubServices({ badModel: { model: MAIN, kind: 'empty' } });
    await startRun(await player({ country: 'IT', locale: 'en' }), 'train');
    const rows = await sql<{ segment: string; stage: string; detail: string }>(
      `select segment, stage, detail from gen_problems order by id`,
    );
    expect(rows[0].stage).toBe('generation skipped');
    // Depending on whether other English-speaking countries already have
    // fakes to borrow (earlier tests may have made some).
    expect([
      'training round served without fakes',
      'no fakes for this country yet, borrowed from other countries',
    ]).toContain(rows[1].stage);
    expect(rows[0].segment).toBe('en-IT');
    expect(rows[0].detail).toContain('no usable fakes');
  });

  it('retries an overloaded model once before moving on', async () => {
    const log = stubServices({ badModel: { model: MAIN, kind: 'overloaded_once' } });
    const run = await startRun(await player({ country: 'NZ', locale: 'en' }), 'train');
    expect(log.ai.map((g) => g.model)).toEqual([`${MAIN}:503`, MAIN]);
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [run.items.map((i) => i.id)]);
    expect(kinds.some((k) => k.kind === 'fake')).toBe(true);
  });

  it('falls back to the next model when the main one stays overloaded', async () => {
    const log = stubServices({ badModel: { model: MAIN, kind: 'overloaded' } });
    const run = await startRun(await player({ country: 'IE', locale: 'en' }), 'train');
    expect(log.ai.map((g) => g.model)).toEqual([`${MAIN}:503`, `${MAIN}:503`, BACKUP]);
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [run.items.map((i) => i.id)]);
    expect(kinds.some((k) => k.kind === 'fake')).toBe(true);
  });

  it('falls back to plain JSON mode, and still retries an overload there', async () => {
    const log = stubServices({ badModel: { model: MAIN, kind: 'schema_overloaded_once' } });
    const run = await startRun(await player({ country: 'AU', locale: 'en' }), 'train');
    expect(log.ai.map((g) => g.model)).toEqual([`${MAIN}:400`, `${MAIN}:503`, MAIN]);
    const kinds = await sql<{ kind: string }>(`select kind from items where id = any($1)`, [run.items.map((i) => i.id)]);
    expect(kinds.some((k) => k.kind === 'fake')).toBe(true);
  });
});

describe('a new country while the AI is down', () => {
  // The most overdue entry runs first, so entries left by one test would be
  // picked up by the next.
  beforeEach(async () => {
    await sql('delete from gen_retries');
  });

  // Every model answers 503; news feeds still work.
  const aiDown = () => {
    const log = stubServices();
    const ok = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/chat/completions')) {
        return new Response(JSON.stringify({ error: { code: 503, message: 'high demand' } }), { status: 503 });
      }
      return ok(input, init);
    }));
    return log;
  };
  const fakeCountries = (ids: string[]) => sql<{ country: string }>(
    `select country from items where kind = 'fake' and id = any($1)`, [ids],
  );

  it('borrows fakes written for another country in the same language', async () => {
    stubServices();
    await startRun(await player({ country: 'GB', locale: 'en', interests: ['science'] }), 'train');
    vi.unstubAllGlobals();
    await clearBlocks();

    aiDown();
    const run = await startRun(await player({ country: 'LU', locale: 'en', interests: ['science'] }), 'train');
    const borrowed = await fakeCountries(run.items.map((i) => i.id));
    expect(borrowed.length).toBeGreaterThan(0);
    expect(borrowed.every((r) => r.country !== 'LU')).toBe(true);
  });

  it('serves a daily edition with borrowed fakes but does not save it', async () => {
    aiDown();
    const run = await startRun(await player({ country: 'MT', locale: 'en' }), 'daily');
    expect(run.items).toHaveLength(5);
    expect((await fakeCountries(run.items.map((i) => i.id))).length).toBeGreaterThan(0);
    const saved = await sql(`select 1 from daily_sets where locale = 'en' and country = 'MT'`);
    expect(saved).toHaveLength(0);
  });

  const retries = (country: string) => sql<{ key: string; attempts: number; topics: string[] }>(
    `select key, attempts, opts->'topics' as topics from gen_retries where key like $1`, [`en:${country}:%`],
  );
  const due = (country: string) => sql(`update gen_retries set next_at = now() where key like $1`, [`en:${country}:%`]);

  it('remembers the failure and retries until the AI answers', async () => {
    aiDown();
    await startRun(await player({ country: 'CY', locale: 'en', interests: ['health'] }), 'train');
    expect(await retries('CY')).toEqual([{ key: 'en:CY:bulk', attempts: 1, topics: ['health'] }]);

    // Not due yet: nothing runs.
    expect(await retryDue()).toBe(false);

    // Due, AI still down: the pause grows.
    await due('CY');
    await clearBlocks();
    expect(await retryDue()).toBe(true);
    const again = await sql<{ attempts: number; wait: number }>(
      `select attempts, round(extract(epoch from next_at - now()) / 60)::int as wait
       from gen_retries where key = 'en:CY:bulk'`,
    );
    expect(again).toEqual([{ attempts: 2, wait: 2 }]);

    // Due, AI back: fakes for Cyprus, the entry is gone, and it shows.
    vi.unstubAllGlobals();
    stubServices();
    await due('CY');
    await clearBlocks();
    expect(await retryDue()).toBe(true);
    const fakes = await sql(`select 1 from items where kind = 'fake' and locale = 'en' and country = 'CY'`);
    expect(fakes.length).toBeGreaterThan(0);
    expect(await retries('CY')).toHaveLength(0);
    const recovered = await sql(`select 1 from gen_problems where segment = 'en-CY' and stage = 'recovered on retry'`);
    expect(recovered).toHaveLength(1);
  });

  it('keeps one entry per country and does not make players wait while it is pending', async () => {
    const log = aiDown();
    await startRun(await player({ country: 'BS', locale: 'en', interests: ['health'] }), 'train');
    const calls = log.ai.length;
    // A second player with other interests: served at once, no AI call,
    // and their topics join the same entry.
    await clearBlocks();
    const run = await startRun(await player({ country: 'BS', locale: 'en', interests: ['climate'] }), 'train');
    expect(run.items.length).toBeGreaterThan(0);
    expect(log.ai.length).toBe(calls);
    const [entry] = await retries('BS');
    expect(entry.attempts).toBe(1);
    expect([...entry.topics].sort()).toEqual(['climate', 'health']);
  });

  it('leaves the last part of the daily budget to players', async () => {
    aiDown();
    await startRun(await player({ country: 'BZ', locale: 'en', interests: ['health'] }), 'train');
    await due('BZ');
    process.env.AI_DAILY_BUDGET = '10';
    await sql(`insert into ai_usage (day, calls) values (current_date, 8)
               on conflict (day) do update set calls = 8`);
    try {
      expect(await retryDue()).toBe(false);
      expect((await retries('BZ'))[0].attempts).toBe(1);
    } finally {
      await sql('delete from ai_usage');
    }
  });

  it('gives up after a day', async () => {
    aiDown();
    await startRun(await player({ country: 'IS', locale: 'en', interests: ['health'] }), 'train');
    await sql(`update gen_retries set next_at = now(), first_failed_at = now() - interval '25 hours'
               where key like 'en:IS:%'`);
    await clearBlocks();
    await retryDue();
    expect(await retries('IS')).toHaveLength(0);
    const gaveUp = await sql(`select 1 from gen_problems where segment = 'en-IS' and stage = 'gave up retrying'`);
    expect(gaveUp).toHaveLength(1);
  });
});
