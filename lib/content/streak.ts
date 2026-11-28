import 'server-only';
import { FRESH_HOURS, interestTopics, isDemo, seedDemo, segOf, STREAK_BATCH, type PlayerContext } from './shared';
import { ensureReal } from './real';
import { ensureFakes } from './fakes';
import { candidates, fakesWithFallback, type Candidate } from './select';
import { one } from '@/lib/db';

/* ---------- Sudden Death: refilled in batches ---------- */

// Unseen fakes still available to this player (excluding the current run).
export async function streakStock(p: PlayerContext, exclude: string[]): Promise<number> {
  const row = await one<{ n: number }>(
    `select count(*)::int as n from items i
     where i.kind = 'fake' and i.locale = $1 and i.country = $2
       and i.created_at > now() - make_interval(hours => $4)
       and not (i.id = any($5))
       and not exists (select 1 from answers a where a.item_id = i.id and a.participant_id = $3)`,
    [p.locale, p.country, p.id, FRESH_HOURS, exclude],
  );
  return row?.n ?? 0;
}

// Generates the next batch of about 10 fakes over the player's interests.
export async function refillStreak(p: PlayerContext): Promise<void> {
  if (isDemo()) return;
  const seg = segOf(p);
  const topics = interestTopics(p, 3);
  await Promise.all(topics.map((t) => ensureReal(seg, t)));
  await ensureFakes({
    seg, topics, participantId: p.id, focusAge: p.age_band,
    need: Number.MAX_SAFE_INTEGER, perTopic: Math.ceil(STREAK_BATCH / topics.length),
  });
}

export async function prepareStreak(p: PlayerContext): Promise<void> {
  if (isDemo()) {
    await seedDemo();
    return;
  }
  const seg = segOf(p);
  await Promise.all(interestTopics(p, 3).map((t) => ensureReal(seg, t)));
  // Only block the first question if there is almost nothing to play.
  if ((await streakStock(p, [])) < 3) await refillStreak(p);
}

export async function pickStreakItem(
  p: PlayerContext, position: number, exclude: string[],
): Promise<Candidate | null> {
  const seg = segOf(p);
  const wantFake = Math.random() < 0.5;
  const reals = await candidates({
    seg, topics: null, kind: 'real', participantId: p.id, limit: 60, exclude,
  });
  const fakes = wantFake || !reals.length
    ? await fakesWithFallback(seg, null, p.id, 60, exclude) : [];
  const pool = wantFake && fakes.length ? fakes : reals.length ? reals : fakes;
  if (!pool.length) return null;
  // Difficulty ramps up: early items are the ones most players get right.
  const known = pool.filter((c) => c.accuracy !== null);
  if (known.length >= 5) {
    known.sort((a, b) => Number(b.accuracy) - Number(a.accuracy));
    const band = Math.min(known.length - 1, Math.floor((position / 30) * known.length));
    const window = known.slice(Math.max(0, band - 2), band + 3);
    return window[Math.floor(Math.random() * window.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}
