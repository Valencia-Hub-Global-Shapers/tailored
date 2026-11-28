import { json } from '@/lib/api';
import { dailySet } from '@/lib/content';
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
  return json({ day, done });
}
