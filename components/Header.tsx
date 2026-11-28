'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LOCALES } from '@/lib/domain';
import { useI18n } from '@/lib/client/I18n';
import { Wordmark } from './Wordmark';
import { Icon } from './Icon';

export function swapLocale(pathname: string, locale: string): string {
  const parts = pathname.split('/');
  parts[1] = locale;
  return parts.join('/') || `/${locale}`;
}

export function Header({ landing = false }: { landing?: boolean }) {
  const { locale, t } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const base = `/${locale}`;
  const links = landing
    ? [
      { href: `${base}#how`, label: t.nav.how },
      { href: `${base}#science`, label: t.nav.science },
      { href: `${base}/guide`, label: t.nav.guide },
      { href: `${base}/standing`, label: t.nav.boards },
    ]
    : [
      { href: `${base}/play`, label: t.nav.play },
      { href: `${base}/guide`, label: t.nav.guide },
      { href: `${base}/standing`, label: t.nav.boards },
      { href: `${base}/me`, label: t.nav.me },
    ];
  return (
    <header className="site-header">
      <div className="wrap">
        <Wordmark href={base} />
        <nav className="nav" aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? 'page' : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <div className="lang-switch" role="group" aria-label={t.nav.language}>
            {LOCALES.map((l) => (
              <a key={l} href={swapLocale(pathname, l)} aria-current={l === locale} hrefLang={l}>
                {l.toUpperCase()}
              </a>
            ))}
          </div>
          {landing && (
            <Link className="btn btn-accent" href={`${base}/play`}>
              {t.nav.play}
              <Icon name="arrow" size={16} className="arrow" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function TabBar() {
  const { locale, t } = useI18n();
  const pathname = usePathname() ?? '';
  const base = `/${locale}`;
  const tabs = [
    { href: base, label: 'TAIlored', icon: 'eye' as const },
    { href: `${base}/play`, label: t.nav.play, icon: 'play' as const },
    { href: `${base}/standing`, label: t.nav.boards, icon: 'trophy' as const },
    { href: `${base}/me`, label: t.nav.me, icon: 'user' as const },
  ];
  return (
    <nav className="tabbar" aria-label="App">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={pathname === tab.href ? 'page' : undefined}>
          <Icon name={tab.icon} size={22} />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
