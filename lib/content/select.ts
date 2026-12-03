import 'server-only';
import {
  FRESH_HOURS, interestTopics, isDemo, logProblem, maxFakeAgeHours, seedDemo, segOf,
  type PlayerContext, type PoolTopic, type Segment,
} from './shared';
import { ensureReal } from './real';
import { ensureFakes } from './fakes';
import { sql } from '@/lib/db';
import type { AgeBand } from '@/lib/domain';
import { shuffle } from '@/lib/random';

/* ---------- Selection ---------- */

export interface PublicItem {
  id: string;
  headline: string;
  topic: string;
  publishedAt: string;
}

export interface Candidate {
  id: string;
  kind: 'real' | 'fake';
  headline: string;
  topic: string;
  age_band: string | null;
  published_at: string;
  accuracy: number | null;
  // Written for another country in the same language: a last resort when
  // this country has no fakes at all (see fakesWithFallback).
  borrowed?: boolean;
}

export async function candidates(opts: {
  seg: Segment;
  topics: PoolTopic[] | null;
  kind: 'real' | 'fake';
  participantId: string;
  hours?: number;
  limit: number;
  exclude?: string[];
  // Any country except the segment's own (same language).
  otherCountries?: boolean;
}): Promise<Candidate[]> {
  const demo = isDemo();
  const params: unknown[] = [opts.seg.locale, opts.kind, opts.participantId];
  let where = `i.locale = $1 and i.kind = $2
    and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)`;
  if (demo) {
    where += ` and i.country in ('ZZ', $${params.push(opts.seg.country)})`;
  } else {
    const country = params.push(opts.seg.country);
    where += opts.otherCountries
      ? ` and i.country <> $${country} and i.country <> 'ZZ'`
      : ` and i.country = $${country}`;
    where += ` and i.model <> 'demo'`;
    where += ` and i.created_at > now() - make_interval(hours => $${params.push(opts.hours ?? FRESH_HOURS)})`;
  }
  if (opts.topics) {
    const topics = demo
      ? [...opts.topics, ...opts.topics.map((t) => (t.startsWith('local:') ? 'local' : t))]
      : opts.topics;
    where += ` and i.topic = any($${params.push(topics)})`;
  }
  // The same headline can exist as several rows (syndicated, or fetched through
  // different feeds with different URLs). Once a player has seen the text, or it
  // is already in the current run, no copy of it is offered again.
  where += ` and not exists (
      select 1 from answers a join items j on j.id = a.item_id
      where a.participant_id = $3 and lower(j.headline) = lower(i.headline))`;
  if (opts.exclude?.length) {
    const ex = params.push(opts.exclude);
    where += ` and not (i.id = any($${ex}))
      and not exists (
        select 1 from items j where j.id = any($${ex}) and lower(j.headline) = lower(i.headline))`;
  }
  params.push(opts.limit);
  // One row per distinct headline (the newest), newest first.
  return sql<Candidate>(
    `select id, kind, headline, topic, age_band, published_at, accuracy from (
       select distinct on (lower(i.headline))
         i.id, i.kind, i.headline, i.topic, i.age_band, i.published_at, i.created_at,
         (select avg(case when a.correct then 1.0 else 0.0 end)
            from answers a where a.item_id = i.id) as accuracy
       from items i where ${where}
       order by lower(i.headline), i.created_at desc
     ) d
     order by created_at desc
     limit $${params.length}`,
    params,
  );
}

// Fakes aimed at the player's age group first, then the rest.
function byAudience(items: Candidate[], age: AgeBand): Candidate[] {
  const mine = items.filter((c) => c.age_band === age);
  const rest = items.filter((c) => c.age_band !== age);
  return [...shuffle(mine), ...shuffle(rest)];
}

// Fresh fakes first; if the pool is dry (budget spent, Gemini down), older
// ones. If this country and language has none at all (a new segment while
// Gemini is overloaded), fakes written for other countries in the same
// language, so a round never comes with only real headlines.
export async function fakesWithFallback(
  seg: Segment, topics: PoolTopic[] | null, pid: string, limit: number, exclude?: string[],
): Promise<Candidate[]> {
  const fresh = await candidates({ seg, topics, kind: 'fake', participantId: pid, limit, exclude });
  if (fresh.length >= Math.min(limit, 3) || isDemo()) return fresh;
  const old = await candidates({
    seg, topics: null, kind: 'fake', participantId: pid, hours: maxFakeAgeHours(), limit, exclude,
  });
  const seen = new Set(fresh.map((c) => c.id));
  const own = [...fresh, ...old.filter((c) => !seen.has(c.id))];
  if (own.length) return own;
  const borrowed = await candidates({
    seg, topics: null, kind: 'fake', participantId: pid, hours: maxFakeAgeHours(), limit, exclude,
    otherCountries: true,
  });
  if (borrowed.length) {
    await logProblem(seg, 'no fakes for this country yet, borrowed from other countries',
      `${borrowed.length} available`);
  }
  return borrowed.map((c) => ({ ...c, borrowed: true }));
}

export function toPublic(c: { id: string; headline: string; topic: string; published_at: string | Date }): PublicItem {
  return {
    id: c.id,
    headline: c.headline,
    topic: c.topic.startsWith('local') ? 'local' : c.topic,
    publishedAt: new Date(c.published_at).toISOString(),
  };
}

export async function pickTraining(p: PlayerContext, n: number): Promise<Candidate[]> {
  const seg = segOf(p);
  const topics = interestTopics(p, 3);
  if (isDemo()) await seedDemo();
  await Promise.all(topics.map((t) => ensureReal(seg, t)));
  const fakesWanted = 2 + Math.floor(Math.random() * 3);
  // At most one Gemini request, shared with everyone in this country today.
  await ensureFakes({
    seg, topics, participantId: p.id, focusAge: p.age_band,
    need: Math.ceil(fakesWanted / topics.length) + 1,
  });
  const [reals, fakes] = await Promise.all([
    candidates({ seg, topics, kind: 'real', participantId: p.id, limit: 40 }),
    fakesWithFallback(seg, topics, p.id, 40),
  ]);
  if (!fakes.length && !isDemo()) {
    await logProblem(seg, 'training round served without fakes', topics.join(', '));
  }
  const f = byAudience(fakes, p.age_band).slice(0, Math.min(fakesWanted, fakes.length));
  const r = shuffle(reals).slice(0, n - f.length);
  return shuffle([...f, ...r]);
}
