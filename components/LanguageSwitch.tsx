'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useI18n } from '@/lib/client/I18n';
import { LOCALES, localeConfig } from '@/lib/locales';

// Up to this many languages the switcher is a row of compact buttons; with
// more it becomes a menu, so adding languages never needs a header redesign.
export const COMPACT_MAX = 3;

export function swapLocale(pathname: string, locale: string): string {
  const parts = pathname.split('/');
  parts[1] = locale;
  return parts.join('/') || `/${locale}`;
}

export function LanguageSwitch() {
  const { locale, t } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const router = useRouter();

  if (LOCALES.length > COMPACT_MAX) {
    return (
      <select
        className="lang-select"
        aria-label={t.nav.language}
        value={locale}
        onChange={(e) => router.push(swapLocale(pathname, e.target.value))}
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>{localeConfig(l).label}</option>
        ))}
      </select>
    );
  }
  return (
    <div className="lang-switch" role="group" aria-label={t.nav.language}>
      {LOCALES.map((l) => (
        <a
          key={l} href={swapLocale(pathname, l)} aria-current={l === locale}
          hrefLang={l} lang={l} title={localeConfig(l).label}
        >
          {localeConfig(l).short}
        </a>
      ))}
    </div>
  );
}
