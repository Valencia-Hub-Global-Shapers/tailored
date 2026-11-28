import type { Locale, Topic } from '@/lib/domain';
import { en, type Dict } from './en';
import { es } from './es';

const DICTS: Record<Locale, Dict> = { en, es };

export type { Dict };

export function getDict(locale: Locale): Dict {
  return DICTS[locale];
}

export function topicLabel(locale: Locale, topic: Topic | 'top'): string {
  return DICTS[locale].topics[topic];
}

export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`));
}
