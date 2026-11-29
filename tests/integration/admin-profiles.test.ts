import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { exportProfiles, metrics } from '@/lib/admin';
import { answer, startRun } from '@/lib/game';
import { upsertParticipant } from '@/lib/players';
import { sql } from '@/lib/db';

// Demo mode (no Gemini key): breakdown of answers by news channel and interest.

async function play(sources: string[], interests: string[]) {
  const p = await upsertParticipant({
    id: randomUUID(), locale: 'es', country: 'ES', region: null, ageBand: '25-34', interests, sources,
  });
  const run = await startRun(p, 'daily');
  for (const item of run.items) {
    const [row] = await sql<{ kind: 'real' | 'fake' }>('select kind from items where id = $1', [item.id]);
    await answer({ participant: p, runId: run.runId, itemId: item.id, guess: row.kind, confidence: 2, ms: 1000 });
  }
}

it('breaks results down by news channel and interest, and exports them', async () => {
  await play(['tiktok', 'tv'], ['health', 'sports']);
  await play(['tiktok'], ['health']);
  await play([], []);

  const m = await metrics({ days: null, country: null });
  const source = (v: string) => m.sources.find((r) => r.value === v);
  expect(source('tiktok')?.players).toBe(2);
  expect(source('tv')?.players).toBe(1);
  expect(source('(none)')?.players).toBe(1);
  expect(source('tiktok')?.accuracy).toBe(100);
  expect(m.interests.find((r) => r.value === 'health')?.players).toBe(2);
  expect(m.interests.find((r) => r.value === 'sports')?.players).toBe(1);

  const csv = await exportProfiles({ days: null, country: null });
  const lines = csv.trim().split('\n');
  expect(lines[0]).toBe('dimension,value,players,answers,accuracy_pct,fooled_by_fakes_pct');
  expect(lines).toContain('source,tiktok,2,10,100,0');
  expect(lines.some((l) => l.startsWith('interest,health,2,10,'))).toBe(true);
});
