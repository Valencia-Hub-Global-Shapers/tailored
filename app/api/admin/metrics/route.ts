import { NextResponse } from 'next/server';
import { isAdmin, metrics } from '@/lib/admin';
import { filtersFrom } from '../filters';

export const maxDuration = 60;

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json(await metrics(filtersFrom(req)), { headers: { 'cache-control': 'no-store' } });
}
