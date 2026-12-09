import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { one, sql } from '@/lib/db';
import { dailyBudget } from '@/lib/ai/client';
import { pendingRetries } from '@/lib/content/retry';
import { NO_PROFILE_VALUE } from '@/lib/domain';

/* ---------- Access ---------- */

export const ADMIN_COOKIE = 'tailored_admin';

function adminPassword(): string | null {
  return process.env.ADMIN_PASSWORD || null;
}

function sessionToken(password: string): string {
  return createHmac('sha256', password).update('tailored-admin-session-v1').digest('hex');
}

export function adminEnabled(): boolean {
  return Boolean(adminPassword());
}

export function checkPassword(input: unknown): string | null {
  const password = adminPassword();
  if (!password || typeof input !== 'string') return null;
  const a = createHash('sha256').update(input).digest();
  const b = createHash('sha256').update(password).digest();
  return timingSafeEqual(a, b) ? sessionToken(password) : null;
}

export function isAdmin(req: Request): boolean {
  const password = adminPassword();
  if (!password) return false;
  const cookie = req.headers.get('cookie') ?? '';
  const value = cookie.split(';').map((c) => c.trim())
    .find((c) => c.startsWith(`${ADMIN_COOKIE}=`))?.slice(ADMIN_COOKIE.length + 1);
  if (!value) return false;
  const expected = sessionToken(password);
  return value.length === expected.length
    && timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

/* ---------- Filters ---------- */

export interface Filters {
  days: number | null;
  country: string | null;
}

// Builds a WHERE fragment over answers (alias a) joined to participants (p).
function where(f: Filters, params: unknown[], time = 'a.created_at'): string {
  const parts: string[] = [];
  if (f.days) parts.push(`${time} > now() - make_interval(days => $${params.push(f.days)})`);
  if (f.country) parts.push(`p.country = $${params.push(f.country)}`);
  return parts.length ? ` and ${parts.join(' and ')}` : '';
}

// One row per value of a profile list column (sources or interests). A player
// who picked several counts in each row; one who picked none counts as '(none)'.
async function byProfileList(f: Filters, column: 'sources' | 'interests') {
  const params: unknown[] = [];
  const w = where(f, params);
  return sql<{ value: string; players: number; answers: number; accuracy: number; fooled: number }>(
    `select v.value, count(distinct a.participant_id)::int as players, count(*)::int as answers,
       avg(case when a.correct then 100.0 else 0 end) as accuracy,
       avg(case when i.kind = 'fake' then (case when a.correct then 0 else 100.0 end) end) as fooled
     from answers a
       join participants p on p.id = a.participant_id
       join items i on i.id = a.item_id
       cross join lateral unnest(
         case when cardinality(p.${column}) = 0 then array['${NO_PROFILE_VALUE}'] else p.${column} end
       ) as v(value)
     where true${w}
     group by v.value order by players desc, answers desc`,
    params,
  );
}

const pct = (v: unknown) => (v === null || v === undefined ? null : Math.round(Number(v) * 10) / 10);

/* ---------- Metrics ---------- */

export async function metrics(f: Filters) {
  const p1: unknown[] = [];
  const w1 = where(f, p1);
  const overview = await one<Record<string, number | null>>(
    `select count(distinct a.participant_id)::int as players,
       count(*)::int as answers,
       count(distinct a.run_id)::int as rounds,
       count(distinct p.country)::int as countries,
       avg(case when a.correct then 100.0 else 0 end) as accuracy,
       avg(case when not a.correct and a.confidence = 3 then 100.0 else 0 end) as overconfident,
       avg(case when i.kind = 'fake' then (case when a.correct then 100.0 else 0 end) end) as fake_detection,
       avg(case when i.kind = 'real' then (case when a.correct then 100.0 else 0 end) end) as real_trust,
       percentile_cont(0.5) within group (order by a.ms) as median_ms
     from answers a join participants p on p.id = a.participant_id
       join items i on i.id = a.item_id
     where true${w1}`,
    p1,
  );

  const p2: unknown[] = [];
  const w2 = where(f, p2);
  const engagement = await one<Record<string, number | null>>(
    `with per as (
       select a.participant_id, count(distinct date(a.created_at))::int as days,
         count(distinct a.run_id)::int as rounds
       from answers a join participants p on p.id = a.participant_id
       where true${w2} group by a.participant_id
     )
     select count(*)::int as players,
       avg(rounds) as rounds_per_player,
       avg(days) as days_per_player,
       avg(case when days >= 2 then 100.0 else 0 end) as returning,
       avg(case when days >= 7 then 100.0 else 0 end) as weekly_habit
     from per`,
    p2,
  );

  const p3: unknown[] = [];
  const w3 = where(f, p3);
  const daily = await sql<{ day: string; players: number; new_players: number; answers: number; rounds: number }>(
    `with first as (
       select participant_id, min(date(created_at)) as d from answers group by participant_id
     )
     select to_char(date(a.created_at), 'YYYY-MM-DD') as day,
       count(distinct a.participant_id)::int as players,
       count(distinct a.participant_id) filter (where f.d = date(a.created_at))::int as new_players,
       count(*)::int as answers,
       count(distinct a.run_id)::int as rounds
     from answers a join participants p on p.id = a.participant_id
       join first f on f.participant_id = a.participant_id
     where true${w3}
     group by date(a.created_at) order by date(a.created_at)`,
    p3,
  );

  // Learning curve: accuracy on each player's 1st, 2nd, ... finished round.
  const p4: unknown[] = [];
  const w4 = where(f, p4);
  const learning = await sql<{ round: number; players: number; accuracy: number; overconfident: number }>(
    `with ordered as (
       select r.id, r.participant_id,
         row_number() over (partition by r.participant_id order by r.started_at) as n
       from runs r where r.finished_at is not null
     )
     select least(o.n, 10)::int as round,
       count(distinct a.participant_id)::int as players,
       avg(case when a.correct then 100.0 else 0 end) as accuracy,
       avg(case when not a.correct and a.confidence = 3 then 100.0 else 0 end) as overconfident
     from answers a join ordered o on o.id = a.run_id
       join participants p on p.id = a.participant_id
     where true${w4}
     group by least(o.n, 10) order by round`,
    p4,
  );

  const p5: unknown[] = [];
  const w5 = where(f, p5);
  const techniques = await sql<{ technique: string; age_band: string; answers: number; fooled: number }>(
    `select i.technique, p.age_band, count(*)::int as answers,
       avg(case when a.correct then 0 else 100.0 end) as fooled
     from answers a join items i on i.id = a.item_id join participants p on p.id = a.participant_id
     where i.kind = 'fake' and i.technique is not null${w5}
     group by i.technique, p.age_band`,
    p5,
  );

  const p6: unknown[] = [];
  const w6 = where(f, p6);
  const countries = await sql<{ country: string; players: number; answers: number; accuracy: number; fooled: number }>(
    `select p.country, count(distinct a.participant_id)::int as players, count(*)::int as answers,
       avg(case when a.correct then 100.0 else 0 end) as accuracy,
       avg(case when i.kind = 'fake' then (case when a.correct then 0 else 100.0 end) end) as fooled
     from answers a join participants p on p.id = a.participant_id join items i on i.id = a.item_id
     where true${w6}
     group by p.country order by players desc, answers desc limit 100`,
    p6,
  );

  const p7: unknown[] = [];
  const w7 = where(f, p7);
  const ages = await sql<{ age_band: string; players: number; accuracy: number; overconfident: number }>(
    `select p.age_band, count(distinct a.participant_id)::int as players,
       avg(case when a.correct then 100.0 else 0 end) as accuracy,
       avg(case when not a.correct and a.confidence = 3 then 100.0 else 0 end) as overconfident
     from answers a join participants p on p.id = a.participant_id
     where true${w7}
     group by p.age_band`,
    p7,
  );

  const [sources, interests] = await Promise.all([
    byProfileList(f, 'sources'), byProfileList(f, 'interests'),
  ]);

  const p8: unknown[] = [];
  const w8 = where(f, p8, 'r.started_at');
  const modes = await sql<{ mode: string; rounds: number; players: number; avg_correct: number }>(
    `select r.mode, count(*)::int as rounds, count(distinct r.participant_id)::int as players,
       avg(r.correct) as avg_correct
     from runs r join participants p on p.id = r.participant_id
     where r.finished_at is not null${w8}
     group by r.mode`,
    p8,
  );

  const p9: unknown[] = [];
  const w9 = where(f, p9, 'i.created_at').replace(/p\.country/g, 'i.country');
  const content = await sql<{ day: string; fakes: number; reals: number }>(
    `select to_char(date(i.created_at), 'YYYY-MM-DD') as day,
       count(*) filter (where i.kind = 'fake')::int as fakes,
       count(*) filter (where i.kind = 'real')::int as reals
     from items i where i.model <> 'demo'${w9}
     group by date(i.created_at) order by date(i.created_at)`,
    p9,
  );
  const usage = await sql<{ day: string; calls: number }>(
    `select to_char(day, 'YYYY-MM-DD') as day, calls from ai_usage
     ${f.days ? 'where day > current_date - $1::int' : ''} order by day`,
    f.days ? [f.days] : [],
  );
  // Why recent rounds may have had no fakes (see logProblem in lib/content).
  const problems = await sql<{ at: string; segment: string; stage: string; detail: string }>(
    `select to_char(at at time zone 'utc', 'YYYY-MM-DD HH24:MI') as at, segment, stage, detail
     from gen_problems where at > now() - interval '2 days' order by id desc limit 30`,
  );
  const countryList = await sql<{ country: string }>(
    `select distinct country from participants order by country`,
  );

  const curve = learning.map((r) => ({
    round: r.round, players: r.players, accuracy: pct(r.accuracy), overconfident: pct(r.overconfident),
  }));
  const first = curve.find((r) => r.round === 1);
  const later = curve.filter((r) => r.round >= 5);
  const laterAcc = later.length
    ? later.reduce((s, r) => s + (r.accuracy ?? 0) * r.players, 0) / later.reduce((s, r) => s + r.players, 0)
    : null;

  return {
    generatedAt: new Date().toISOString(),
    filters: f,
    overview: {
      players: overview?.players ?? 0,
      answers: overview?.answers ?? 0,
      rounds: overview?.rounds ?? 0,
      countries: overview?.countries ?? 0,
      accuracy: pct(overview?.accuracy),
      fakeDetection: pct(overview?.fake_detection),
      realTrust: pct(overview?.real_trust),
      overconfident: pct(overview?.overconfident),
      medianSeconds: overview?.median_ms ? Math.round(Number(overview.median_ms) / 100) / 10 : null,
    },
    engagement: {
      roundsPerPlayer: pct(engagement?.rounds_per_player),
      daysPerPlayer: pct(engagement?.days_per_player),
      returning: pct(engagement?.returning),
      weeklyHabit: pct(engagement?.weekly_habit),
    },
    learning: {
      curve,
      firstRound: first?.accuracy ?? null,
      fifthPlus: laterAcc === null ? null : pct(laterAcc),
    },
    daily,
    techniques: techniques.map((r) => ({ ...r, fooled: pct(r.fooled) })),
    countries: countries.map((r) => ({ ...r, accuracy: pct(r.accuracy), fooled: pct(r.fooled) })),
    ages: ages.map((r) => ({ ...r, accuracy: pct(r.accuracy), overconfident: pct(r.overconfident) })),
    sources: sources.map((r) => ({ ...r, accuracy: pct(r.accuracy), fooled: pct(r.fooled) })),
    interests: interests.map((r) => ({ ...r, accuracy: pct(r.accuracy), fooled: pct(r.fooled) })),
    modes: modes.map((r) => ({ ...r, avg_correct: pct(r.avg_correct) })),
    content,
    ai: { budget: dailyBudget(), usage, problems, retries: await pendingRetries() },
    countryList: countryList.map((r) => r.country),
  };
}

export type Metrics = Awaited<ReturnType<typeof metrics>>;

/* ---------- Exports ---------- */

function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const s = Array.isArray(v) ? v.join('|') : v instanceof Date ? v.toISOString() : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
}

// Pseudonymous player key: stable within an export, not the stored id.
function playerKey(id: string): string {
  return createHash('sha256').update(`tailored-export:${id}`).digest('hex').slice(0, 12);
}

export async function exportAnswers(f: Filters): Promise<string> {
  const params: unknown[] = [];
  const w = where(f, params);
  const rows = await sql<Record<string, unknown> & { participant_id: string }>(
    `select a.created_at as answered_at, a.participant_id, r.mode, a.guess, a.confidence,
       a.correct, a.points, a.ms, i.kind as item_kind, i.technique, i.topic,
       p.country, p.region, p.age_band, p.locale, p.interests, p.sources
     from answers a join participants p on p.id = a.participant_id
       join items i on i.id = a.item_id join runs r on r.id = a.run_id
     where true${w} order by a.created_at`,
    params,
  );
  return csv(rows.map(({ participant_id, ...rest }) => ({ player: playerKey(participant_id), ...rest })));
}

export async function exportSummary(f: Filters): Promise<string> {
  const params: unknown[] = [];
  const w = where(f, params);
  const rows = await sql<Record<string, unknown>>(
    `select p.country, p.age_band, count(distinct a.participant_id)::int as players,
       count(*)::int as answers,
       round(avg(case when a.correct then 100.0 else 0 end), 1) as accuracy_pct,
       round(avg(case when i.kind = 'fake' then (case when a.correct then 100.0 else 0 end) end), 1) as fake_detection_pct,
       round(avg(case when not a.correct and a.confidence = 3 then 100.0 else 0 end), 1) as overconfident_pct
     from answers a join participants p on p.id = a.participant_id join items i on i.id = a.item_id
     where true${w}
     group by p.country, p.age_band order by p.country, p.age_band`,
    params,
  );
  return csv(rows);
}

// Long format: one row per channel or interest, with the same measures as the panel.
export async function exportProfiles(f: Filters): Promise<string> {
  const [sources, interests] = await Promise.all([
    byProfileList(f, 'sources'), byProfileList(f, 'interests'),
  ]);
  const rows = [
    ...sources.map((r) => ({ dimension: 'source', ...r })),
    ...interests.map((r) => ({ dimension: 'interest', ...r })),
  ].map((r) => ({
    dimension: r.dimension, value: r.value, players: r.players, answers: r.answers,
    accuracy_pct: pct(r.accuracy), fooled_by_fakes_pct: pct(r.fooled),
  }));
  return csv(rows);
}
