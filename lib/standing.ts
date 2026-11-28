import 'server-only';
import { one, sql } from '@/lib/db';
import { todayUtc, type Technique } from '@/lib/domain';
import type { Participant } from '@/lib/players';

// Instead of naming people on a leaderboard, every player sees where they
// stand: the share of other players they beat, worldwide, in their country
// and in their generation. No names or aliases are ever needed.

export type Metric = 'daily' | 'streak' | 'accuracy';
export type Scope = 'global' | 'country' | 'generation';

export const MIN_ACCURACY_ANSWERS = 10;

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

export async function standing(metric: Metric, p: Participant): Promise<Standing> {
  const m = metricSql(metric);
  const n = m.params.length;
  const rows = await sql<{ scope: Scope; below: number; total: number; mine: number | null }>(
    `with v as (
       select x.pid, x.value, p.country, p.age_band
       from (${m.sql}) x join participants p on p.id = x.pid
     ), me as (select value, country, age_band from v where pid = $${n + 1})
     select s.scope,
       count(v.pid) filter (where v.value < me.value)::int as below,
       count(v.pid)::int as total,
       max(me.value) as mine
     from (values ('global'), ('country'), ('generation')) as s(scope)
     cross join me
     left join v on (s.scope = 'global')
       or (s.scope = 'country' and v.country = me.country)
       or (s.scope = 'generation' and v.age_band = me.age_band)
     group by s.scope`,
    [...m.params, p.id],
  );
  const empty = { percentile: null, players: 0 };
  const result: Standing = {
    value: null,
    scopes: { global: { ...empty }, country: { ...empty }, generation: { ...empty } },
  };
  for (const r of rows) {
    result.value = r.mine === null ? null : Math.round(Number(r.mine));
    const others = r.total - 1;
    result.scopes[r.scope] = {
      players: r.total,
      percentile: others > 0 ? Math.round((r.below / others) * 100) : null,
    };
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
