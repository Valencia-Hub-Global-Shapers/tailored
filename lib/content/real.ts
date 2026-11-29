import 'server-only';
import { randomUUID } from 'node:crypto';
import { acquire, EXAMPLE_MAX_HOURS, isDemo, REAL_REFRESH_SECONDS, type PoolTopic, type Segment } from './shared';
import { sql } from '@/lib/db';
import type { Topic } from '@/lib/domain';
import { fetchHeadlines } from '@/lib/news/rss';

/* ---------- Real headlines (RSS, free) ---------- */

export async function ensureReal(seg: Segment, topic: PoolTopic): Promise<void> {
  if (isDemo()) return;
  // Refetch a feed at most every few hours, and only when someone plays it.
  if (!(await acquire(`real:${seg.locale}:${seg.country}:${topic}`, REAL_REFRESH_SECONDS))) return;
  const feedTopic = topic.startsWith('local:') ? 'local' : (topic as Topic | 'top');
  const region = topic.startsWith('local:') && topic !== 'local:country' ? topic.slice(6) : seg.region;
  try {
    const headlines = await fetchHeadlines({
      locale: seg.locale, country: seg.country, topic: feedTopic, region,
    });
    for (const h of headlines.slice(0, 30)) {
      await sql(
        `insert into items (id, kind, locale, country, topic, headline, source_name,
          source_url, published_at, model)
         select $1, 'real', $2, $3, $4, $5, $6, $7, $8, 'rss'
         where not exists (
           select 1 from items
           where kind = 'real' and locale = $2 and country = $3 and lower(headline) = lower($5))
         on conflict do nothing`,
        [randomUUID(), seg.locale, seg.country, topic, h.headline, h.sourceName,
          h.sourceUrl, h.publishedAt],
      );
    }
  } catch (error) {
    console.error('[content] news feed failed', seg, topic, error);
  }
}

export async function realExamples(seg: Segment, topic: PoolTopic, n = 8): Promise<string[]> {
  const rows = await sql<{ headline: string }>(
    `select headline from items
     where kind = 'real' and locale = $1 and country = $2 and topic = $3
       and published_at > now() - make_interval(hours => $5)
     order by published_at desc limit $4`,
    [seg.locale, seg.country, topic, n, EXAMPLE_MAX_HOURS],
  );
  return rows.map((r) => r.headline);
}
