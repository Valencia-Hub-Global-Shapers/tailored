import { describe, expect, it } from 'vitest';
import { sql } from '@/lib/db';
import { MIGRATIONS } from '@/lib/db/migrations';
import { answer, GameError, startRun } from '@/lib/game';
import { getParticipant } from '@/lib/players';
import { standing } from '@/lib/standing';
import { player } from './helpers';

// Demo mode: no Gemini key, bundled sample pool, in-memory database.

async function truthOf(itemId: string): Promise<'real' | 'fake'> {
  const [row] = await sql<{ kind: 'real' | 'fake' }>('select kind from items where id = $1', [itemId]);
  return row.kind;
}

describe('migrations', () => {
  it('applies every migration exactly once', async () => {
    await player();
    const rows = await sql<{ version: number }>('select version from schema_migrations order by version');
    expect(rows.map((r) => Number(r.version))).toEqual(MIGRATIONS.map((m) => m.version));
  });
});

describe('daily edition', () => {
  it('plays five headlines, never leaks the truth early and cannot be replayed', async () => {
    const p = await player();
    const run = await startRun(p, 'daily');
    expect(run.items).toHaveLength(5);
    expect(JSON.stringify(run.items)).not.toMatch(/"kind"|technique|source/);

    // Answering out of order is refused.
    await expect(answer({
      participant: p, runId: run.runId, itemId: run.items[1].id, guess: 'real', confidence: 2, ms: 1000,
    })).rejects.toBeInstanceOf(GameError);

    let last;
    for (const item of run.items) {
      last = await answer({
        participant: p, runId: run.runId, itemId: item.id, guess: await truthOf(item.id), confidence: 3, ms: 2000,
      });
      expect(last.reveal.correct).toBe(true);
    }
    expect(last?.finished).toBe(true);
    expect(last?.summary?.correct).toBe(5);
    expect(last?.summary?.score).toBe(500);

    // Same day: the finished round comes back instead of a new one.
    const again = await startRun(p, 'daily');
    expect(again.finished).toBe(true);
    expect(again.runId).toBe(run.runId);

    const fresh = await getParticipant(p.id);
    expect(fresh?.daily_streak).toBe(1);
  });

  it('gives everyone in the same country the same headlines', async () => {
    const a = await startRun(await player(), 'daily');
    const b = await startRun(await player(), 'daily');
    expect(b.items.map((i) => i.id)).toEqual(a.items.map((i) => i.id));
  });

  it('refuses to answer someone else\'s round', async () => {
    const owner = await player();
    const intruder = await player();
    const run = await startRun(owner, 'daily');
    await expect(answer({
      participant: intruder, runId: run.runId, itemId: run.items[0].id, guess: 'real', confidence: 1, ms: 500,
    })).rejects.toBeInstanceOf(GameError);
  });
});

describe('training and sudden death', () => {
  it('training rounds have five headlines', async () => {
    const run = await startRun(await player({ locale: 'en', country: 'GB' }), 'train');
    expect(run.items).toHaveLength(5);
  });

  it('sudden death ends on the first mistake and records the best streak', async () => {
    const p = await player();
    const run = await startRun(p, 'streak');
    let item = run.items[0];
    for (let i = 0; i < 3; i++) {
      const res = await answer({
        participant: p, runId: run.runId, itemId: item.id, guess: await truthOf(item.id), confidence: 2, ms: 1000,
      });
      expect(res.finished).toBe(false);
      item = res.next!;
    }
    const wrong = (await truthOf(item.id)) === 'real' ? 'fake' : 'real';
    const end = await answer({
      participant: p, runId: run.runId, itemId: item.id, guess: wrong, confidence: 2, ms: 1000,
    });
    expect(end.finished).toBe(true);
    expect(end.summary?.correct).toBe(3);
    expect((await getParticipant(p.id))?.best_streak).toBe(3);
  });
});

describe('standing', () => {
  it('reports the share of other players beaten', async () => {
    const players = [];
    for (let i = 0; i < 3; i++) players.push(await player({ country: 'MX' }));
    // Scores: 0, 1 and 2 correct answers in the same sudden-death setup.
    for (const [i, p] of players.entries()) {
      const run = await startRun(p, 'streak');
      let item = run.items[0];
      for (let k = 0; k <= i; k++) {
        const truth = await truthOf(item.id);
        const guess = k < i ? truth : (truth === 'real' ? 'fake' : 'real');
        const res = await answer({ participant: p, runId: run.runId, itemId: item.id, guess, confidence: 1, ms: 800 });
        if (res.next) item = res.next;
      }
    }
    const best = await standing('streak', players[2]);
    expect(best.value).toBe(2);
    expect(best.scopes.country.players).toBe(players.length);
    expect(best.scopes.country.percentile).toBe(100);
  });
});
