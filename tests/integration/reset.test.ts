import { describe, expect, it } from 'vitest';
import { sql } from '@/lib/db';
import { answer, startRun } from '@/lib/game';
import { getParticipant, resetParticipant } from '@/lib/players';
import { consume } from '@/lib/ratelimit';
import { player } from './helpers';

async function count(table: string, column: string, id: string): Promise<number> {
  const [row] = await sql<{ n: number }>(`select count(*)::int as n from ${table} where ${column} = $1`, [id]);
  return row.n;
}

describe('starting over', () => {
  it('keeps the answers but cuts every link to the old identifier', async () => {
    const p = await player({ country: 'AR', ageBand: '35-44' });
    const run = await startRun(p, 'daily');
    await answer({ participant: p, runId: run.runId, itemId: run.items[0].id, guess: 'real', confidence: 2, ms: 900 });
    await consume([{ key: `answer:p:${p.id}`, limit: 10, windowSeconds: 3600 }]);
    const [{ n: answersBefore }] = await sql<{ n: number }>('select count(*)::int as n from answers');

    await resetParticipant(p.id);

    // The identifier the browser held matches nothing any more.
    expect(await getParticipant(p.id)).toBeNull();
    expect(await count('participants', 'id', p.id)).toBe(0);
    expect(await count('runs', 'participant_id', p.id)).toBe(0);
    expect(await count('answers', 'participant_id', p.id)).toBe(0);
    const [limits] = await sql<{ n: number }>(`select count(*)::int as n from rate_limits where key like $1`, [`%:p:${p.id}`]);
    expect(limits.n).toBe(0);

    // But the research data is intact, under an identifier nobody holds.
    const [{ n: answersAfter }] = await sql<{ n: number }>('select count(*)::int as n from answers');
    expect(answersAfter).toBe(answersBefore);
    const [kept] = await sql<{ country: string; age_band: string }>(
      `select pa.country, pa.age_band from answers a join participants pa on pa.id = a.participant_id
       where a.run_id = $1`, [run.runId],
    );
    expect(kept).toEqual({ country: 'AR', age_band: '35-44' });
  });

  it('lets the same browser start a new game with a fresh identity', async () => {
    const old = await player();
    await resetParticipant(old.id);
    const fresh = await player();
    const run = await startRun(fresh, 'daily');
    expect(run.items).toHaveLength(5);
    expect(fresh.id).not.toBe(old.id);
  });

  it('does nothing to other players', async () => {
    const gone = await player();
    const stays = await player();
    const run = await startRun(stays, 'daily');
    await answer({ participant: stays, runId: run.runId, itemId: run.items[0].id, guess: 'real', confidence: 1, ms: 500 });
    await resetParticipant(gone.id);
    expect(await count('answers', 'participant_id', stays.id)).toBe(1);
    expect(await getParticipant(stays.id)).not.toBeNull();
  });
});
