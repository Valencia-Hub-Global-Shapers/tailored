import 'server-only';
import { randomUUID } from 'node:crypto';
import { one, sql } from '@/lib/db';
import type { AgeBand, Locale, Topic } from '@/lib/domain';
import { countryName, regionName } from '@/lib/geo';
import { generateBatch, serverKey } from '@/lib/ai/gemini';
import type { TopicRequest } from '@/lib/ai/prompt';
import { fetchHeadlines } from '@/lib/news/rss';
import { topicLabel } from '@/lib/i18n';
import { DEMO_ITEMS } from '@/lib/demo';
import { hashString, seededRandom, shuffle } from '@/lib/random';

/*
 * Content strategy, tuned for a free Gemini quota:
 *
 * - Nothing is generated for countries or topics nobody plays. Every batch
 *   is triggered by a real player and then shared with everyone in the same
 *   country and language for the rest of the day (and reused for 3 days).
 * - One request covers several topics at once (a training round needs one
 *   call at most; a Sudden Death refill of 10 fakes is one call).
 * - A per-topic daily cap and a global daily budget (lib/ai/gemini.ts)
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

const FRESH_HOURS = 72;
// Fakes are never deleted (answers to them are research data), but they are
// only served while relevant: fresh ones first, then older ones up to this age.
function maxFakeAgeHours(): number {
  const days = Number(process.env.FAKE_MAX_AGE_DAYS);
  return 24 * (Number.isFinite(days) && days > 0 ? days : 120);
}
// Context for generation must be current news: never older than this.
const EXAMPLE_MAX_HOURS = 24 * 7;
const REAL_REFRESH_SECONDS = 3 * 3600;
const PER_TOPIC = 4;
const DAILY_TOPIC_CAP = 16;
export const STREAK_BATCH = 10;
export const STREAK_LOW = 5;
const NOBODY = '00000000-0000-0000-0000-000000000000';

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

const isDemo = () => contentMode() === 'demo';

export function poolTopic(topic: Topic, seg: Segment): PoolTopic {
  if (topic === 'local') return seg.region ? `local:${seg.region}` : 'local:country';
  return topic;
}

function segOf(p: PlayerContext): Segment {
  return { locale: p.locale, country: p.country, region: p.region };
}

function interestTopics(p: PlayerContext, n: number): PoolTopic[] {
  const topics = (p.interests.length ? p.interests : ['politics', 'economy', 'health']) as Topic[];
  return shuffle(topics).slice(0, n).map((t) => poolTopic(t, segOf(p)));
}

async function acquire(key: string, seconds: number): Promise<boolean> {
  const row = await one(
    `insert into gen_locks (key, until) values ($1, now() + make_interval(secs => $2))
     on conflict (key) do update set until = excluded.until
     where gen_locks.until < now()
     returning key`,
    [key, seconds],
  );
  return row !== null;
}

let demoSeeded = false;

async function seedDemo(): Promise<void> {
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
         values ($1, 'real', $2, $3, $4, $5, $6, $7, $8, 'rss')
         on conflict do nothing`,
        [randomUUID(), seg.locale, seg.country, topic, h.headline, h.sourceName,
          h.sourceUrl, h.publishedAt],
      );
    }
  } catch (error) {
    console.error('[content] news feed failed', seg, topic, error);
  }
}

async function realExamples(seg: Segment, topic: PoolTopic, n = 8): Promise<string[]> {
  const rows = await sql<{ headline: string }>(
    `select headline from items
     where kind = 'real' and locale = $1 and country = $2 and topic = $3
       and published_at > now() - make_interval(hours => $5)
     order by published_at desc limit $4`,
    [seg.locale, seg.country, topic, n, EXAMPLE_MAX_HOURS],
  );
  return rows.map((r) => r.headline);
}

/* ---------- Fakes (Gemini, budgeted) ---------- */

async function unseenFakes(
  seg: Segment, topics: PoolTopic[] | null, participantId: string, hours = FRESH_HOURS,
): Promise<Map<string, number>> {
  const params: unknown[] = [seg.locale, seg.country, participantId, hours];
  let filter = '';
  if (topics) filter = ` and i.topic = any($${params.push(topics)})`;
  const rows = await sql<{ topic: string; n: number }>(
    `select i.topic, count(*)::int as n from items i
     where i.kind = 'fake' and i.locale = $1 and i.country = $2
       and i.created_at > now() - make_interval(hours => $4)${filter}
       and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)
     group by i.topic`,
    params,
  );
  return new Map(rows.map((r) => [r.topic, r.n]));
}

async function generatedToday(seg: Segment, topics: PoolTopic[]): Promise<Map<string, number>> {
  const rows = await sql<{ topic: string; n: number }>(
    `select topic, count(*)::int as n from items
     where kind = 'fake' and locale = $1 and country = $2 and topic = any($3)
       and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
     group by topic`,
    [seg.locale, seg.country, topics],
  );
  return new Map(rows.map((r) => [r.topic, r.n]));
}

function labelFor(seg: Segment, topic: PoolTopic): string {
  if (topic === 'top') return seg.locale === 'es' ? 'la actualidad del día' : "today's top stories";
  if (topic.startsWith('local:')) {
    const place = topic === 'local:country'
      ? countryName(seg.country, seg.locale)
      : regionName(seg.country, topic.slice(6)) ?? countryName(seg.country, seg.locale);
    return `${topicLabel(seg.locale, 'local')}: ${place}`;
  }
  return topicLabel(seg.locale, topic as Topic);
}

/**
 * Makes sure the player has at least `need` unseen fakes per topic. Topics
 * that are short are generated together in ONE request, and only if that
 * topic has not hit its daily cap for the country.
 */
export async function ensureFakes(opts: {
  seg: Segment;
  topics: PoolTopic[];
  need: number;
  participantId?: string;
  focusAge?: AgeBand | null;
  perTopic?: number;
  freshHours?: number;
  purpose?: 'daily' | 'bulk';
}): Promise<void> {
  if (isDemo() || !opts.topics.length) return;
  const seg = opts.seg;
  const pid = opts.participantId ?? NOBODY;
  const [unseen, today] = await Promise.all([
    unseenFakes(seg, opts.topics, pid, opts.freshHours),
    generatedToday(seg, opts.topics),
  ]);
  const short = opts.topics.filter((t) => (unseen.get(t) ?? 0) < opts.need
    && (today.get(t) ?? 0) < DAILY_TOPIC_CAP);
  if (!short.length) return;

  const key = `fake:${seg.locale}:${seg.country}:${[...short].sort().join(',')}`;
  if (!(await acquire(key, 90))) {
    // Another request is already generating this batch: wait for it.
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const now = await unseenFakes(seg, short, pid, opts.freshHours);
      if (short.every((t) => (now.get(t) ?? 0) >= opts.need)) return;
    }
    return;
  }

  try {
    const requests: TopicRequest[] = [];
    for (const topic of short) {
      const examples = await realExamples(seg, topic);
      if (examples.length >= 3) {
        requests.push({
          key: topic, label: labelFor(seg, topic), examples,
          count: opts.perTopic ?? PER_TOPIC,
        });
      }
    }
    if (!requests.length) return;
    const drafts = await generateBatch({
      locale: seg.locale,
      country: seg.country,
      countryName: countryName(seg.country, 'en'),
      regionName: seg.region ? regionName(seg.country, seg.region) : undefined,
      topics: requests,
      focusAge: opts.focusAge ?? null,
    }, opts.purpose ?? 'bulk');
    for (const f of drafts) {
      await sql(
        `insert into items (id, kind, locale, country, topic, age_band, headline, published_at,
          technique, explanation, appeal, tells, model)
         values ($1, 'fake', $2, $3, $4, $5, $6, now() - make_interval(hours => $7),
          $8, $9, $10, $11, $12)`,
        [randomUUID(), seg.locale, seg.country, f.topic, f.audience, f.headline,
          1 + Math.floor(Math.random() * 40), f.technique, f.explanation, f.appeal, f.tells, f.model],
      );
    }
  } catch (error) {
    // Budget spent or API down: callers fall back to older fakes.
    console.error('[content] generation skipped', key, error instanceof Error ? error.message : error);
  } finally {
    await sql(`delete from gen_locks where key = $1`, [key]);
  }
}

/* ---------- Selection ---------- */

export interface PublicItem {
  id: string;
  headline: string;
  topic: string;
  publishedAt: string;
}

interface Candidate {
  id: string;
  kind: 'real' | 'fake';
  headline: string;
  topic: string;
  age_band: string | null;
  published_at: string;
  accuracy: number | null;
}

async function candidates(opts: {
  seg: Segment;
  topics: PoolTopic[] | null;
  kind: 'real' | 'fake';
  participantId: string;
  hours?: number;
  limit: number;
  exclude?: string[];
}): Promise<Candidate[]> {
  const demo = isDemo();
  const params: unknown[] = [opts.seg.locale, opts.kind, opts.participantId];
  let where = `i.locale = $1 and i.kind = $2
    and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)`;
  if (demo) {
    where += ` and i.country in ('ZZ', $${params.push(opts.seg.country)})`;
  } else {
    where += ` and i.country = $${params.push(opts.seg.country)} and i.model <> 'demo'`;
    where += ` and i.created_at > now() - make_interval(hours => $${params.push(opts.hours ?? FRESH_HOURS)})`;
  }
  if (opts.topics) {
    const topics = demo
      ? [...opts.topics, ...opts.topics.map((t) => (t.startsWith('local:') ? 'local' : t))]
      : opts.topics;
    where += ` and i.topic = any($${params.push(topics)})`;
  }
  if (opts.exclude?.length) where += ` and not (i.id = any($${params.push(opts.exclude)}))`;
  params.push(opts.limit);
  return sql<Candidate>(
    `select i.id, i.kind, i.headline, i.topic, i.age_band, i.published_at,
       (select avg(case when a.correct then 1.0 else 0.0 end)
          from answers a where a.item_id = i.id) as accuracy
     from items i where ${where}
     order by i.created_at desc
     limit $${params.length}`,
    params,
  );
}

// Fakes aimed at the player's age group first, then the rest.
function byAudience(items: Candidate[], age: AgeBand): Candidate[] {
  const mine = items.filter((c) => c.age_band === age);
  const rest = items.filter((c) => c.age_band !== age);
  return [...shuffle(mine), ...shuffle(rest)];
}

// Fresh fakes first; if the pool is dry (budget spent), older ones.
async function fakesWithFallback(
  seg: Segment, topics: PoolTopic[] | null, pid: string, limit: number, exclude?: string[],
): Promise<Candidate[]> {
  const fresh = await candidates({ seg, topics, kind: 'fake', participantId: pid, limit, exclude });
  if (fresh.length >= Math.min(limit, 3) || isDemo()) return fresh;
  const old = await candidates({
    seg, topics: null, kind: 'fake', participantId: pid, hours: maxFakeAgeHours(), limit, exclude,
  });
  const seen = new Set(fresh.map((c) => c.id));
  return [...fresh, ...old.filter((c) => !seen.has(c.id))];
}

export function toPublic(c: { id: string; headline: string; topic: string; published_at: string | Date }): PublicItem {
  return {
    id: c.id,
    headline: c.headline,
    topic: c.topic.startsWith('local') ? 'local' : c.topic,
    publishedAt: new Date(c.published_at).toISOString(),
  };
}

export async function pickTraining(p: PlayerContext, n: number): Promise<Candidate[]> {
  const seg = segOf(p);
  const topics = interestTopics(p, 3);
  if (isDemo()) await seedDemo();
  await Promise.all(topics.map((t) => ensureReal(seg, t)));
  const fakesWanted = 2 + Math.floor(Math.random() * 3);
  // At most one Gemini request, shared with everyone in this country today.
  await ensureFakes({
    seg, topics, participantId: p.id, focusAge: p.age_band,
    need: Math.ceil(fakesWanted / topics.length) + 1,
  });
  const [reals, fakes] = await Promise.all([
    candidates({ seg, topics, kind: 'real', participantId: p.id, limit: 40 }),
    fakesWithFallback(seg, topics, p.id, 40),
  ]);
  const f = byAudience(fakes, p.age_band).slice(0, Math.min(fakesWanted, fakes.length));
  const r = shuffle(reals).slice(0, n - f.length);
  return shuffle([...f, ...r]);
}

/* ---------- Sudden Death: refilled in batches ---------- */

// Unseen fakes still available to this player (excluding the current run).
export async function streakStock(p: PlayerContext, exclude: string[]): Promise<number> {
  const row = await one<{ n: number }>(
    `select count(*)::int as n from items i
     where i.kind = 'fake' and i.locale = $1 and i.country = $2
       and i.created_at > now() - make_interval(hours => $4)
       and not (i.id = any($5))
       and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)`,
    [p.locale, p.country, p.id, FRESH_HOURS, exclude],
  );
  return row?.n ?? 0;
}

// Generates the next batch of about 10 fakes over the player's interests.
export async function refillStreak(p: PlayerContext): Promise<void> {
  if (isDemo()) return;
  const seg = segOf(p);
  const topics = interestTopics(p, 3);
  await Promise.all(topics.map((t) => ensureReal(seg, t)));
  await ensureFakes({
    seg, topics, participantId: p.id, focusAge: p.age_band,
    need: Number.MAX_SAFE_INTEGER, perTopic: Math.ceil(STREAK_BATCH / topics.length),
  });
}

export async function prepareStreak(p: PlayerContext): Promise<void> {
  if (isDemo()) {
    await seedDemo();
    return;
  }
  const seg = segOf(p);
  await Promise.all(interestTopics(p, 3).map((t) => ensureReal(seg, t)));
  // Only block the first question if there is almost nothing to play.
  if ((await streakStock(p, [])) < 3) await refillStreak(p);
}

export async function pickStreakItem(
  p: PlayerContext, position: number, exclude: string[],
): Promise<Candidate | null> {
  const seg = segOf(p);
  const wantFake = Math.random() < 0.5;
  const reals = await candidates({
    seg, topics: null, kind: 'real', participantId: p.id, limit: 60, exclude,
  });
  const fakes = wantFake || !reals.length
    ? await fakesWithFallback(seg, null, p.id, 60, exclude) : [];
  const pool = wantFake && fakes.length ? fakes : reals.length ? reals : fakes;
  if (!pool.length) return null;
  // Difficulty ramps up: early items are the ones most players get right.
  const known = pool.filter((c) => c.accuracy !== null);
  if (known.length >= 5) {
    known.sort((a, b) => Number(b.accuracy) - Number(a.accuracy));
    const band = Math.min(known.length - 1, Math.floor((position / 30) * known.length));
    const window = known.slice(Math.max(0, band - 2), band + 3);
    return window[Math.floor(Math.random() * window.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ---------- Daily Edition: one request per country and language ---------- */

export async function dailySet(seg: Segment, day: string): Promise<string[]> {
  const find = () => one<{ item_ids: string[] }>(
    `select item_ids from daily_sets where day = $1 and locale = $2 and country = $3`,
    [day, seg.locale, seg.country],
  );
  const existing = await find();
  if (existing) return existing.item_ids;

  const rand = seededRandom(hashString(`${day}:${seg.locale}:${seg.country}`));
  const fakeCount = rand() < 0.5 ? 2 : 3;
  const base: Segment = { locale: seg.locale, country: seg.country, region: null };
  let reals: Candidate[];
  let fakes: Candidate[];
  if (isDemo()) {
    await seedDemo();
    reals = await candidates({ seg: base, topics: null, kind: 'real', participantId: NOBODY, limit: 80 });
    fakes = await candidates({ seg: base, topics: null, kind: 'fake', participantId: NOBODY, limit: 80 });
  } else {
    await ensureReal(base, 'top');
    // Fresh fakes about today's news: one request per country and language.
    await ensureFakes({
      seg: base, topics: ['top'], need: fakeCount, perTopic: fakeCount + 1, freshHours: 20,
      purpose: 'daily',
    });
    reals = await candidates({ seg: base, topics: ['top'], kind: 'real', participantId: NOBODY, hours: 48, limit: 30 });
    const todays = await candidates({ seg: base, topics: ['top'], kind: 'fake', participantId: NOBODY, hours: 20, limit: 30 });
    fakes = todays.length >= fakeCount ? todays : await fakesWithFallback(base, ['top'], NOBODY, 30);
  }
  const picked = shuffle([
    ...shuffle(fakes, rand).slice(0, fakeCount),
    ...shuffle(reals, rand).slice(0, 5 - Math.min(fakeCount, fakes.length)),
  ], rand).map((c) => c.id);
  if (picked.length < 5) return picked;
  await sql(
    `insert into daily_sets (day, locale, country, item_ids) values ($1, $2, $3, $4)
     on conflict do nothing`,
    [day, seg.locale, seg.country, picked],
  );
  return (await find())?.item_ids ?? picked;
}
