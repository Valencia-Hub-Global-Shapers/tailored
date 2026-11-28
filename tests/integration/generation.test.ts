import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from '@/lib/db';
import { startRun } from '@/lib/game';
import { player, stubServices } from './helpers';

// Live mode with Google News and Gemini stubbed: checks how many AI
// requests real play actually costs.

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_DAILY_BUDGET = '100';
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
