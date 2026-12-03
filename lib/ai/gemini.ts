import 'server-only';
import { one, sql } from '@/lib/db';
import { AGE_BANDS, isTechnique, todayUtc, type AgeBand, type Technique } from '@/lib/domain';
import { buildPrompt, responseSchema, type BatchRequest } from './prompt';

export interface FakeDraft {
  topic: string;
  audience: AgeBand | null;
  headline: string;
  technique: Technique;
  explanation: string;
  appeal: string;
  tells: string[];
  model: string;
}

export class AiUnavailableError extends Error {}

export function serverKey(): string | null {
  return process.env.GEMINI_API_KEY || null;
}

/*
 * Free-tier quotas are per Google Cloud project and much tighter for Flash
 * than for Flash-Lite (late 2026 readings: Flash about 20 requests a day,
 * Flash-Lite about 500). So Flash-Lite does the bulk of the work and Flash
 * is kept for the Daily Edition, the most visible content (one request per
 * country a day). Check the live numbers in AI Studio and tune with env vars.
 */
export type Purpose = 'daily' | 'bulk';

// Flash-Lite answers 503 ("high demand") now and then. Bulk work then falls
// back to Flash, which has a small quota but beats a round with no fakes.
function models(purpose: Purpose): string[] {
  const bulk = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  const daily = process.env.GEMINI_DAILY_MODEL ?? 'gemini-flash-latest';
  const list = purpose === 'daily' ? [daily, bulk] : [bulk, daily];
  const fallback = process.env.GEMINI_FALLBACK_MODEL;
  if (fallback) list.push(fallback);
  return [...new Set(list.filter(Boolean))];
}

export function dailyBudget(): number {
  const n = Number(process.env.GEMINI_DAILY_BUDGET);
  return Number.isFinite(n) && n > 0 ? n : 450;
}

export async function callsToday(): Promise<number> {
  const row = await one<{ calls: number }>('select calls from ai_usage where day = $1', [todayUtc()]);
  return row?.calls ?? 0;
}

// Seconds until the next midnight in Pacific time, when Google resets
// daily quotas.
function secondsToQuotaReset(): number {
  const now = new Date();
  const pt = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const next = new Date(pt);
  next.setHours(24, 0, 0, 0);
  return Math.max(60, Math.round((next.getTime() - pt.getTime()) / 1000) + 60);
}

// After a quota error, a model is skipped until its quota comes back
// instead of being retried on every request.
async function modelBlocked(model: string): Promise<boolean> {
  const row = await one(`select 1 from gen_locks where key = $1 and until > now()`, [`quota:${model}`]);
  return row !== null;
}

// Skips a model for a while. Quota errors last until Google resets the
// quota; slow or failing models only for a few minutes, so a bad moment at
// Google does not make every player wait for the same timeout.
async function blockModel(model: string, detail: string, seconds?: number): Promise<void> {
  if (seconds === undefined) {
    const daily = /per ?day|PerDay|daily/i.test(detail);
    seconds = daily ? secondsToQuotaReset() : 60;
  }
  await sql(
    `insert into gen_locks (key, until) values ($1, now() + make_interval(secs => $2))
     on conflict (key) do update set until = excluded.until`,
    [`quota:${model}`, seconds],
  );
}

// Atomically reserves one call from today's budget. Returns false once the
// day's budget is spent, so callers fall back to older cached content.
export async function reserveCall(): Promise<boolean> {
  const row = await one<{ calls: number }>(
    `insert into ai_usage (day, calls) values ($1, 1)
     on conflict (day) do update set calls = ai_usage.calls + 1
     where ai_usage.calls < $2
     returning calls`,
    [todayUtc(), dailyBudget()],
  );
  return row !== null;
}

const SAFETY = [
  'HARM_CATEGORY_HARASSMENT',
  'HARM_CATEGORY_HATE_SPEECH',
  'HARM_CATEGORY_SEXUALLY_EXPLICIT',
  'HARM_CATEGORY_DANGEROUS_CONTENT',
].map((category) => ({
  category,
  threshold: category === 'HARM_CATEGORY_SEXUALLY_EXPLICIT'
    ? 'BLOCK_LOW_AND_ABOVE' : 'BLOCK_ONLY_HIGH',
}));

async function callModel(
  model: string, apiKey: string, prompt: string, schema: object, noThinking: boolean, timeoutMs: number,
): Promise<Response> {
  const base = process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com';
  const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 1,
        responseMimeType: 'application/json',
        responseSchema: schema,
        // Structured output needs no reasoning; skipping it saves tokens
        // and latency on models that think by default.
        ...(noThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
      safetySettings: SAFETY,
    }),
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });
}

// Turns a model's reply into validated fakes. Returns null if the reply is
// not usable JSON, and [] if it parses but nothing survives the filters.
function parseFakes(
  data: unknown, req: BatchRequest, keys: string[], model: string,
): FakeDraft[] | null {
  const text: string = (data as { candidates?: { content?: { parts?: { text?: string }[] } }[] })
    ?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  let parsed: { fakes?: unknown[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const examples = new Set(req.topics.flatMap((t) => t.examples).map((e) => e.toLowerCase()));
  const out: FakeDraft[] = [];
  for (const raw of parsed.fakes ?? []) {
    const f = raw as Record<string, unknown>;
    const headline = String(f.headline ?? '').replace(/\s+/g, ' ').trim();
    if (!headline || headline.length < 25 || headline.length > 200) continue;
    if (f.mentions_real_person === true) continue;
    if (examples.has(headline.toLowerCase())) continue;
    if (!isTechnique(f.technique) || !keys.includes(String(f.topic))) continue;
    out.push({
      topic: String(f.topic),
      audience: (AGE_BANDS as readonly unknown[]).includes(f.audience) ? f.audience as AgeBand : null,
      headline,
      technique: f.technique,
      explanation: String(f.explanation ?? '').trim(),
      appeal: String(f.appeal ?? '').trim(),
      tells: Array.isArray(f.tells) ? f.tells.map(String).slice(0, 3) : [],
      model,
    });
  }
  return out;
}

// A Vercel function may run 60 seconds. The whole generation has to fit with
// room to spare, so the first model gets a short leash and the last one gets
// whatever time is left.
const TOTAL_MS = 50_000;
const FIRST_MODEL_MS = 20_000;
const MIN_ATTEMPT_MS = 8_000;
const RETRY_WAIT_MS = 2_000;

// One request produces fakes for every topic in the batch. Each model is
// tried in turn: any failure (quota, permission, server error, an unusable
// or empty reply) moves on to the next one, and every real attempt counts
// against the daily budget.
export async function generateBatch(req: BatchRequest, purpose: Purpose = 'bulk'): Promise<FakeDraft[]> {
  const apiKey = serverKey();
  if (!apiKey) throw new AiUnavailableError('no key');

  const prompt = buildPrompt(req);
  const keys = req.topics.map((t) => t.key);
  const problems: string[] = [];
  const started = Date.now();
  const order = models(purpose);
  for (const [index, model] of order.entries()) {
    const remaining = TOTAL_MS - (Date.now() - started);
    if (remaining < MIN_ATTEMPT_MS) {
      problems.push(`${model} not tried: out of time`);
      break;
    }
    const last = index === order.length - 1;
    const timeoutMs = last ? remaining : Math.min(FIRST_MODEL_MS, remaining - MIN_ATTEMPT_MS);
    if (await modelBlocked(model)) {
      problems.push(`${model} skipped: paused after a recent quota error or outage`);
      continue;
    }
    if (!(await reserveCall())) throw new AiUnavailableError('daily budget spent');

    let res: Response;
    try {
      let noThinking = true;
      res = await callModel(model, apiKey, prompt, responseSchema(keys), noThinking, timeoutMs);
      if (res.status === 400) {
        // Some models do not accept a zero thinking budget; retry as-is.
        noThinking = false;
        const left = TOTAL_MS - (Date.now() - started);
        res = await callModel(model, apiKey, prompt, responseSchema(keys), noThinking, Math.max(MIN_ATTEMPT_MS, Math.min(timeoutMs, left)));
      }
      if (res.status === 503 || res.status === 500) {
        // "High demand" spikes usually pass within seconds: wait and retry
        // once before giving up on this model. Checked after the 400 retry
        // so a model that needs thinking gets its second chance too.
        const left = TOTAL_MS - (Date.now() - started) - RETRY_WAIT_MS;
        if (left >= MIN_ATTEMPT_MS && await reserveCall()) {
          problems.push(`${model} ${res.status}, retried`);
          await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
          res = await callModel(model, apiKey, prompt, responseSchema(keys), noThinking, Math.min(timeoutMs, left));
        }
      }
    } catch (error) {
      // Timeout or network failure: stop using this model for ten minutes.
      problems.push(`${model} request failed: ${error instanceof Error ? error.message : error}`);
      await blockModel(model, '', 600);
      continue;
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      problems.push(`${model} ${res.status}: ${detail.slice(0, 300)}`);
      if (res.status === 429) await blockModel(model, detail);
      else if (res.status === 403 || res.status === 404) await blockModel(model, detail, 3600);
      // Overload is short-lived: pause briefly so players are not all left
      // without fakes for minutes.
      else if (res.status >= 500) await blockModel(model, detail, 60);
      continue;
    }
    const drafts = parseFakes(await res.json().catch(() => null), req, keys, model);
    if (drafts === null) {
      problems.push(`${model} returned invalid or empty JSON`);
      continue;
    }
    if (drafts.length === 0) {
      problems.push(`${model} returned no usable fakes`);
      continue;
    }
    return drafts;
  }
  throw new AiUnavailableError(problems.join(' | ') || 'no model available');
}
