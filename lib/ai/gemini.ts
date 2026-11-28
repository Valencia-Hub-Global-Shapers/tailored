import 'server-only';
import { isTechnique, type Technique } from '@/lib/domain';
import { buildPrompt, RESPONSE_SCHEMA, type PromptProfile } from './prompt';

export interface FakeDraft {
  headline: string;
  technique: Technique;
  explanation: string;
  appeal: string;
  tells: string[];
}

export class AiUnavailableError extends Error {}

export function serverKey(): string | null {
  return process.env.GEMINI_API_KEY || null;
}

export function modelName(): string {
  return process.env.GEMINI_MODEL || 'gemini-flash-latest';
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

export async function generateFakes(opts: {
  apiKey: string;
  profile: PromptProfile;
  topicLabel: string;
  examples: string[];
  count: number;
}): Promise<FakeDraft[]> {
  const prompt = buildPrompt(opts);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName())}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': opts.apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 1,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
      safetySettings: SAFETY,
    }),
    signal: AbortSignal.timeout(45_000),
    cache: 'no-store',
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new AiUnavailableError(`gemini ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  const text: string = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  if (!text) throw new AiUnavailableError('gemini returned no content');

  let parsed: { fakes?: unknown[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AiUnavailableError('gemini returned invalid JSON');
  }
  const examples = new Set(opts.examples.map((e) => e.toLowerCase()));
  const out: FakeDraft[] = [];
  for (const raw of parsed.fakes ?? []) {
    const f = raw as Record<string, unknown>;
    const headline = String(f.headline ?? '').replace(/\s+/g, ' ').trim();
    if (!headline || headline.length < 25 || headline.length > 200) continue;
    if (f.mentions_real_person === true) continue;
    if (examples.has(headline.toLowerCase())) continue;
    if (!isTechnique(f.technique)) continue;
    out.push({
      headline,
      technique: f.technique,
      explanation: String(f.explanation ?? '').trim(),
      appeal: String(f.appeal ?? '').trim(),
      tells: Array.isArray(f.tells) ? f.tells.map(String).slice(0, 3) : [],
    });
  }
  return out;
}
