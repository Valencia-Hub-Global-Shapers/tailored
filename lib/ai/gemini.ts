import 'server-only';
import { one } from '@/lib/db';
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

// Primary model first; the lighter one takes over when the primary's free
// quota runs out (HTTP 429) or it is overloaded (503).
function models(): string[] {
  const primary = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const fallback = process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-flash-lite-latest';
  return fallback && fallback !== primary ? [primary, fallback] : [primary];
}

export function dailyBudget(): number {
  const n = Number(process.env.GEMINI_DAILY_BUDGET);
  return Number.isFinite(n) && n > 0 ? n : 200;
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
  model: string, apiKey: string, prompt: string, schema: object, noThinking: boolean,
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
    signal: AbortSignal.timeout(45_000),
    cache: 'no-store',
  });
}

// One request produces fakes for every topic in the batch.
export async function generateBatch(req: BatchRequest): Promise<FakeDraft[]> {
  const apiKey = serverKey();
  if (!apiKey) throw new AiUnavailableError('no key');
  if (!(await reserveCall())) throw new AiUnavailableError('daily budget spent');

  const prompt = buildPrompt(req);
  const keys = req.topics.map((t) => t.key);
  let res: Response | null = null;
  let used = '';
  for (const model of models()) {
    res = await callModel(model, apiKey, prompt, responseSchema(keys), true);
    if (res.status === 400) {
      // Some models do not accept a zero thinking budget; retry as-is.
      res = await callModel(model, apiKey, prompt, responseSchema(keys), false);
    }
    used = model;
    if (res.ok || (res.status !== 429 && res.status !== 503 && res.status !== 404)) break;
  }
  if (!res || !res.ok) {
    const detail = res ? await res.text().catch(() => '') : '';
    throw new AiUnavailableError(`gemini ${res?.status}: ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  const text: string = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  let parsed: { fakes?: unknown[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AiUnavailableError('gemini returned invalid JSON');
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
      model: used,
    });
  }
  return out;
}
