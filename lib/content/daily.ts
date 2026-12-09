import 'server-only';
import { isDemo, logProblem, NOBODY, seedDemo, type Segment } from './shared';
import { ensureReal } from './real';
import { ensureFakes } from './fakes';
import { candidates, fakesWithFallback, type Candidate } from './select';
import { one, sql } from '@/lib/db';
import { hashString, seededRandom, shuffle } from '@/lib/random';

/* ---------- Daily Edition: one request per country and language ---------- */

export async function dailySet(seg: Segment, day: string): Promise<string[]> {
  const find = () => one<{ item_ids: string[] }>(
    `select item_ids from daily_sets where day = $1 and locale = $2 and country = $3`,
    [day, seg.locale, seg.country],
  );
  const existing = await find();
  if (existing) return existing.item_ids;

  const rand = seededRandom(hashString(`${day}:${seg.locale}:${seg.country}`));
  const fakeCount = rand() < 0.5 ? 2 : 3;
  const base: Segment = { locale: seg.locale, country: seg.country, region: null };
  let reals: Candidate[];
  let fakes: Candidate[];
  if (isDemo()) {
    await seedDemo();
    reals = await candidates({ seg: base, topics: null, kind: 'real', participantId: NOBODY, limit: 80 });
    fakes = await candidates({ seg: base, topics: null, kind: 'fake', participantId: NOBODY, limit: 80 });
  } else {
    await ensureReal(base, 'top');
    // Fresh fakes about today's news: one request per country and language.
    await ensureFakes({
      seg: base, topics: ['top'], need: fakeCount, perTopic: fakeCount + 1, freshHours: 20,
      purpose: 'daily',
    });
    reals = await candidates({ seg: base, topics: ['top'], kind: 'real', participantId: NOBODY, hours: 48, limit: 30 });
    const todays = await candidates({ seg: base, topics: ['top'], kind: 'fake', participantId: NOBODY, hours: 20, limit: 30 });
    fakes = todays.length >= fakeCount ? todays : await fakesWithFallback(base, ['top'], NOBODY, 30);
  }
  const picked = shuffle([
    ...shuffle(fakes, rand).slice(0, fakeCount),
    ...shuffle(reals, rand).slice(0, 5 - Math.min(fakeCount, fakes.length)),
  ], rand).map((c) => c.id);
  if (picked.length < 5) return picked;
  // A set with too few fakes (the AI failed) is served but not saved, so the
  // next player tries again instead of everyone getting a degraded edition
  // until midnight.
  // Borrowed fakes (written for another country) fill the gap for this
  // player but do not count, so the edition is not saved and the next player
  // gets one made for this country once the AI answers again.
  const fakesIn = picked.filter((id) => fakes.some((c) => c.id === id && !c.borrowed)).length;
  if (!isDemo() && fakesIn < Math.min(2, fakeCount)) {
    await logProblem(seg, 'daily edition has too few fakes, not saved', `fakes=${fakesIn}`);
    return picked;
  }
  await sql(
    `insert into daily_sets (day, locale, country, item_ids) values ($1, $2, $3, $4)
     on conflict do nothing`,
    [day, seg.locale, seg.country, picked],
  );
  return (await find())?.item_ids ?? picked;
}
