import 'server-only';
import { one, sql } from '@/lib/db';
import type { AgeBand } from '@/lib/domain';
import { logProblem, type PoolTopic, type Segment } from './shared';

/*
 * Retry list for failed fake generation.
 *
 * When Gemini fails for a country (overloaded, timeout, quota), the request
 * is remembered here and retried with a growing pause: 1, 2, 4, 8, 16 and
 * then every 30 minutes, for up to a day. A serverless app has no process
 * that keeps running, so retries ride on traffic: every answer from any
 * player runs at most one due retry after its response is sent (see
 * retryDue in ./fakes), and the daily cron works through the list too.
 */

export interface RetryOptions {
  seg: Segment;
  topics: PoolTopic[];
  need: number;
  focusAge?: AgeBand | null;
  perTopic?: number;
  freshHours?: number;
  purpose?: 'daily' | 'bulk';
}

export interface RetryJob {
  key: string;
  opts: RetryOptions;
  attempts: number;
}

const MAX_PAUSE_MINUTES = 30;
const GIVE_UP_HOURS = 24;
// How long a claimed retry is hidden from other instances while it runs.
const CLAIM_SECONDS = 120;

// One entry per country, language and set of topics.
export function retryKey(seg: Segment, topics: PoolTopic[]): string {
  return `${seg.locale}:${seg.country}:${[...topics].sort().join(',')}`;
}

export async function scheduleRetry(opts: RetryOptions, error: string): Promise<void> {
  const key = retryKey(opts.seg, opts.topics);
  const row = await one<{ attempts: number; expired: boolean }>(
    `insert into gen_retries (key, opts, attempts, next_at, first_failed_at, last_error)
     values ($1, $2, 1, now() + interval '1 minute', now(), $3)
     on conflict (key) do update set
       opts = excluded.opts,
       attempts = gen_retries.attempts + 1,
       next_at = now() + make_interval(mins => least($4, power(2, gen_retries.attempts)::int)),
       last_error = excluded.last_error
     returning attempts, first_failed_at < now() - make_interval(hours => $5) as expired`,
    [key, JSON.stringify(opts), error.slice(0, 1000), MAX_PAUSE_MINUTES, GIVE_UP_HOURS],
  );
  if (row?.expired) {
    await finishRetry(key);
    await logProblem(opts.seg, 'gave up retrying', `${row.attempts} attempts in ${GIVE_UP_HOURS} hours`);
  }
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
  if (!row) return null;
  const opts = typeof row.opts === 'string' ? JSON.parse(row.opts) as RetryOptions : row.opts;
  return { key: row.key, opts, attempts: row.attempts };
}
