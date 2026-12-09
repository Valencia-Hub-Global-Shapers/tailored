import 'server-only';
import { one, sql } from '@/lib/db';
import { AGE_BANDS, isTechnique, todayUtc, type AgeBand, type Technique } from '@/lib/domain';
import { buildPrompt, responseSchema, type BatchRequest } from './prompt';

/*
 * AI provider: CompactifAI (https://docs.compactif.ai), through its
 * OpenAI-compatible Chat Completions API. Any other OpenAI-compatible
 * provider works too by changing AI_API_BASE.
 *
 * To swap the model, set AI_MODEL (no code change). AI_FALLBACK_MODELS is an
 * optional comma-separated list tried in order when the main model fails,
 * for example because the provider stopped serving it (404).
 */
export const DEFAULT_MODEL = 'quasar-1-2-358b';
export const DEFAULT_API_BASE = 'https://api.compactif.ai/v1';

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
  return process.env.AI_API_KEY || null;
}

export function models(): string[] {
  const main = process.env.AI_MODEL || DEFAULT_MODEL;
  const extra = (process.env.AI_FALLBACK_MODELS ?? '').split(',').map((m) => m.trim());
  return [...new Set([main, ...extra].filter(Boolean))];
}

// Our own cap on requests per UTC day, so a traffic spike cannot run up the
// bill. Tune it to the plan agreed with the provider.
export function dailyBudget(): number {
  const n = Number(process.env.AI_DAILY_BUDGET);
  return Number.isFinite(n) && n > 0 ? n : 450;
}

export async function callsToday(): Promise<number> {
  const row = await one<{ calls: number }>('select calls from ai_usage where day = $1', [todayUtc()]);
  return row?.calls ?? 0;
}

// After a failure, a model is skipped for a while instead of being retried
// on every request, so a bad moment at the provider does not make every
// player wait for the same timeout.
async function modelBlocked(model: string): Promise<boolean> {
  const row = await one(`select 1 from gen_locks where key = $1 and until > now()`, [`quota:${model}`]);
  return row !== null;
}

async function blockModel(model: string, seconds: number): Promise<void> {
  await sql(
    `insert into gen_locks (key, until) values ($1, now() + make_interval(secs => $2))
     on conflict (key) do update set until = excluded.until`,
    [`quota:${model}`, seconds],
  );
}

// Seconds to wait after a 429, from the Retry-After header when present.
function retryAfter(res: Response): number {
  const header = Number(res.headers.get('retry-after'));
  return Number.isFinite(header) && header > 0 ? Math.min(header, 3600) : 60;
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

// strictSchema: ask for JSON that validates against our schema. Models that
// do not support it get plain JSON mode; the prompt describes the shape and
// parseFakes validates every field either way.
async function callModel(
  model: string, apiKey: string, prompt: string, schema: object, strictSchema: boolean, timeoutMs: number,
): Promise<Response> {
  const base = (process.env.AI_API_BASE || DEFAULT_API_BASE).replace(/\/$/, '');
  return fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 1,
      response_format: strictSchema
        ? { type: 'json_schema', json_schema: { name: 'fakes', strict: true, schema } }
        : { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });
}

// Some models wrap JSON in a Markdown code fence even in JSON mode.
function stripFence(text: string): string {
  const match = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return match ? match[1] : text;
}

// Turns a model's reply into validated fakes. Returns null if the reply is
// not usable JSON, and [] if it parses but nothing survives the filters.
function parseFakes(
  data: unknown, req: BatchRequest, keys: string[], model: string,
): FakeDraft[] | null {
  const text = (data as { choices?: { message?: { content?: string | null } }[] })
    ?.choices?.[0]?.message?.content ?? '';
  let parsed: { fakes?: unknown[] };
  try {
    parsed = JSON.parse(stripFence(text));
  } catch {
    return null;
  }
  const examples = new Set(req.topics.flatMap((t) => t.examples).map((e) => e.toLowerCase()));
  const out: FakeDraft[] = [];
  for (const raw of parsed?.fakes ?? []) {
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
// room to spare, so a model with fallbacks behind it gets a shorter leash
// and the last one gets whatever time is left.
const TOTAL_MS = 50_000;
const FIRST_MODEL_MS = 30_000;
const MIN_ATTEMPT_MS = 8_000;
const RETRY_WAIT_MS = 2_000;

// One request produces fakes for every topic in the batch. Each model is
// tried in turn: any failure (rate limit, permission, server error, an
// unusable or empty reply) moves on to the next one, and every real attempt
// counts against the daily budget.
export async function generateBatch(req: BatchRequest): Promise<FakeDraft[]> {
  const apiKey = serverKey();
  if (!apiKey) throw new AiUnavailableError('no key');

  const prompt = buildPrompt(req);
  const keys = req.topics.map((t) => t.key);
  const schema = responseSchema(keys);
  const problems: string[] = [];
  const started = Date.now();
  const order = models();
  for (const [index, model] of order.entries()) {
    const remaining = TOTAL_MS - (Date.now() - started);
    if (remaining < MIN_ATTEMPT_MS) {
      problems.push(`${model} not tried: out of time`);
      break;
    }
    const last = index === order.length - 1;
    const timeoutMs = last ? remaining : Math.min(FIRST_MODEL_MS, remaining - MIN_ATTEMPT_MS);
    if (await modelBlocked(model)) {
      problems.push(`${model} skipped: paused after a recent error`);
      continue;
    }
    if (!(await reserveCall())) throw new AiUnavailableError('daily budget spent');

    let res: Response;
    try {
      let strictSchema = true;
      res = await callModel(model, apiKey, prompt, schema, strictSchema, timeoutMs);
      if (res.status === 400) {
        // The model may not support JSON schemas: retry in plain JSON mode.
        strictSchema = false;
        const left = TOTAL_MS - (Date.now() - started);
        res = await callModel(model, apiKey, prompt, schema, strictSchema, Math.max(MIN_ATTEMPT_MS, Math.min(timeoutMs, left)));
      }
      if (res.status === 503 || res.status === 500 || res.status === 502) {
        // Overload spikes usually pass within seconds: wait and retry once
        // before giving up on this model.
        const left = TOTAL_MS - (Date.now() - started) - RETRY_WAIT_MS;
        if (left >= MIN_ATTEMPT_MS && await reserveCall()) {
          problems.push(`${model} ${res.status}, retried`);
          await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
          res = await callModel(model, apiKey, prompt, schema, strictSchema, Math.min(timeoutMs, left));
        }
      }
    } catch (error) {
      // Timeout or network failure: stop using this model for ten minutes.
      problems.push(`${model} request failed: ${error instanceof Error ? error.message : error}`);
      await blockModel(model, 600);
      continue;
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      problems.push(`${model} ${res.status}: ${detail.slice(0, 300)}`);
      if (res.status === 429) await blockModel(model, retryAfter(res));
      // Bad key, or a model the provider no longer serves: an hour's pause.
      else if ([401, 403, 404].includes(res.status)) await blockModel(model, 3600);
      else if (res.status >= 500) await blockModel(model, 60);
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
