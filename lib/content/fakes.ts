import 'server-only';
import { randomUUID } from 'node:crypto';
import {
  acquire, DAILY_TOPIC_CAP, FRESH_HOURS, isDemo, logProblem, NOBODY, PER_TOPIC, type PoolTopic, type Segment,
} from './shared';
import { realExamples } from './real';
import {
  claimRetry, finishRetry, joinRetry, RETRY_BUDGET_SHARE, retryState, retrySucceeded, scheduleRetry,
  type RetryOptions,
} from './retry';
import { sql } from '@/lib/db';
import type { Topic } from '@/lib/domain';
import { countryName, regionName } from '@/lib/geo';
import { callsToday, dailyBudget, generateBatch } from '@/lib/ai/gemini';
import type { TopicRequest } from '@/lib/ai/prompt';
import { topicLabel } from '@/lib/i18n';
import { localeConfig } from '@/lib/locales';

/* ---------- Fakes (Gemini, budgeted) ---------- */

export async function unseenFakes(
  seg: Segment, topics: PoolTopic[] | null, participantId: string, hours = FRESH_HOURS,
): Promise<Map<string, number>> {
  const params: unknown[] = [seg.locale, seg.country, participantId, hours];
  let filter = '';
  if (topics) filter = ` and i.topic = any($${params.push(topics)})`;
  const rows = await sql<{ topic: string; n: number }>(
    `select i.topic, count(*)::int as n from items i
     where i.kind = 'fake' and i.locale = $1 and i.country = $2
       and i.created_at > now() - make_interval(hours => $4)${filter}
       and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)
     group by i.topic`,
    params,
  );
  return new Map(rows.map((r) => [r.topic, r.n]));
}

async function generatedToday(seg: Segment, topics: PoolTopic[]): Promise<Map<string, number>> {
  const rows = await sql<{ topic: string; n: number }>(
    `select topic, count(*)::int as n from items
     where kind = 'fake' and locale = $1 and country = $2 and topic = any($3)
       and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
     group by topic`,
    [seg.locale, seg.country, topics],
  );
  return new Map(rows.map((r) => [r.topic, r.n]));
}

function labelFor(seg: Segment, topic: PoolTopic): string {
  if (topic === 'top') return localeConfig(seg.locale).topStories;
  if (topic.startsWith('local:')) {
    const place = topic === 'local:country'
      ? countryName(seg.country, seg.locale)
      : regionName(seg.country, topic.slice(6)) ?? countryName(seg.country, seg.locale);
    return `${topicLabel(seg.locale, 'local')}: ${place}`;
  }
  return topicLabel(seg.locale, topic as Topic);
}

export type FakesOutcome = 'generated' | 'enough' | 'busy' | 'no_news' | 'pending' | 'failed';

// What the retry list stores: only the topics that are short, and a need
// capped at a normal batch (a Sudden Death refill asks for "as many as
// possible", a retry only needs to restock the pool).
function toRetry(opts: RetryOptions, topics: PoolTopic[]): RetryOptions {
  return {
    seg: { locale: opts.seg.locale, country: opts.seg.country, region: opts.seg.region ?? null },
    topics,
    need: Math.min(opts.need, PER_TOPIC),
    focusAge: opts.focusAge ?? null,
    perTopic: opts.perTopic,
    freshHours: opts.freshHours,
    purpose: opts.purpose ?? 'bulk',
  };
}

/**
 * Makes sure the player has at least `need` unseen fakes per topic. Topics
 * that are short are generated together in ONE request, and only if that
 * topic has not hit its daily cap for the country.
 *
 * A failed request puts the country on the retry list (./retry). While it
 * waits there, players do not call Gemini: they get the fallbacks at once
 * ('pending') and their topics join the next retry.
 */
export async function ensureFakes(opts: RetryOptions & {
  participantId?: string;
  // Set when this call is itself a retry, so the attempt number is logged.
  attempt?: number;
}): Promise<FakesOutcome> {
  if (isDemo() || !opts.topics.length) return 'enough';
  const seg = opts.seg;
  const purpose = opts.purpose ?? 'bulk';
  const pid = opts.participantId ?? NOBODY;
  const [unseen, today] = await Promise.all([
    unseenFakes(seg, opts.topics, pid, opts.freshHours),
    generatedToday(seg, opts.topics),
  ]);
  const short = opts.topics.filter((t) => (unseen.get(t) ?? 0) < opts.need
    && (today.get(t) ?? 0) < DAILY_TOPIC_CAP);
  if (!short.length) return 'enough';

  if (!opts.attempt && (await retryState(seg, purpose)) === 'waiting') {
    await joinRetry(toRetry(opts, short));
    return 'pending';
  }

  const key = `fake:${seg.locale}:${seg.country}:${[...short].sort().join(',')}`;
  if (!(await acquire(key, 90))) {
    // Another request is already generating this batch: wait for it.
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const now = await unseenFakes(seg, short, pid, opts.freshHours);
      if (short.every((t) => (now.get(t) ?? 0) >= opts.need)) return 'enough';
    }
    return 'busy';
  }

  try {
    const requests: TopicRequest[] = [];
    const thin: string[] = [];
    for (const topic of short) {
      const examples = await realExamples(seg, topic);
      if (examples.length < 3) thin.push(`${topic} (${examples.length})`);
      if (examples.length >= 3) {
        requests.push({
          key: topic, label: labelFor(seg, topic), examples,
          count: opts.perTopic ?? PER_TOPIC,
        });
      }
    }
    if (thin.length) {
      await logProblem(seg, 'too few current real headlines to write fakes', thin.join(', '));
    }
    if (!requests.length) return 'no_news';
    const drafts = await generateBatch({
      locale: seg.locale,
      country: seg.country,
      countryName: countryName(seg.country, 'en'),
      regionName: seg.region ? regionName(seg.country, seg.region) : undefined,
      topics: requests,
      focusAge: opts.focusAge ?? null,
    }, purpose);
    for (const f of drafts) {
      await sql(
        `insert into items (id, kind, locale, country, topic, age_band, headline, published_at,
          technique, explanation, appeal, tells, model)
         values ($1, 'fake', $2, $3, $4, $5, $6, now() - make_interval(hours => $7),
          $8, $9, $10, $11, $12)`,
        [randomUUID(), seg.locale, seg.country, f.topic, f.audience, f.headline,
          1 + Math.floor(Math.random() * 40), f.technique, f.explanation, f.appeal, f.tells, f.model],
      );
    }
    await retrySucceeded(seg, purpose, short);
    return 'generated';
  } catch (error) {
    // Budget spent or API down: callers fall back to older or borrowed
    // fakes, and the country is retried later.
    const message = error instanceof Error ? error.message : String(error);
    const stage = opts.attempt ? `generation skipped (retry ${opts.attempt})` : 'generation skipped';
    await logProblem(seg, stage, message);
    await scheduleRetry(toRetry(opts, short), message);
    return 'failed';
  } finally {
    await sql(`delete from gen_locks where key = $1`, [key]);
  }
}

/**
 * Runs the most overdue retry, if any. Called after responses are sent and
 * on a schedule, so no player waits for it. Returns false when nothing was
 * run: nothing due, or retries have spent their share of today's budget.
 */
export async function retryDue(): Promise<boolean> {
  if (isDemo()) return false;
  if (await callsToday() >= dailyBudget() * RETRY_BUDGET_SHARE) return false;
  const job = await claimRetry();
  if (!job) return false;
  const outcome = await ensureFakes({ ...job.opts, attempt: job.attempts });
  if (outcome === 'generated') {
    const n = job.attempts;
    await logProblem(job.opts.seg, 'recovered on retry',
      `${job.opts.topics.join(', ')} after ${n} failed attempt${n > 1 ? 's' : ''}`);
  } else if (outcome === 'enough' || outcome === 'no_news') {
    // Someone else filled the pool meanwhile, or there is no news to work
    // from: nothing left to retry.
    await finishRetry(job.key);
  }
  return true;
}
