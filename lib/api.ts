import 'server-only';
import { NextResponse } from 'next/server';
import { getParticipant, isUuid, type Participant } from '@/lib/players';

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

export function byokFrom(req: Request): string | undefined {
  const key = req.headers.get('x-gemini-key')?.trim();
  return key && /^[A-Za-z0-9_-]{20,80}$/.test(key) ? key : undefined;
}
