import 'server-only';
import { XMLParser } from 'fast-xml-parser';
import type { Locale, Topic } from '@/lib/domain';
import { countryName, regionName } from '@/lib/geo';
import { editionFor, queryFor } from './editions';

export interface RealHeadline {
  headline: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' });

// Google News titles end with " - Outlet". Strip it so real headlines look
// exactly like generated ones; the source is revealed after answering.
function cleanTitle(title: string, source: string): string {
  let t = title.trim();
  if (source && t.endsWith(` - ${source}`)) {
    t = t.slice(0, -(source.length + 3));
  } else {
    t = t.replace(/\s[-|]\s[^-|]{2,60}$/, '');
  }
  return t.replace(/\s+/g, ' ').trim();
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && '#text' in value) {
    return String((value as Record<string, unknown>)['#text']);
  }
  return '';
}

export async function fetchHeadlines(opts: {
  locale: Locale;
  country: string;
  topic: Topic | 'top';
  region?: string | null;
  maxAgeDays?: number;
}): Promise<RealHeadline[]> {
  const ed = editionFor(opts.locale, opts.country);
  const cName = countryName(opts.country, opts.locale);
  const params = new URLSearchParams({ hl: ed.hl, gl: ed.gl, ceid: ed.ceid });
  const base = process.env.NEWS_RSS_BASE || 'https://news.google.com';
  let url: string;
  if (opts.topic === 'top' && !ed.countryInQuery) {
    url = `${base}/rss?${params}`;
  } else {
    const rName = opts.region ? regionName(opts.country, opts.region) : undefined;
    let q = opts.topic === 'top' ? cName : queryFor(opts.locale, opts.topic, cName, rName);
    if (ed.countryInQuery && opts.topic !== 'local' && opts.topic !== 'top') {
      q = `${q} ${cName}`;
    }
    params.set('q', `${q} when:${opts.maxAgeDays ?? 3}d`);
    url = `${base}/rss/search?${params}`;
  }

  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TAIlored/1.0)' },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`news feed ${res.status}`);
  const xml = await res.text();
  const doc = parser.parse(xml);
  const raw = doc?.rss?.channel?.item ?? [];
  const items = Array.isArray(raw) ? raw : [raw];

  const seen = new Set<string>();
  const out: RealHeadline[] = [];
  for (const item of items) {
    const source = textOf(item.source);
    const headline = cleanTitle(textOf(item.title), source);
    const link = textOf(item.link);
    if (!headline || !link || headline.length < 25 || headline.length > 180) continue;
    const key = headline.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const date = new Date(textOf(item.pubDate));
    out.push({
      headline,
      sourceName: source || new URL(link).hostname,
      sourceUrl: link,
      publishedAt: Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString(),
    });
  }
  return out;
}
