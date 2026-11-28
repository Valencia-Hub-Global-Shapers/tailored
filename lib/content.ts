import 'server-only';
import { randomUUID } from 'node:crypto';
import { one, sql } from '@/lib/db';
import type { AgeBand, Locale, Topic } from '@/lib/domain';
import { countryName, regionName } from '@/lib/geo';
import { generateFakes, modelName, serverKey } from '@/lib/ai/gemini';
import { fetchHeadlines } from '@/lib/news/rss';
import { topicLabel } from '@/lib/i18n';
import { DEMO_ITEMS } from '@/lib/demo';
import { hashString, seededRandom, shuffle } from '@/lib/random';

export type PoolTopic = Topic | 'top' | `local:${string}`;

const FRESH_HOURS = 72;
const REAL_TARGET = 10;
const FAKE_BATCH = 6;

export interface Segment {
  locale: Locale;
  country: string;
  region?: string | null;
}

export function poolTopic(topic: Topic, seg: Segment): PoolTopic {
  if (topic === 'local') return seg.region ? `local:${seg.region}` : 'local:country';
  return topic;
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

function isDemo(): boolean {
  return !serverKey();
}

export function contentMode(): 'live' | 'demo' {
  return isDemo() ? 'demo' : 'live';
}

let demoSeeded = false;

async function seedDemo(): Promise<void> {
  if (demoSeeded) return;
  const existing = await one<{ n: number }>(
    `select count(*)::int as n from items where model = 'demo'`,
  );
  if (!existing || existing.n === 0) {
    for (const item of DEMO_ITEMS) {
      const hoursAgo = 2 + (hashString(item.headline) % 40);
      await sql(
        `insert into items (id, kind, locale, country, topic, headline, source_name,
          source_url, published_at, technique, explanation, appeal, tells, verify, model)
         values ($1, $2, $3, 'ZZ', $4, $5, $6, $7, now() - make_interval(hours => $8),
          $9, $10, $11, $12, $13, 'demo')
         on conflict do nothing`,
        [
          randomUUID(), item.kind, item.locale, item.topic, item.headline,
          item.sourceName ?? null, item.sourceUrl ?? null, hoursAgo,
          item.technique ?? null, item.explanation ?? null, item.appeal ?? null,
          item.tells ?? [], item.verify ?? null,
        ],
      );
    }
  }
  demoSeeded = true;
}

async function countPool(
  seg: Segment, topic: PoolTopic, kind: 'real' | 'fake', ageBand?: AgeBand | null,
  ownerId?: string,
): Promise<number> {
  const params: unknown[] = [seg.locale, seg.country, topic, kind, FRESH_HOURS];
  let extra = ' and owner_id is null';
  if (ownerId) {
    params.push(ownerId);
    extra = ` and owner_id = $${params.length}`;
  }
  if (kind === 'fake' && ageBand !== undefined) {
    params.push(ageBand);
    extra += ` and age_band is not distinct from $${params.length}`;
  }
  const row = await one<{ n: number }>(
    `select count(*)::int as n from items
     where locale = $1 and country = $2 and topic = $3 and kind = $4
       and created_at > now() - make_interval(hours => $5)${extra}`,
    params,
  );
  return row?.n ?? 0;
}

export async function ensureReal(seg: Segment, topic: PoolTopic): Promise<void> {
  if ((await countPool(seg, topic, 'real')) >= REAL_TARGET) return;
  const key = `real:${seg.locale}:${seg.country}:${topic}`;
  if (!(await acquire(key, 1800))) return;
  const feedTopic = topic.startsWith('local:') ? 'local' : (topic as Topic | 'top');
  const region = topic.startsWith('local:') && topic !== 'local:country'
    ? topic.slice(6) : seg.region;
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
    console.error('[content] news feed failed', key, error);
  }
}

async function realExamples(seg: Segment, topic: PoolTopic, n = 10): Promise<string[]> {
  const rows = await sql<{ headline: string }>(
    `select headline from items
     where kind = 'real' and locale = $1 and country = $2 and topic = $3
     order by published_at desc limit $4`,
    [seg.locale, seg.country, topic, n],
  );
  return rows.map((r) => r.headline);
}

export async function ensureFakes(opts: {
  seg: Segment;
  topic: PoolTopic;
  ageBand: AgeBand | null;
  need: number;
  byok?: { apiKey: string; ownerId: string; interests: string[]; sources: string[] };
}): Promise<void> {
  const { seg, topic, ageBand, byok } = opts;
  const apiKey = byok?.apiKey ?? serverKey();
  if (!apiKey) return;
  const have = await countPool(seg, topic, 'fake', ageBand, byok?.ownerId);
  if (have >= opts.need) return;

  const key = `fake:${seg.locale}:${seg.country}:${topic}:${ageBand ?? '*'}:${byok?.ownerId ?? 'shared'}`;
  if (!(await acquire(key, 90))) {
    // Someone else is generating this segment; wait for their batch.
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      if ((await countPool(seg, topic, 'fake', ageBand, byok?.ownerId)) >= opts.need) return;
    }
    return;
  }
  try {
    const examples = await realExamples(seg, topic);
    if (examples.length < 3) return;
    const label = topic === 'top'
      ? (seg.locale === 'es' ? 'la actualidad del día' : "today's top stories")
      : topic.startsWith('local:')
        ? `${topicLabel(seg.locale, 'local')}: ${topic === 'local:country'
          ? countryName(seg.country, seg.locale)
          : regionName(seg.country, topic.slice(6)) ?? ''}`
        : topicLabel(seg.locale, topic as Topic);
    const fakes = await generateFakes({
      apiKey,
      profile: {
        locale: seg.locale,
        country: seg.country,
        countryName: countryName(seg.country, 'en'),
        regionName: seg.region ? regionName(seg.country, seg.region) : undefined,
        ageBand,
        interests: byok?.interests,
        sources: byok?.sources,
      },
      topicLabel: label,
      examples,
      count: Math.max(FAKE_BATCH, opts.need - have),
    });
    for (const f of fakes) {
      const hoursAgo = 1 + Math.floor(Math.random() * 40);
      await sql(
        `insert into items (id, kind, locale, country, topic, age_band, owner_id, headline,
          published_at, technique, explanation, appeal, tells, model)
         values ($1, 'fake', $2, $3, $4, $5, $6, $7, now() - make_interval(hours => $8),
          $9, $10, $11, $12, $13)`,
        [randomUUID(), seg.locale, seg.country, topic, ageBand, byok?.ownerId ?? null,
          f.headline, hoursAgo, f.technique, f.explanation, f.appeal, f.tells, modelName()],
      );
    }
  } catch (error) {
    console.error('[content] generation failed', key, error);
    if (byok) throw error;
  }
}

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
  published_at: string;
  accuracy: number | null;
}

async function candidates(opts: {
  seg: Segment;
  topics: PoolTopic[] | null;
  kind: 'real' | 'fake';
  participantId: string;
  ageBand?: AgeBand | null;
  ownerId?: string;
  limit: number;
}): Promise<Candidate[]> {
  const demo = isDemo();
  const params: unknown[] = [opts.seg.locale, opts.kind, opts.participantId];
  let where = `i.locale = $1 and i.kind = $2
    and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)`;
  if (demo) {
    where += ` and i.country in ('ZZ', $${params.push(opts.seg.country)})`;
  } else {
    where += ` and i.country = $${params.push(opts.seg.country)} and i.model <> 'demo'`;
  }
  if (opts.topics) {
    const topics = demo
      ? [...opts.topics, ...opts.topics.map((t) => (t.startsWith('local:') ? 'local' : t))]
      : opts.topics;
    where += ` and i.topic = any($${params.push(topics)})`;
  }
  if (opts.ownerId) {
    where += ` and (i.owner_id is null or i.owner_id = $${params.push(opts.ownerId)})`;
  } else {
    where += ' and i.owner_id is null';
  }
  if (opts.kind === 'fake' && opts.ageBand && !demo) {
    where += ` and (i.age_band is null or i.age_band = $${params.push(opts.ageBand)})`;
  }
  params.push(opts.limit);
  return sql<Candidate>(
    `select i.id, i.kind, i.headline, i.topic, i.published_at,
       (select avg(case when a.correct then 1.0 else 0.0 end)
          from answers a where a.item_id = i.id) as accuracy
     from items i where ${where}
     order by ${opts.ownerId ? 'i.owner_id is null, ' : ''}i.created_at desc
     limit $${params.length}`,
    params,
  );
}

export function toPublic(c: { id: string; headline: string; topic: string; published_at: string | Date }): PublicItem {
  return {
    id: c.id,
    headline: c.headline,
    topic: c.topic.startsWith('local') ? 'local' : c.topic,
    publishedAt: new Date(c.published_at).toISOString(),
  };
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

function interestTopics(p: PlayerContext): Topic[] {
  const topics = p.interests.filter(Boolean) as Topic[];
  return topics.length ? topics : ['politics', 'economy', 'health'];
}

export async function pickTraining(
  p: PlayerContext, n: number, byokKey?: string,
): Promise<Candidate[]> {
  const seg: Segment = { locale: p.locale, country: p.country, region: p.region };
  const chosen = shuffle(interestTopics(p)).slice(0, 3).map((t) => poolTopic(t, seg));
  if (isDemo()) await seedDemo();
  await Promise.all(chosen.map((t) => ensureReal(seg, t)));
  const fakesWanted = 2 + Math.floor(Math.random() * 3);
  await Promise.all(chosen.map((t) => ensureFakes({
    seg, topic: t, ageBand: p.age_band, need: Math.ceil(fakesWanted / chosen.length) + 2,
    byok: byokKey ? {
      apiKey: byokKey, ownerId: p.id, interests: p.interests, sources: p.sources,
    } : undefined,
  })));
  const [reals, fakes] = await Promise.all([
    candidates({ seg, topics: chosen, kind: 'real', participantId: p.id, limit: 40 }),
    candidates({
      seg, topics: chosen, kind: 'fake', participantId: p.id, ageBand: p.age_band,
      ownerId: byokKey ? p.id : undefined, limit: 40,
    }),
  ]);
  const f = (byokKey ? fakes : shuffle(fakes)).slice(0, Math.min(fakesWanted, fakes.length));
  const r = shuffle(reals).slice(0, n - f.length);
  return shuffle([...f, ...r]);
}

export async function pickStreakItem(
  p: PlayerContext, position: number, exclude: string[],
): Promise<Candidate | null> {
  const seg: Segment = { locale: p.locale, country: p.country, region: p.region };
  if (isDemo()) await seedDemo();
  const kind: 'real' | 'fake' = Math.random() < 0.5 ? 'real' : 'fake';
  const fetchPool = async () => {
    const rows = await candidates({
      seg, topics: null, kind, participantId: p.id, ageBand: p.age_band, limit: 60,
    });
    return rows.filter((r) => !exclude.includes(r.id));
  };
  let pool = await fetchPool();
  if (pool.length < 3) {
    const topic = poolTopic(shuffle(interestTopics(p))[0], seg);
    await ensureReal(seg, topic);
    if (kind === 'fake') {
      await ensureFakes({ seg, topic, ageBand: p.age_band, need: FAKE_BATCH });
    }
    pool = await fetchPool();
  }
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

export async function dailySet(seg: Segment, day: string): Promise<string[]> {
  const existing = await one<{ item_ids: string[] }>(
    `select item_ids from daily_sets where day = $1 and locale = $2 and country = $3`,
    [day, seg.locale, seg.country],
  );
  if (existing) return existing.item_ids;

  const rand = seededRandom(hashString(`${day}:${seg.locale}:${seg.country}`));
  const fakeCount = rand() < 0.5 ? 2 : 3;
  let reals: Candidate[];
  let fakes: Candidate[];
  const base = { seg: { ...seg, region: null }, participantId: '00000000-0000-0000-0000-000000000000' };
  if (isDemo()) {
    await seedDemo();
    reals = await candidates({ ...base, topics: null, kind: 'real', limit: 80 });
    fakes = await candidates({ ...base, topics: null, kind: 'fake', limit: 80 });
  } else {
    await ensureReal(base.seg, 'top');
    await ensureFakes({ seg: base.seg, topic: 'top', ageBand: null, need: fakeCount + 3 });
    reals = await candidates({ ...base, topics: ['top'], kind: 'real', limit: 30 });
    fakes = await candidates({ ...base, topics: ['top'], kind: 'fake', limit: 30 });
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
  const saved = await one<{ item_ids: string[] }>(
    `select item_ids from daily_sets where day = $1 and locale = $2 and country = $3`,
    [day, seg.locale, seg.country],
  );
  return saved?.item_ids ?? picked;
}
