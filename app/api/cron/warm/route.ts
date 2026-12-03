import { json } from '@/lib/api';
import { dailySet, retryDue } from '@/lib/content';
import { sql } from '@/lib/db';
import { isLocale, todayUtc } from '@/lib/domain';
import { cleanupRateLimits } from '@/lib/ratelimit';

export const maxDuration = 300;

// Builds today's Daily Edition for every country/language played in the last
// week, so the first player of the day does not wait for generation.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return json({ error: 'unauthorized' }, 401);
  }
  const started = Date.now();
  const segments = await sql<{ locale: string; country: string }>(
    `select distinct r.locale, r.country from runs r
     where r.started_at > now() - interval '7 days' limit 40`,
  );
  await cleanupRateLimits();
  const day = todayUtc();
  const done: string[] = [];
  for (const s of segments) {
    if (!isLocale(s.locale)) continue;
    try {
      await dailySet({ locale: s.locale, country: s.country }, day);
      done.push(`${s.locale}-${s.country}`);
    } catch (error) {
      console.error('[cron/warm]', s, error);
    }
  }
  // Work through due retries while there is time left (a retry can take
  // up to about 50 seconds).
  let retried = 0;
  while (Date.now() - started < 220_000 && retried < 10) {
    if (!(await retryDue().catch(() => false))) break;
    retried += 1;
  }
  return json({ day, done, retried });
}
