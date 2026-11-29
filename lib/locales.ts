/*
 * The language registry: the single place that says which languages exist
 * and what is special about each one. Everything else in the app asks this
 * file instead of comparing against 'es' or 'en'.
 *
 * It holds only plain data, so it is safe to import from the browser.
 * Longer per-language content lives in typed records elsewhere, and the
 * compiler lists what is missing as soon as a language is added here:
 *   lib/i18n/index.ts       interface texts    (DICTS)
 *   lib/i18n/guide.ts       technique guide    (GUIDES)
 *   lib/news/editions.ts    Google News        (NEWS)
 *   lib/demo.ts             demo headlines     (DEMO)
 *   components/landing/HeroStack.tsx  landing  (HERO_SAMPLES)
 * See docs/anadir-un-idioma.md for the full checklist.
 */

export interface LocaleConfig {
  /** Name of the language in itself, for pickers: "Español". */
  label: string;
  /** Two or three letters for the compact switcher in the header. */
  short: string;
  dir: 'ltr' | 'rtl';
  /** Value for the og:locale tag. */
  openGraph: string;
  /** Language of the Global Shapers Valencia website to link to. */
  hubSiteLang: 'en' | 'es';
  /**
   * How the AI is told which kind of newspaper language to write. A
   * country-specific entry wins; {country} is replaced by the English
   * country name.
   */
  variety: { byCountry: Record<string, string>; otherwise: string };
  /** How "today's top stories" reads inside the AI prompt. */
  topStories: string;
}

const REGISTRY = {
  en: {
    label: 'English',
    short: 'EN',
    dir: 'ltr',
    openGraph: 'en_GB',
    hubSiteLang: 'en',
    variety: {
      byCountry: {
        US: 'American English as written by US newspapers',
        GB: 'British English as written by UK newspapers',
      },
      otherwise: 'English as written by English-language newspapers covering {country}',
    },
    topStories: "today's top stories",
  },
  es: {
    label: 'Español',
    short: 'ES',
    dir: 'ltr',
    openGraph: 'es_ES',
    hubSiteLang: 'es',
    variety: {
      byCountry: { ES: 'Spanish as written by newspapers in Spain' },
      otherwise: 'Spanish as written by newspapers in {country}',
    },
    topStories: 'la actualidad del día',
  },
} as const satisfies Record<string, LocaleConfig>;

export type Locale = keyof typeof REGISTRY;
export const LOCALES = Object.keys(REGISTRY) as Locale[];
export const DEFAULT_LOCALE: Locale = 'en';

export function isLocale(value: string): value is Locale {
  return Object.prototype.hasOwnProperty.call(REGISTRY, value);
}

export function localeConfig(locale: Locale): LocaleConfig {
  return REGISTRY[locale];
}

export function languageVariety(locale: Locale, country: string, countryName: string): string {
  const { byCountry, otherwise } = localeConfig(locale).variety;
  return (byCountry[country] ?? otherwise).replace('{country}', countryName);
}
