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

type NavItem = {
  href: string;
  label: string;
  icon: 'play' | 'book' | 'trophy' | 'user';
  /** Highlight the item for any path under this prefix. */
  match: string;
};

/** Single source of truth for navigation: used by the header and the mobile tab bar. */
function useNavItems(): NavItem[] {
  const { locale, t } = useI18n();
  const base = `/${locale}`;
  return [
    { href: `${base}/play`, label: t.nav.play, icon: 'play', match: `${base}/play` },
    { href: `${base}/guide`, label: t.nav.guide, icon: 'book', match: `${base}/guide` },
    { href: `${base}/standing`, label: t.nav.boards, icon: 'trophy', match: `${base}/standing` },
    { href: `${base}/me`, label: t.nav.me, icon: 'user', match: `${base}/me` },
  ];
}

function isActive(pathname: string, match: string): boolean {
  return pathname === match || pathname.startsWith(`${match}/`);
}

/**
 * Site-wide navigation. The same four destinations are reachable from every
 * page: as links in the header on desktop and as a bottom tab bar on mobile.
 * Pass `tabs={false}` for pages that should not show the mobile tab bar.
 */
export function Header({ tabs = true }: { tabs?: boolean }) {
  const { locale, t } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const items = useNavItems();
  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <Wordmark href={`/${locale}`} />
          <nav className="nav" aria-label="Main">
            {items.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                className={i === 0 ? 'nav-cta' : undefined}
                aria-current={isActive(pathname, item.match) ? 'page' : undefined}
              >
                {item.label}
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
          </div>
        </div>
      </header>
      {tabs && <TabBar items={items} pathname={pathname} />}
    </>
  );
}

function TabBar({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <nav className="tabbar" aria-label="App">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.match) ? 'page' : undefined}
        >
          <Icon name={item.icon} size={22} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
