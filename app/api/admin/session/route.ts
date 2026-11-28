import { NextResponse } from 'next/server';
import { limited, perIp, readBody } from '@/lib/api';
import { LIMITS } from '@/lib/ratelimit';
import { ADMIN_COOKIE, adminEnabled, checkPassword, isAdmin } from '@/lib/admin';

export async function GET(req: Request) {
  return NextResponse.json({ enabled: adminEnabled(), signedIn: isAdmin(req) }, {
    headers: { 'cache-control': 'no-store' },
  });
}

export async function POST(req: Request) {
  const blocked = await limited([perIp(req, 'admin', LIMITS.adminLoginPerIp)]);
  if (blocked) return blocked;
  const body = await readBody(req);
  // Small fixed delay slows down password guessing.
  await new Promise((r) => setTimeout(r, 400));
  const token = checkPassword(body?.password);
  if (!token) return NextResponse.json({ error: 'invalid' }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict',
    path: '/', maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
