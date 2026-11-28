import 'server-only';
import { one, sql } from '@/lib/db';
import { todayUtc, type Technique } from '@/lib/domain';
import type { Participant } from '@/lib/players';

// Instead of naming people on a leaderboard, every player sees where they
// stand: the share of other players they beat, worldwide, in their country
// and in their generation. No names or aliases are ever needed.

export type Metric = 'daily' | 'streak' | 'accuracy';
export type Scope = 'global' | 'country' | 'generation';

export const MIN_ACCURACY_ANSWERS = 3;

export interface Standing {
  value: number | null;
  scopes: Record<Scope, { percentile: number | null; players: number }>;
}

// Each metric is a per-player value; the percentile is computed over it.
function metricSql(metric: Metric): { sql: string; params: unknown[] } {
  switch (metric) {
    case 'daily':
      return {
        sql: `select r.participant_id as pid, r.score::float as value
              from runs r where r.mode = 'daily' and r.day = $1 and r.finished_at is not null`,
        params: [todayUtc()],
      };
    case 'streak':
      return {
        sql: `select r.participant_id as pid, max(r.correct)::float as value
              from runs r where r.mode = 'streak' and r.finished_at is not null
              group by r.participant_id`,
        params: [],
      };
    case 'accuracy':
      return {
        sql: `select a.participant_id as pid, avg(case when a.correct then 100.0 else 0 end) as value
              from answers a where a.created_at > now() - interval '30 days'
              group by a.participant_id having count(*) >= $1`,
        params: [MIN_ACCURACY_ANSWERS],
      };
  }
}

/*
 * Percentiles at scale: with thousands of players, the distribution of every
 * other player's value is read at most once a minute per server instance and
 * kept sorted, so each
 * request is a few binary searches instead of a full-table scan. The
 * player's own value is always read fresh, so a round just finished shows
 * up immediately.
 */
const DIST_TTL_MS = 60_000;
const DIST_CACHE_MIN = 2000;

interface Entry { pid: string; value: number; country: string; age_band: string }

interface Distribution {
  at: number;
  entries: Entry[];
  sorted: Record<string, number[]>;
}

const distributions = new Map<string, Distribution>();

function cacheKey(metric: Metric): string {
  return metric === 'daily' ? `daily:${todayUtc()}` : metric;
}

async function distribution(metric: Metric): Promise<Distribution> {
  const key = cacheKey(metric);
  const cached = distributions.get(key);
  if (cached && Date.now() - cached.at < DIST_TTL_MS) return cached;
  const m = metricSql(metric);
  const rows = await sql<{ pid: string; value: number; country: string; age_band: string }>(
    `select x.pid, x.value, p.country, p.age_band
     from (${m.sql}) x join participants p on p.id = x.pid`,
    m.params,
  );
  const entries = rows.map((r) => ({ ...r, value: Number(r.value) }));
  const sorted: Record<string, number[]> = {};
  const add = (k: string, v: number) => { (sorted[k] ??= []).push(v); };
  for (const e of entries) {
    add('global', e.value);
    add(`country:${e.country}`, e.value);
    add(`age:${e.age_band}`, e.value);
  }
  for (const list of Object.values(sorted)) list.sort((a, b) => a - b);
  const dist = { at: Date.now(), entries, sorted };
  // Small distributions are cheap to read and must be exact (a player who
  // just finished should count); only cache once there are many players.
  if (entries.length >= DIST_CACHE_MIN) distributions.set(key, dist);
  for (const k of distributions.keys()) {
    if (k.startsWith('daily:') && k !== key) distributions.delete(k);
  }
  return dist;
}

// Number of values strictly below v in an ascending list.
function countBelow(list: number[], v: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

async function ownValue(metric: Metric, pid: string): Promise<number | null> {
  const m = metricSql(metric);
  const row = await one<{ value: number }>(
    `select x.value from (${m.sql}) x where x.pid = $${m.params.length + 1}`,
    [...m.params, pid],
  );
  return row ? Number(row.value) : null;
}

export function percentileOf(list: number[], mine: number, selfInList: boolean) {
  const below = countBelow(list, mine);
  const others = list.length - (selfInList ? 1 : 0);
  return {
    players: others + 1,
    percentile: others > 0 ? Math.round((below / others) * 100) : null,
  };
}

export async function standing(metric: Metric, p: Participant): Promise<Standing> {
  const empty = { percentile: null, players: 0 };
  const result: Standing = {
    value: null,
    scopes: { global: { ...empty }, country: { ...empty }, generation: { ...empty } },
  };
  const [mine, dist] = await Promise.all([ownValue(metric, p.id), distribution(metric)]);
  if (mine === null) return result;
  result.value = Math.round(mine);
  // The cached list may already contain this player (with an older or the
  // same value); take it out so they are compared only with others.
  const cachedSelf = dist.entries.find((e) => e.pid === p.id);
  const scopes: [Scope, string][] = [
    ['global', 'global'], ['country', `country:${p.country}`], ['generation', `age:${p.age_band}`],
  ];
  for (const [scope, key] of scopes) {
    let list = dist.sorted[key] ?? [];
    if (cachedSelf && (key === 'global' || key === `country:${cachedSelf.country}` || key === `age:${cachedSelf.age_band}`)) {
      const i = list.indexOf(cachedSelf.value);
      if (i >= 0) list = [...list.slice(0, i), ...list.slice(i + 1)];
    }
    result.scopes[scope] = percentileOf(list, mine, false);
  }
  return result;
}

export async function techniquesInsight(country?: string): Promise<{ technique: Technique; fooled: number; players: number }[]> {
  const params: unknown[] = [];
  let filter = '';
  if (country) {
    params.push(country);
    filter = ' and p.country = $1';
  }
  return sql(
    `select i.technique, round(avg(case when a.correct then 0 else 100.0 end))::int as fooled,
       count(distinct a.participant_id)::int as players
     from answers a join items i on i.id = a.item_id
       join participants p on p.id = a.participant_id
     where i.kind = 'fake' and i.technique is not null
       and a.created_at > now() - interval '30 days'${filter}
     group by i.technique order by fooled desc`,
    params,
  );
}

export interface GlobalStats {
  players: number;
  answers: number;
  accuracy: number;
  countries: number;
  topTechnique: { technique: Technique; fooled: number } | null;
}

export async function globalStats(): Promise<GlobalStats> {
  const base = await one<{
    players: number; answers: number; accuracy: number | null; countries: number;
  }>(
    `select count(distinct a.participant_id)::int as players,
       count(*)::int as answers,
       round(avg(case when a.correct then 100.0 else 0 end))::int as accuracy,
       count(distinct p.country)::int as countries
     from answers a join participants p on p.id = a.participant_id`,
  );
  const top = await one<{ technique: Technique; fooled: number }>(
    `select i.technique, round(avg(case when a.correct then 0 else 100.0 end))::int as fooled
     from answers a join items i on i.id = a.item_id
     where i.kind = 'fake' and i.technique is not null
     group by i.technique having count(*) >= 10 order by fooled desc limit 1`,
  );
  return {
    players: base?.players ?? 0,
    answers: base?.answers ?? 0,
    accuracy: base?.accuracy ?? 0,
    countries: base?.countries ?? 0,
    topTechnique: top,
  };
}

export interface PlayerStats {
  answers: number;
  accuracy: number;
  caught: Partial<Record<Technique, number>>;
  fooled: Partial<Record<Technique, number>>;
}

export async function playerStats(id: string): Promise<PlayerStats> {
  const base = await one<{ answers: number; accuracy: number | null }>(
    `select count(*)::int as answers,
       round(avg(case when correct then 100.0 else 0 end))::int as accuracy
     from answers where participant_id = $1`,
    [id],
  );
  const rows = await sql<{ technique: Technique; caught: number; fooled: number }>(
    `select i.technique,
       sum(case when a.correct then 1 else 0 end)::int as caught,
       sum(case when a.correct then 0 else 1 end)::int as fooled
     from answers a join items i on i.id = a.item_id
     where a.participant_id = $1 and i.kind = 'fake' and i.technique is not null
     group by i.technique`,
    [id],
  );
  return {
    answers: base?.answers ?? 0,
    accuracy: base?.accuracy ?? 0,
    caught: Object.fromEntries(rows.map((r) => [r.technique, r.caught])),
    fooled: Object.fromEntries(rows.map((r) => [r.technique, r.fooled])),
  };
}
