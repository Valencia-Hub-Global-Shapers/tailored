import { isLocale, localeConfig } from '@/lib/locales';

export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return 'http://localhost:3000';
}

export function hubUrl(locale: string): string {
  const lang = isLocale(locale) ? localeConfig(locale).hubSiteLang : 'en';
  return `https://valencia-hub-global-shapers.github.io/index.html?lang=${lang}`;
}
