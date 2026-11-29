import { describe, expect, it } from 'vitest';
import { DEMO_ITEMS } from '@/lib/demo';
import { TECHNIQUES, TOPICS } from '@/lib/domain';
import { getDict } from '@/lib/i18n';
import { getGuide } from '@/lib/i18n/guide';
import {
  DEFAULT_LOCALE, LOCALES, isLocale, languageVariety, localeConfig,
} from '@/lib/locales';
import { editionFor, queryFor } from '@/lib/news/editions';

/*
 * These checks run for every language in the registry, so a language added
 * later is held to the same standard as English and Spanish: nothing
 * missing, and the {placeholders} inside texts intact.
 */

const reference = getDict(DEFAULT_LOCALE);
const others = LOCALES.filter((l) => l !== DEFAULT_LOCALE);

type Leaf = { path: string; value: string };

function leaves(node: unknown, path = ''): Leaf[] {
  if (typeof node === 'string') return [{ path, value: node }];
  if (Array.isArray(node)) return node.flatMap((n, i) => leaves(n, `${path}[${i}]`));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  }
  return [{ path, value: String(node) }];
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the registry', () => {
  it('has unique, URL-safe codes and a default that exists', () => {
    expect(new Set(LOCALES).size).toBe(LOCALES.length);
    for (const l of LOCALES) expect(l).toMatch(/^[a-z]{2,3}$/);
    expect(LOCALES).toContain(DEFAULT_LOCALE);
  });

  it('describes every language completely', () => {
    for (const l of LOCALES) {
      const c = localeConfig(l);
      expect(c.label.length).toBeGreaterThan(1);
      expect(c.short.length).toBeGreaterThanOrEqual(2);
      expect(['ltr', 'rtl']).toContain(c.dir);
      expect(c.openGraph).toMatch(/^[a-z]{2}_[A-Z]{2}$/);
      expect(['en', 'es']).toContain(c.hubSiteLang);
      expect(c.topStories.length).toBeGreaterThan(3);
      expect(c.variety.otherwise).toContain('{country}');
    }
  });

  it('only recognises its own languages', () => {
    expect(isLocale('es')).toBe(true);
    expect(isLocale('xx')).toBe(false);
    expect(isLocale('constructor')).toBe(false);
    expect(isLocale('toString')).toBe(false);
  });

  it('tells the AI which kind of newspaper language to write', () => {
    expect(languageVariety('es', 'ES', 'Spain')).toBe('Spanish as written by newspapers in Spain');
    expect(languageVariety('es', 'MX', 'Mexico')).toBe('Spanish as written by newspapers in Mexico');
    expect(languageVariety('en', 'US', 'United States')).toContain('American English');
    expect(languageVariety('en', 'NG', 'Nigeria')).toContain('covering Nigeria');
  });
});

describe.each(others)('interface texts: %s', (locale) => {
  const dict = getDict(locale);
  const ref = new Map(leaves(reference).map((l) => [l.path, l.value]));
  const own = new Map(leaves(dict).map((l) => [l.path, l.value]));

  it('has exactly the same texts as the default language', () => {
    expect([...own.keys()].sort()).toEqual([...ref.keys()].sort());
  });

  it('keeps every {placeholder} that the default language has', () => {
    const broken = [...ref.entries()]
      .filter(([path, value]) => placeholders(value).join() !== placeholders(own.get(path) ?? '').join())
      .map(([path]) => path);
    expect(broken).toEqual([]);
  });

  it('has no empty texts', () => {
    expect([...own.entries()].filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([]);
  });
});

describe.each(LOCALES)('technique guide: %s', (locale) => {
  const guide = getGuide(locale);

  it('explains all eight techniques in full', () => {
    for (const tech of TECHNIQUES) {
      const g = guide.techniques[tech];
      expect(g.what.length).toBeGreaterThan(20);
      expect(g.why.length).toBeGreaterThan(20);
      expect(g.example.headline.length).toBeGreaterThan(20);
      expect(g.signs.length).toBeGreaterThanOrEqual(3);
      expect(g.action.length).toBeGreaterThan(10);
    }
  });

  it('has the same number of routine steps and sections as English', () => {
    const en = getGuide(DEFAULT_LOCALE);
    expect(guide.routine.steps).toHaveLength(en.routine.steps.length);
    expect(guide.ai.text).toHaveLength(en.ai.text.length);
  });
});

describe.each(LOCALES)('demo content: %s', (locale) => {
  const items = DEMO_ITEMS.filter((i) => i.locale === locale);

  it('has enough real and fake headlines to play a full round', () => {
    expect(items.filter((i) => i.kind === 'real').length).toBeGreaterThanOrEqual(8);
    expect(items.filter((i) => i.kind === 'fake').length).toBeGreaterThanOrEqual(8);
  });

  it('explains every fake', () => {
    for (const f of items.filter((i) => i.kind === 'fake')) {
      expect(f.technique).toBeTruthy();
      expect(f.explanation?.length).toBeGreaterThan(10);
      expect(f.appeal?.length).toBeGreaterThan(10);
      expect(f.tells?.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe.each(LOCALES)('news: %s', (locale) => {
  it('has a search for every topic and a fallback edition', () => {
    for (const topic of TOPICS.filter((t) => t !== 'local')) {
      expect(queryFor(locale, topic, 'Anywhere').length).toBeGreaterThan(5);
    }
    const edition = editionFor(locale, 'ZZ');
    expect(edition.countryInQuery).toBe(true);
    expect(edition.hl).toBeTruthy();
    expect(edition.ceid).toContain(':');
  });
});
