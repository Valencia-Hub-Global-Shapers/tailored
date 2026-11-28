import 'server-only';
import { randomUUID } from 'node:crypto';
import { one, sql } from '@/lib/db';
import {
  BADGE_THRESHOLD, DAILY_SIZE, TRAIN_SIZE, issueNumber, scoreAnswer, todayUtc,
  type Confidence, type Guess, type Mode, type Technique,
} from '@/lib/domain';
import {
  contentMode, dailySet, pickStreakItem, pickTraining, toPublic, type PublicItem,
} from '@/lib/content';
import type { Participant } from '@/lib/players';
import { standing, type Standing } from '@/lib/standing';

export class GameError extends Error {
  constructor(public code: 'no_content' | 'not_found' | 'bad_request' | 'ai_failed', message?: string) {
    super(message ?? code);
  }
}

interface RunRow {
  id: string;
  participant_id: string;
  mode: Mode;
  locale: string;
  country: string;
  day: string | null;
  item_ids: string[];
  position: number;
  score: number;
  correct: number;
  alive: boolean;
  finished_at: string | null;
}

export interface StartResult {
  runId: string;
  mode: Mode;
  items: PublicItem[];
  total: number | null;
  position: number;
  score: number;
  correct: number;
  issue: number | null;
  demo: boolean;
  finished: boolean;
  summary?: Summary;
}

async function itemsByIds(ids: string[]): Promise<PublicItem[]> {
  if (!ids.length) return [];
  const rows = await sql<{ id: string; headline: string; topic: string; published_at: string }>(
    `select id, headline, topic, published_at from items where id = any($1)`,
    [ids],
  );
  const byId = new Map(rows.map((r) => [r.id, toPublic(r)]));
  return ids.map((id) => byId.get(id)).filter((x): x is PublicItem => Boolean(x));
}

async function getRun(runId: string): Promise<RunRow | null> {
  const row = await one<RunRow & { day: Date | string | null }>(`select * from runs where id = $1`, [runId]);
  if (!row) return null;
  return { ...row, day: row.day ? new Date(row.day).toISOString().slice(0, 10) : null };
}

export async function startRun(p: Participant, mode: Mode, byokKey?: string): Promise<StartResult> {
  const demo = contentMode() === 'demo';
  if (mode === 'daily') {
    const day = todayUtc();
    const existing = await one<{ id: string }>(
      `select id from runs where participant_id = $1 and mode = 'daily' and day = $2`,
      [p.id, day],
    );
    if (existing) {
      const run = (await getRun(existing.id))!;
      const items = await itemsByIds(run.item_ids);
      return {
        runId: run.id, mode, items, total: items.length, position: run.position,
        score: run.score, correct: run.correct, issue: issueNumber(day), demo,
        finished: Boolean(run.finished_at),
        summary: run.finished_at ? await summarize(run.id, p) : undefined,
      };
    }
    const ids = await dailySet({ locale: p.locale, country: p.country }, day);
    if (ids.length < DAILY_SIZE) throw new GameError('no_content');
    const runId = randomUUID();
    await sql(
      `insert into runs (id, participant_id, mode, locale, country, day, item_ids)
       values ($1, $2, 'daily', $3, $4, $5, $6) on conflict do nothing`,
      [runId, p.id, p.locale, p.country, day, ids],
    );
    // A double tap can race two inserts; the unique index keeps one.
    const saved = (await one<{ id: string }>(
      `select id from runs where participant_id = $1 and mode = 'daily' and day = $2`,
      [p.id, day],
    ))!;
    const items = await itemsByIds(ids);
    return {
      runId: saved.id, mode, items, total: items.length, position: 0, score: 0,
      correct: 0, issue: issueNumber(day), demo, finished: false,
    };
  }

  if (mode === 'train') {
    let picked;
    try {
      picked = await pickTraining(p, TRAIN_SIZE, byokKey);
    } catch {
      throw new GameError('ai_failed');
    }
    if (picked.length < 3) throw new GameError('no_content');
    const runId = randomUUID();
    const ids = picked.map((c) => c.id);
    await sql(
      `insert into runs (id, participant_id, mode, locale, country, item_ids, byok)
       values ($1, $2, 'train', $3, $4, $5, $6)`,
      [runId, p.id, p.locale, p.country, ids, Boolean(byokKey)],
    );
    return {
      runId, mode, items: picked.map(toPublic), total: ids.length, position: 0,
      score: 0, correct: 0, issue: null, demo, finished: false,
    };
  }

  const first = await pickStreakItem(p, 0, []);
  if (!first) throw new GameError('no_content');
  const runId = randomUUID();
  await sql(
    `insert into runs (id, participant_id, mode, locale, country, item_ids)
     values ($1, $2, 'streak', $3, $4, $5)`,
    [runId, p.id, p.locale, p.country, [first.id]],
  );
  return {
    runId, mode, items: [toPublic(first)], total: null, position: 0, score: 0,
    correct: 0, issue: null, demo, finished: false,
  };
}

export interface Reveal {
  itemId: string;
  kind: 'real' | 'fake';
  correct: boolean;
  points: number;
  technique: Technique | null;
  explanation: string | null;
  appeal: string | null;
  tells: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  verify: string | null;
  publishedAt: string;
}

export interface AnswerResult {
  reveal: Reveal;
  position: number;
  score: number;
  correct: number;
  finished: boolean;
  next?: PublicItem;
  summary?: Summary;
}

export async function answer(opts: {
  participant: Participant;
  runId: string;
  itemId: string;
  guess: Guess;
  confidence: Confidence;
  ms: number | null;
}): Promise<AnswerResult> {
  const run = await getRun(opts.runId);
  if (!run || run.participant_id !== opts.participant.id) throw new GameError('not_found');
  if (run.finished_at || !run.alive) throw new GameError('bad_request', 'run finished');
  // Answers must follow the run order: the truth for an item is only ever
  // sent after the player has committed to that exact item.
  if (run.item_ids[run.position] !== opts.itemId) throw new GameError('bad_request', 'out of order');

  const item = await one<{
    id: string; kind: 'real' | 'fake'; technique: Technique | null; explanation: string | null;
    appeal: string | null; tells: string[]; source_name: string | null; source_url: string | null;
    verify: string | null; published_at: string;
  }>(
    `select id, kind, technique, explanation, appeal, tells, source_name, source_url, verify,
       published_at from items where id = $1`,
    [opts.itemId],
  );
  if (!item) throw new GameError('not_found');

  const correct = opts.guess === item.kind;
  const points = scoreAnswer(correct, opts.confidence);
  const inserted = await one<{ id: number }>(
    `insert into answers (run_id, participant_id, item_id, mode, guess, confidence, correct, points, ms)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (run_id, item_id) do nothing returning id`,
    [run.id, opts.participant.id, item.id, run.mode, opts.guess, opts.confidence, correct,
      points, opts.ms],
  );
  if (!inserted) throw new GameError('bad_request', 'already answered');

  const position = run.position + 1;
  const score = run.score + points;
  const nCorrect = run.correct + (correct ? 1 : 0);
  let finished = false;
  let next: PublicItem | undefined;
  let itemIds = run.item_ids;

  if (run.mode === 'streak') {
    if (!correct) {
      finished = true;
    } else {
      const candidate = await pickStreakItem(opts.participant, position, run.item_ids);
      if (candidate) {
        itemIds = [...run.item_ids, candidate.id];
        next = toPublic(candidate);
      } else {
        finished = true;
      }
    }
  } else {
    finished = position >= run.item_ids.length;
  }

  await sql(
    `update runs set position = $2, score = $3, correct = $4, item_ids = $5,
       alive = $6, finished_at = case when $7 then now() else null end
     where id = $1`,
    [run.id, position, score, nCorrect, itemIds, run.mode === 'streak' ? correct : true, finished],
  );

  if (finished) await onFinish(run, opts.participant, nCorrect);

  return {
    reveal: {
      itemId: item.id,
      kind: item.kind,
      correct,
      points,
      technique: item.technique,
      explanation: item.explanation,
      appeal: item.appeal,
      tells: item.tells ?? [],
      sourceName: item.source_name,
      sourceUrl: item.source_url,
      verify: item.verify,
      publishedAt: new Date(item.published_at).toISOString(),
    },
    position,
    score,
    correct: nCorrect,
    finished,
    next,
    summary: finished ? await summarize(run.id, opts.participant) : undefined,
  };
}

async function onFinish(run: RunRow, p: Participant, nCorrect: number): Promise<void> {
  if (run.mode === 'streak') {
    await sql(
      `update participants set best_streak = greatest(best_streak, $2) where id = $1`,
      [p.id, nCorrect],
    );
  }
  if (run.mode === 'daily' && run.day) {
    await sql(
      `update participants set
         daily_streak = case when last_daily = ($2::date - 1) then daily_streak + 1
                             when last_daily = $2::date then daily_streak else 1 end,
         last_daily = $2::date
       where id = $1`,
      [p.id, run.day],
    );
    await sql(
      `update participants set best_daily = greatest(best_daily, daily_streak) where id = $1`,
      [p.id],
    );
  }
}

export interface Summary {
  runId: string;
  mode: Mode;
  score: number;
  correct: number;
  total: number;
  issue: number | null;
  grid: { kind: 'real' | 'fake'; correct: boolean }[];
  calibration: { confidence: Confidence; total: number; correct: number }[];
  fooledBy: Technique[];
  newBadges: Technique[];
  bestStreak: number;
  dailyStreak: number;
  previousBest: number;
  standing: Standing | null;
}

export async function summarize(runId: string, p: Participant): Promise<Summary> {
  const run = (await getRun(runId))!;
  const rows = await sql<{
    kind: 'real' | 'fake'; correct: boolean; confidence: Confidence; technique: Technique | null;
  }>(
    `select i.kind, a.correct, a.confidence, i.technique
     from answers a join items i on i.id = a.item_id
     where a.run_id = $1 order by a.id`,
    [runId],
  );
  const calibration = ([1, 2, 3] as Confidence[]).map((c) => ({
    confidence: c,
    total: rows.filter((r) => r.confidence === c).length,
    correct: rows.filter((r) => r.confidence === c && r.correct).length,
  }));
  const fooledBy = [...new Set(rows
    .filter((r) => r.kind === 'fake' && !r.correct && r.technique)
    .map((r) => r.technique as Technique))];

  // A badge is new if this run pushed a technique over the threshold.
  const caughtHere = rows.filter((r) => r.kind === 'fake' && r.correct && r.technique);
  const newBadges: Technique[] = [];
  if (caughtHere.length) {
    const totals = await sql<{ technique: Technique; n: number }>(
      `select i.technique, count(*)::int as n from answers a join items i on i.id = a.item_id
       where a.participant_id = $1 and i.kind = 'fake' and a.correct
       group by i.technique`,
      [p.id],
    );
    for (const t of new Set(caughtHere.map((r) => r.technique as Technique))) {
      const total = totals.find((x) => x.technique === t)?.n ?? 0;
      const here = caughtHere.filter((r) => r.technique === t).length;
      if (total >= BADGE_THRESHOLD && total - here < BADGE_THRESHOLD) newBadges.push(t);
    }
  }

  const fresh = await one<{ best_streak: number; daily_streak: number }>(
    `select best_streak, daily_streak from participants where id = $1`, [p.id],
  );
  const previousBest = run.mode === 'streak'
    ? (await one<{ m: number | null }>(
      `select max(correct) as m from runs where participant_id = $1 and mode = 'streak'
         and id <> $2 and finished_at is not null`, [p.id, runId],
    ))?.m ?? 0
    : 0;

  let where: Standing | null = null;
  if (run.finished_at && (run.mode === 'daily' || run.mode === 'streak')) {
    where = await standing(run.mode, p);
  }

  return {
    runId,
    mode: run.mode,
    score: run.score,
    correct: run.correct,
    total: rows.length,
    issue: run.day ? issueNumber(run.day) : null,
    grid: rows.map((r) => ({ kind: r.kind, correct: r.correct })),
    calibration,
    fooledBy,
    newBadges,
    bestStreak: fresh?.best_streak ?? 0,
    dailyStreak: fresh?.daily_streak ?? 0,
    previousBest,
    standing: where,
  };
}
