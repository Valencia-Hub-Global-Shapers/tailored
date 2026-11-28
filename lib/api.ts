import 'server-only';
import { NextResponse } from 'next/server';
import { getParticipant, isUuid, type Participant } from '@/lib/players';
import { consume, ipKey, type Rule } from '@/lib/ratelimit';

export function json(data: unknown, init?: number | ResponseInit): NextResponse {
  const opts = typeof init === 'number' ? { status: init } : init;
  return NextResponse.json(data, {
    ...opts,
    headers: { 'cache-control': 'no-store', ...(opts?.headers ?? {}) },
  });
}

export function fail(code: string, status = 400): NextResponse {
  return json({ error: code }, status);
}

export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

// The anonymous player id travels in a header so it never lands in URLs or logs.
export async function viewerFrom(req: Request): Promise<Participant | null> {
  const id = req.headers.get('x-player-id');
  if (!isUuid(id)) return null;
  return getParticipant(id);
}

// Applies rate-limit rules; returns a 429 response when over the limit.
export async function limited(rules: Rule[]): Promise<NextResponse | null> {
  const retryAfter = await consume(rules);
  if (!retryAfter) return null;
  return json({ error: 'rate_limited' }, {
    status: 429,
    headers: { 'retry-after': String(retryAfter) },
  });
}

export function perIp(req: Request, name: string, rule: { limit: number; windowSeconds: number }): Rule {
  return { key: `${name}:ip:${ipKey(req)}`, ...rule };
}

export function perPlayer(id: string, name: string, rule: { limit: number; windowSeconds: number }): Rule {
  return { key: `${name}:p:${id}`, ...rule };
}
