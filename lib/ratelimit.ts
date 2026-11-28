import 'server-only';
import { createHmac } from 'node:crypto';
import { one, sql } from '@/lib/db';

/*
 * Fixed-window rate limits stored in Postgres, so they work across
 * serverless instances at no extra cost. IP addresses are never stored:
 * they are reduced to a keyed one-way hash first.
 */

export interface Rule {
  key: string;
  limit: number;
  windowSeconds: number;
}

export const LIMITS = {
  profilePerIp: { limit: 30, windowSeconds: 3600 },
  profilePerPlayer: { limit: 20, windowSeconds: 86_400 },
  startPerIp: { limit: 120, windowSeconds: 3600 },
  startPerPlayer: { limit: 60, windowSeconds: 3600 },
  answerPerPlayer: { limit: 900, windowSeconds: 3600 },
  readPerIp: { limit: 600, windowSeconds: 3600 },
  adminLoginPerIp: { limit: 10, windowSeconds: 900 },
} as const;

function salt(): string {
  return process.env.RATE_LIMIT_SALT || process.env.ADMIN_PASSWORD || 'tailored-rate-limit';
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

export function ipKey(req: Request): string {
  return createHmac('sha256', salt()).update(clientIp(req)).digest('hex').slice(0, 20);
}

// Counts one hit against every rule; returns the seconds to wait if any
// rule is over its limit, or 0 if the request may go ahead.
export async function consume(rules: Rule[]): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  let retryAfter = 0;
  for (const rule of rules) {
    const bucket = Math.floor(now / rule.windowSeconds) * rule.windowSeconds;
    const row = await one<{ hits: number }>(
      `insert into rate_limits (key, bucket, hits) values ($1, $2, 1)
       on conflict (key, bucket) do update set hits = rate_limits.hits + 1
       returning hits`,
      [rule.key, bucket],
    );
    if ((row?.hits ?? 0) > rule.limit) {
      retryAfter = Math.max(retryAfter, bucket + rule.windowSeconds - now);
    }
  }
  return retryAfter;
}

export async function cleanupRateLimits(): Promise<void> {
  // Runs daily; any window that ended more than a day ago is removed, so no
  // IP-derived code survives longer than 48 hours.
  const cutoff = Math.floor(Date.now() / 1000) - 86_400;
  await sql(`delete from rate_limits where bucket < $1`, [cutoff]);
  await sql(`delete from gen_locks where until < now() - interval '1 day'`);
}
