'use client';

import { createContext, useContext } from 'react';
import type { Locale } from '@/lib/domain';
import type { Dict } from '@/lib/i18n/en';

interface Ctx {
  locale: Locale;
  t: Dict;
}

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ locale, dict, children }: {
  locale: Locale; dict: Dict; children: React.ReactNode;
}) {
  return <I18nContext.Provider value={{ locale, t: dict }}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n outside provider');
  return ctx;
}

export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? `{${k}}`));
}

export function timeAgo(iso: string, t: Dict): string {
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 60) return format(t.common.minutesAgo, { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 48) return format(t.common.hoursAgo, { n: hours });
  return format(t.common.daysAgo, { n: Math.round(hours / 24) });
}
