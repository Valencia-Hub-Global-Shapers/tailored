import type { Locale } from '@/lib/domain';
import regions from './geo/regions.json';
import countries from './geo/countries.json';

const REGIONS = regions as Record<string, Record<string, string>>;
export const COUNTRY_CODES = (countries as string[]).filter((c) => c !== 'UN');

const displayNames: Partial<Record<Locale, Intl.DisplayNames>> = {};

export function countryName(code: string, locale: Locale): string {
  try {
    displayNames[locale] ??= new Intl.DisplayNames([locale], { type: 'region' });
    return displayNames[locale]!.of(code) ?? code;
  } catch {
    return code;
  }
}

export function regionsOf(country: string): Record<string, string> | null {
  return REGIONS[country] ?? null;
}

export function regionName(country: string, region: string): string | undefined {
  return REGIONS[country]?.[region];
}

export function isCountry(code: unknown): code is string {
  return typeof code === 'string' && COUNTRY_CODES.includes(code);
}

export function flag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}
