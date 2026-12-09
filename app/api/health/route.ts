import { json, limited, perIp } from '@/lib/api';
import { adminEnabled, checkPassword } from '@/lib/admin';
import { dailyBudget, models, serverKey } from '@/lib/ai/client';
import { contentMode } from '@/lib/content';
import { databaseVariable, one, sql } from '@/lib/db';
import { todayUtc } from '@/lib/domain';
import { LIMITS } from '@/lib/ratelimit';

// Deployment check. Public: only "ok" and whether the database answers.
// With the dashboard password in the x-admin-password header it also says
// which settings are present (never their values), for `npm run check:deploy`.
export async function GET(req: Request) {
  const withPassword = req.headers.has('x-admin-password');
  const blocked = await limited([
    perIp(req, withPassword ? 'admin' : 'health', withPassword ? LIMITS.adminLoginPerIp : LIMITS.readPerIp),
  ]);
  if (blocked) return blocked;

  let db = false;
  let migrations = 0;
  try {
    const row = await one<{ n: number }>('select count(*)::int as n from schema_migrations');
    db = true;
    migrations = row?.n ?? 0;
  } catch (error) {
    console.error('[health] database unreachable', error);
  }
  const base = { status: db ? 'ok' : 'degraded', db, mode: contentMode() };
  if (!checkPassword(req.headers.get('x-admin-password'))) return json(base, db ? 200 : 503);

  let aiCallsToday = 0;
  type Problem = { at: string; segment: string; stage: string; detail: string };
  let problems: Problem[] = [];
  if (db) {
    const row = await one<{ calls: number }>('select calls from ai_usage where day = $1', [todayUtc()]);
    aiCallsToday = row?.calls ?? 0;
    problems = await sql<Problem>(
      `select at, segment, stage, detail from gen_problems
       where at > now() - interval '2 days' order by id desc limit 15`,
    ).catch(() => []);
  }
  return json({
    ...base,
    migrations,
    databaseVariable: databaseVariable() ?? 'embedded (no external database)',
    config: {
      AI_API_KEY: Boolean(serverKey()),
      ADMIN_PASSWORD: adminEnabled(),
      RATE_LIMIT_SALT: Boolean(process.env.RATE_LIMIT_SALT),
      CRON_SECRET: Boolean(process.env.CRON_SECRET),
      NEXT_PUBLIC_SITE_URL: Boolean(process.env.NEXT_PUBLIC_SITE_URL),
      NEXT_PUBLIC_CONTACT_EMAIL: Boolean(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
      AI_DAILY_BUDGET: Boolean(process.env.AI_DAILY_BUDGET),
    },
    ai: { models: models(), callsToday: aiCallsToday, dailyBudget: dailyBudget() },
    // Why recent rounds may have had no fakes (last two days, newest first).
    problems,
  }, db ? 200 : 503);
}
