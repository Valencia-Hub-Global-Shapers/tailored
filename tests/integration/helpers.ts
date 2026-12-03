import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import type { AgeBand, Locale } from '@/lib/domain';
import { upsertParticipant } from '@/lib/players';

export async function player(opts: {
  country?: string; locale?: Locale; ageBand?: AgeBand; interests?: string[];
} = {}) {
  return upsertParticipant({
    id: randomUUID(),
    locale: opts.locale ?? 'es',
    country: opts.country ?? 'ES',
    region: null,
    ageBand: opts.ageBand ?? '25-34',
    interests: opts.interests ?? ['housing', 'politics', 'health'],
    sources: [],
  });
}

export interface ServiceLog {
  rss: string[];
  gemini: { model: string; topics: [string, number][] }[];
}

// Stubs Google News and Gemini. Fake headlines start with "FAKE" so tests
// can answer correctly. `failModel` makes one model return a daily-quota error.
export function stubServices(opts: {
  failModel?: string;
  // Make one model fail in a different way than a quota error.
  badModel?: {
    model: string;
    // overloaded: every call answers 503. overloaded_once: only the first.
    // thinking_overloaded_once: rejects a zero thinking budget with 400, and
    // answers 503 to the first call that does think.
    kind: 'forbidden' | 'invalid_json' | 'empty' | 'timeout' | 'overloaded' | 'overloaded_once'
      | 'thinking_overloaded_once';
  };
} = {}): ServiceLog {
  const log: ServiceLog = { rss: [], gemini: [] };
  let n = 0;
  let overloadedOnce = false;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/rss')) {
      const q = new URL(url).searchParams.get('q') ?? 'top';
      log.rss.push(q);
      const items = Array.from({ length: 15 }, () => {
        n += 1;
        return `<item><title>Real headline number ${n}-${randomUUID().slice(0, 8)} about current affairs for testing - Outlet</title>
          <link>https://example.org/${randomUUID()}</link><pubDate>${new Date().toUTCString()}</pubDate>
          <source url="https://example.org">Outlet</source></item>`;
      }).join('');
      return new Response(`<rss><channel>${items}</channel></rss>`, { status: 200 });
    }
    if (url.includes('generateContent')) {
      const model = url.split('/models/')[1].split(':')[0];
      if (opts.failModel === model) {
        log.gemini.push({ model: `${model}:429`, topics: [] });
        return new Response(JSON.stringify({
          error: { code: 429, message: 'Quota exceeded, quotaId GenerateRequestsPerDayPerProjectPerModel-FreeTier' },
        }), { status: 429 });
      }
      if (opts.badModel?.model === model && opts.badModel.kind === 'thinking_overloaded_once'
        && JSON.parse(String(init?.body)).generationConfig.thinkingConfig) {
        log.gemini.push({ model: `${model}:400`, topics: [] });
        return new Response(JSON.stringify({ error: { code: 400, message: 'thinking budget 0 not supported' } }), { status: 400 });
      }
      const overload = opts.badModel?.model === model
        && ['overloaded', 'overloaded_once', 'thinking_overloaded_once'].includes(opts.badModel.kind);
      if (overload && !(opts.badModel?.kind !== 'overloaded' && overloadedOnce)) {
        overloadedOnce = true;
        log.gemini.push({ model: `${model}:503`, topics: [] });
        return new Response(JSON.stringify({
          error: { code: 503, message: 'This model is currently experiencing high demand.', status: 'UNAVAILABLE' },
        }), { status: 503 });
      }
      if (opts.badModel?.model === model && !overload) {
        log.gemini.push({ model: `${model}:${opts.badModel.kind}`, topics: [] });
        if (opts.badModel.kind === 'timeout') {
          throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
        }
        if (opts.badModel.kind === 'forbidden') {
          return new Response(JSON.stringify({ error: { code: 403, message: 'permission denied' } }), { status: 403 });
        }
        const text = opts.badModel.kind === 'invalid_json' ? '{"fakes": [{"headline": "cut off' : '{"fakes": []}';
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
      }
      const body = JSON.parse(String(init?.body));
      const prompt: string = body.contents[0].parts[0].text;
      const topics = [...prompt.matchAll(/Topic "([^"]+)" \([^)]*\): write (\d+)/g)]
        .map((m) => [m[1], Number(m[2])] as [string, number]);
      log.gemini.push({ model, topics });
      const fakes = topics.flatMap(([topic, count]) => Array.from({ length: count }, () => {
        n += 1;
        return {
          topic, audience: '25-34', headline: `FAKE generated headline ${n} on ${topic} for the test`,
          technique: 'urgency', explanation: 'x', appeal: 'y', tells: ['a', 'b'], mentions_real_person: false,
        };
      }));
      // One fake that names a real person must always be filtered out.
      fakes.push({
        topic: topics[0]?.[0] ?? 'top', audience: '25-34', headline: 'FAKE headline naming a real person to be dropped',
        technique: 'emotion', explanation: 'x', appeal: 'y', tells: [], mentions_real_person: true,
      });
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ fakes }) }] } }],
      }), { status: 200 });
    }
    throw new Error(`unexpected fetch ${url}`);
  }));
  return log;
}
