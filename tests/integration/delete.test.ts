import { describe, expect, it } from 'vitest';
import { sql } from '@/lib/db';
import { answer, startRun } from '@/lib/game';
import { deleteParticipant, getParticipant } from '@/lib/players';
import { consume } from '@/lib/ratelimit';
import { player } from './helpers';

async function count(table: string, column: string, id: string): Promise<number> {
  const [row] = await sql<{ n: number }>(`select count(*)::int as n from ${table} where ${column} = $1`, [id]);
  return row.n;
}

describe('deleting a player', () => {
  it('removes the profile, the rounds, every answer and the usage counters', async () => {
    const p = await player();
    const run = await startRun(p, 'daily');
    await answer({ participant: p, runId: run.runId, itemId: run.items[0].id, guess: 'real', confidence: 2, ms: 900 });
    await consume([{ key: `answer:p:${p.id}`, limit: 10, windowSeconds: 3600 }]);

    expect(await count('participants', 'id', p.id)).toBe(1);
    expect(await count('runs', 'participant_id', p.id)).toBe(1);
    expect(await count('answers', 'participant_id', p.id)).toBe(1);

    await deleteParticipant(p.id);

    expect(await getParticipant(p.id)).toBeNull();
    expect(await count('participants', 'id', p.id)).toBe(0);
    expect(await count('runs', 'participant_id', p.id)).toBe(0);
    expect(await count('answers', 'participant_id', p.id)).toBe(0);
    const [limits] = await sql<{ n: number }>(`select count(*)::int as n from rate_limits where key like $1`, [`%:p:${p.id}`]);
    expect(limits.n).toBe(0);
  });

  it('leaves other players and the shared headlines untouched', async () => {
    const gone = await player();
    const stays = await player();
    const run = await startRun(stays, 'daily');
    await answer({ participant: stays, runId: run.runId, itemId: run.items[0].id, guess: 'real', confidence: 1, ms: 500 });
    const [{ n: itemsBefore }] = await sql<{ n: number }>('select count(*)::int as n from items');

    await deleteParticipant(gone.id);

    expect(await count('answers', 'participant_id', stays.id)).toBe(1);
    const [{ n: itemsAfter }] = await sql<{ n: number }>('select count(*)::int as n from items');
    expect(itemsAfter).toBe(itemsBefore);
  });
});
