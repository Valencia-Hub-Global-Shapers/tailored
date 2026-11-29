import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sql } from '@/lib/db';
import { answer, startRun } from '@/lib/game';
import { player, stubServices } from './helpers';

// The same real headline reaches the pool through several topic feeds, each
// time with a different URL. A player must still never see it twice.

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_DAILY_BUDGET = '100';
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_DAILY_BUDGET;
});

it('never shows the same headline twice in a Sudden Death run', async () => {
  stubServices();
  const base = globalThis.fetch;
  const shared = Array.from({ length: 14 }, (_, i) => `Shared real headline number ${i} for the duplicate test`);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).includes('/rss')) return base(input, init);
    const items = shared.map((h) => `<item><title>${h} - Outlet</title>
      <link>https://example.org/${randomUUID()}</link><pubDate>${new Date().toUTCString()}</pubDate>
      <source url="https://example.org">Outlet</source></item>`).join('');
    return new Response(`<rss><channel>${items}</channel></rss>`, { status: 200 });
  }));

  const p = await player();
  const run = await startRun(p, 'streak');
  let item = run.items[0];
  const headlines: string[] = [];
  for (let i = 0; i < 60; i++) {
    const [row] = await sql<{ kind: 'real' | 'fake'; headline: string }>(
      'select kind, headline from items where id = $1', [item.id],
    );
    headlines.push(row.headline.toLowerCase());
    const res = await answer({
      participant: p, runId: run.runId, itemId: item.id, guess: row.kind, confidence: 2, ms: 1000,
    });
    if (res.finished || !res.next) break;
    item = res.next;
  }
  expect(headlines.length).toBeGreaterThan(20);
  expect(headlines.length - new Set(headlines).size).toBe(0);
});
