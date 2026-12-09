import 'server-only';
import { randomUUID } from 'node:crypto';
import { one, sql } from '@/lib/db';
import type { AgeBand, Locale, Topic } from '@/lib/domain';
import { serverKey } from '@/lib/ai/client';
import { DEMO_ITEMS } from '@/lib/demo';
import { hashString, shuffle } from '@/lib/random';


/*
 * Content strategy, tuned to keep AI requests (and their cost) low:
 *
 * - Nothing is generated for countries or topics nobody plays. Every batch
 *   is triggered by a real player and then shared with everyone in the same
 *   country and language for the rest of the day (and reused for 3 days).
 * - One request covers several topics at once (a training round needs one
 *   call at most; a Sudden Death refill of 10 fakes is one call).
 * - A per-topic daily cap and a global daily budget (lib/ai/client.ts)
 *   bound the number of calls no matter how many people play.
 * - When the budget is spent or the API fails, older fakes (up to 4 months,
 *   FAKE_MAX_AGE_DAYS) are served instead of failing, newest first.
 * - Every batch is written with the latest real headlines for that country,
 *   language and topic as context (never older than a week), so fakes track
 *   what is happening now. Without current headlines, nothing is generated.
 * - Real headlines come from RSS, which is free; each feed is fetched at
 *   most every few hours per country, language and topic.
 */

export type PoolTopic = Topic | 'top' | `local:${string}`;

export const FRESH_HOURS = 72;
// Fakes are never deleted (answers to them are research data), but they are
// only served while relevant: fresh ones first, then older ones up to this age.
export function maxFakeAgeHours(): number {
  const days = Number(process.env.FAKE_MAX_AGE_DAYS);
  return 24 * (Number.isFinite(days) && days > 0 ? days : 120);
}
// Context for generation must be current news: never older than this.
export const EXAMPLE_MAX_HOURS = 24 * 7;
export const REAL_REFRESH_SECONDS = 3 * 3600;
export const PER_TOPIC = 4;
export const DAILY_TOPIC_CAP = 16;
export const STREAK_BATCH = 10;
export const STREAK_LOW = 5;
export const NOBODY = '00000000-0000-0000-0000-000000000000';

export interface Segment {
  locale: Locale;
  country: string;
  region?: string | null;
}

export interface PlayerContext {
  id: string;
  locale: Locale;
  country: string;
  region: string | null;
  age_band: AgeBand;
  interests: string[];
  sources: string[];
}

export function contentMode(): 'live' | 'demo' {
  return serverKey() ? 'live' : 'demo';
}

export const isDemo = () => contentMode() === 'demo';

export function poolTopic(topic: Topic, seg: Segment): PoolTopic {
  if (topic === 'local') return seg.region ? `local:${seg.region}` : 'local:country';
  return topic;
}

export function segOf(p: PlayerContext): Segment {
  return { locale: p.locale, country: p.country, region: p.region };
}

export function interestTopics(p: PlayerContext, n: number): PoolTopic[] {
  const topics = (p.interests.length ? p.interests : ['politics', 'economy', 'health']) as Topic[];
  return shuffle(topics).slice(0, n).map((t) => poolTopic(t, segOf(p)));
}

export async function acquire(key: string, seconds: number): Promise<boolean> {
  const row = await one(
    `insert into gen_locks (key, until) values ($1, now() + make_interval(secs => $2))
     on conflict (key) do update set until = excluded.until
     where gen_locks.until < now()
     returning key`,
    [key, seconds],
  );
  return row !== null;
}

/*
 * Generation failures used to live only in the server logs, so a round made
 * only of real headlines gave no clue why. They are also kept here (last 200)
 * and listed by /api/health for the team (npm run check:deploy).
 */
// "en-DE-NW": region codes already start with the country.
function segmentLabel(seg: Segment): string {
  const region = seg.region?.startsWith(`${seg.country}-`) ? seg.region.slice(seg.country.length + 1) : seg.region;
  return `${seg.locale}-${seg.country}${region ? `-${region}` : ''}`;
}

export async function logProblem(seg: Segment, stage: string, detail: string): Promise<void> {
  console.error(`[content] ${stage}`, seg, detail);
  try {
    await sql(
      `insert into gen_problems (segment, stage, detail) values ($1, $2, $3)`,
      [segmentLabel(seg), stage, detail.slice(0, 1000)],
    );
    await sql(`delete from gen_problems where id <= (select max(id) - 200 from gen_problems)`);
  } catch {
    // Diagnostics must never break a round.
  }
}

let demoSeeded = false;

export async function seedDemo(): Promise<void> {
  if (demoSeeded) return;
  const existing = await one<{ n: number }>(`select count(*)::int as n from items where model = 'demo'`);
  if (!existing?.n) {
    for (const item of DEMO_ITEMS) {
      await sql(
        `insert into items (id, kind, locale, country, topic, headline, source_name,
          source_url, published_at, technique, explanation, appeal, tells, verify, model)
         values ($1, $2, $3, 'ZZ', $4, $5, $6, $7, now() - make_interval(hours => $8),
          $9, $10, $11, $12, $13, 'demo')`,
        [
          randomUUID(), item.kind, item.locale, item.topic, item.headline,
          item.sourceName ?? null, item.sourceUrl ?? null, 2 + (hashString(item.headline) % 40),
          item.technique ?? null, item.explanation ?? null, item.appeal ?? null,
          item.tells ?? [], item.verify ?? null,
        ],
      );
    }
  }
  demoSeeded = true;
}
