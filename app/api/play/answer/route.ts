import { after } from 'next/server';
import { fail, json, limited, perPlayer, readBody, viewerFrom } from '@/lib/api';
import { retryDue } from '@/lib/content';
import { LIMITS } from '@/lib/ratelimit';
import { isConfidence } from '@/lib/domain';
import { answer, GameError } from '@/lib/game';
import { isUuid } from '@/lib/players';

export const maxDuration = 60;

export async function POST(req: Request) {
  const viewer = await viewerFrom(req);
  if (!viewer) return fail('unknown_player', 401);
  const blocked = await limited([perPlayer(viewer.id, 'answer', LIMITS.answerPerPlayer)]);
  if (blocked) return blocked;
  const body = await readBody(req);
  if (!body || !isUuid(body.runId) || !isUuid(body.itemId)) return fail('invalid_answer');
  if (body.guess !== 'real' && body.guess !== 'fake') return fail('invalid_answer');
  if (!isConfidence(body.confidence)) return fail('invalid_answer');
  const ms = typeof body.ms === 'number' && body.ms > 0 && body.ms < 3_600_000
    ? Math.round(body.ms) : null;
  try {
    const result = await answer({
      participant: viewer,
      runId: body.runId,
      itemId: body.itemId,
      guess: body.guess,
      confidence: body.confidence,
      ms,
    });
    // Any player's activity drives the retry list for every country, after
    // the response is sent so nobody waits for it.
    after(() => retryDue().catch((error) => console.error('[retry]', error)));
    return json(result);
  } catch (error) {
    if (error instanceof GameError) {
      return fail(error.code, error.code === 'not_found' ? 404 : 409);
    }
    console.error('[play/answer]', error);
    return fail('server_error', 500);
  }
}
