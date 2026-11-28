import { NextResponse } from 'next/server';
import { isAdmin, metrics, type Metrics } from '@/lib/admin';
import { filtersFrom } from '../filters';

export const maxDuration = 60;

// The dashboard runs heavy aggregate queries; keep results for a minute per
// filter combination. The Refresh button asks for fresh numbers.
const TTL_MS = 60_000;
const cache = new Map<string, { at: number; data: Metrics }>();

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const filters = filtersFrom(req);
  const key = JSON.stringify(filters);
  const fresh = new URL(req.url).searchParams.get('fresh') === '1';
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) {
    return NextResponse.json(hit.data, { headers: { 'cache-control': 'no-store' } });
  }
  const data = await metrics(filters);
  cache.set(key, { at: Date.now(), data });
  return NextResponse.json(data, { headers: { 'cache-control': 'no-store' } });
}
