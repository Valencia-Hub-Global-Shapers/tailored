import 'server-only';
import { one, sql } from '@/lib/db';
import type { AgeBand } from '@/lib/domain';
import { logProblem, type PoolTopic, type Segment } from './shared';

/*
 * Retry list for failed fake generation.
 *
 * When Gemini fails for a country (overloaded, timeout, quota), the country
 * goes on this list and is retried with a growing pause: 1, 2, 4, 8, 16 and
 * then every 30 minutes, for up to a day.
 *
 * - One entry per country, language and purpose (daily or bulk). Topics
 *   that fail for different players are merged into it (at most
 *   MAX_TOPICS), so an outage costs one request per country per attempt,
 *   not one per player.
 * - While an entry waits for its next attempt, players in that country do
 *   not call Gemini at all: their round is served from the fallbacks at
 *   once, and their topics join the entry (see ensureFakes).
 * - Retries run after responses are sent (every answer runs at most one),
 *   from a GitHub Actions schedule (/api/cron/retry) and from the daily
 *   cron. They stop once RETRY_BUDGET_SHARE of the daily Gemini budget is
 *   spent, so the rest is kept for players (see retryDue in ./fakes).
 */

export type Purpose = 'daily' | 'bulk';

export interface RetryOptions {
  seg: Segment;
  topics: PoolTopic[];
  need: number;
  focusAge?: AgeBand | null;
  perTopic?: number;
  freshHours?: number;
  purpose?: Purpose;
}

export interface RetryJob {
  key: string;
  opts: RetryOptions;
  attempts: number;
}

export type RetryState = 'none' | 'due' | 'waiting';

const MAX_TOPICS = 5;
const MAX_PAUSE_MINUTES = 30;
const GIVE_UP_HOURS = 24;
// How long a claimed retry is hidden from other instances while it runs.
const CLAIM_SECONDS = 120;
export const RETRY_BUDGET_SHARE = 0.8;

export function retryKey(seg: Segment, purpose: Purpose = 'bulk'): string {
  return `${seg.locale}:${seg.country}:${purpose}`;
}

function parse(opts: RetryOptions | string): RetryOptions {
  return typeof opts === 'string' ? JSON.parse(opts) as RetryOptions : opts;
}

async function entry(key: string): Promise<{ opts: RetryOptions; due: boolean } | null> {
  const row = await one<{ opts: RetryOptions | string; due: boolean }>(
    `select opts, next_at <= now() as due from gen_retries where key = $1`, [key],
  );
  return row ? { opts: parse(row.opts), due: row.due } : null;
}

// Newest topics first, so the ones players asked for last are kept.
function merge(newer: PoolTopic[], older: PoolTopic[]): PoolTopic[] {
  return [...new Set([...newer, ...older])].slice(0, MAX_TOPICS);
}

export async function retryState(seg: Segment, purpose: Purpose = 'bulk'): Promise<RetryState> {
  const e = await entry(retryKey(seg, purpose));
  if (!e) return 'none';
  return e.due ? 'due' : 'waiting';
}

// Records a failed attempt: adds the topics and pushes the next try back.
export async function scheduleRetry(opts: RetryOptions, error: string): Promise<void> {
  const key = retryKey(opts.seg, opts.purpose);
  const old = await entry(key);
  const merged = { ...opts, topics: merge(opts.topics, old?.opts.topics ?? []) };
  const row = await one<{ attempts: number; expired: boolean }>(
    `insert into gen_retries (key, opts, attempts, next_at, first_failed_at, last_error)
     values ($1, $2, 1, now() + interval '1 minute', now(), $3)
     on conflict (key) do update set
       opts = excluded.opts,
       attempts = gen_retries.attempts + 1,
       next_at = now() + make_interval(mins => least($4, power(2, gen_retries.attempts)::int)),
       last_error = excluded.last_error
     returning attempts, first_failed_at < now() - make_interval(hours => $5) as expired`,
    [key, JSON.stringify(merged), error.slice(0, 1000), MAX_PAUSE_MINUTES, GIVE_UP_HOURS],
  );
  if (row?.expired) {
    await finishRetry(key);
    await logProblem(opts.seg, 'gave up retrying', `${row.attempts} attempts in ${GIVE_UP_HOURS} hours`);
  }
}

// A player's topics join a waiting entry without counting as an attempt.
export async function joinRetry(opts: RetryOptions): Promise<void> {
  const key = retryKey(opts.seg, opts.purpose);
  const old = await entry(key);
  if (!old) return;
  const topics = merge(old.opts.topics, opts.topics);
  if (topics.length === old.opts.topics.length) return;
  await sql(`update gen_retries set opts = $2 where key = $1`,
    [key, JSON.stringify({ ...old.opts, topics })]);
}

// Gemini answered for these topics: drop them, and try the rest right away.
export async function retrySucceeded(seg: Segment, purpose: Purpose, topics: PoolTopic[]): Promise<void> {
  const key = retryKey(seg, purpose);
  const old = await entry(key);
  if (!old) return;
  const left = old.opts.topics.filter((t) => !topics.includes(t));
  if (!left.length) {
    await finishRetry(key);
    return;
  }
  await sql(`update gen_retries set opts = $2, next_at = now() where key = $1`,
    [key, JSON.stringify({ ...old.opts, topics: left })]);
}

export async function finishRetry(key: string): Promise<void> {
  await sql(`delete from gen_retries where key = $1`, [key]);
}

// Takes the most overdue retry, hiding it from other instances while it runs.
export async function claimRetry(): Promise<RetryJob | null> {
  const row = await one<{ key: string; opts: RetryOptions | string; attempts: number }>(
    `update gen_retries set next_at = now() + make_interval(secs => $1)
     where key = (
       select key from gen_retries where next_at <= now()
       order by next_at limit 1 for update skip locked)
     returning key, opts, attempts`,
    [CLAIM_SECONDS],
  );
  return row ? { key: row.key, opts: parse(row.opts), attempts: row.attempts } : null;
}

export async function pendingRetries(): Promise<
  { key: string; topics: string; attempts: number; next_at: string; last_error: string | null }[]
> {
  const rows = await sql<{ key: string; opts: RetryOptions | string; attempts: number; next_at: string; last_error: string | null }>(
    `select key, opts, attempts, to_char(next_at at time zone 'utc', 'YYYY-MM-DD HH24:MI') as next_at, last_error
     from gen_retries order by next_at limit 30`,
  );
  return rows.map((r) => ({
    key: r.key, topics: parse(r.opts).topics.join(', '), attempts: r.attempts,
    next_at: r.next_at, last_error: r.last_error,
  }));
}
