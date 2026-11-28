import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LOCALE, LOCALES } from '@/lib/domain';

function preferredLocale(req: NextRequest): string {
  const cookie = req.cookies.get('NEXT_LOCALE')?.value;
  if (cookie && (LOCALES as readonly string[]).includes(cookie)) return cookie;
  const header = req.headers.get('accept-language') ?? '';
  const langs = header.split(',').map((part) => {
    const [tag, q] = part.trim().split(';q=');
    return { tag: tag.toLowerCase(), q: q ? Number(q) : 1 };
  }).sort((a, b) => b.q - a.q);
  for (const { tag } of langs) {
    const base = tag.split('-')[0];
    if ((LOCALES as readonly string[]).includes(base)) return base;
  }
  return DEFAULT_LOCALE;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const first = pathname.split('/')[1];
  if ((LOCALES as readonly string[]).includes(first)) {
    const res = NextResponse.next();
    if (req.cookies.get('NEXT_LOCALE')?.value !== first) {
      res.cookies.set('NEXT_LOCALE', first, { path: '/', maxAge: 31_536_000, sameSite: 'lax' });
    }
    return res;
  }
  const url = req.nextUrl.clone();
  url.pathname = `/${preferredLocale(req)}${pathname === '/' ? '' : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!api|_next|brand|fonts|icon|apple-icon|manifest|favicon|robots|sitemap|.*\\..*).*)'],
};
