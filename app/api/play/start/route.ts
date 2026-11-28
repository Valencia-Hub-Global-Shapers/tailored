import { fail, json, limited, perIp, perPlayer, readBody, viewerFrom } from '@/lib/api';
import { LIMITS } from '@/lib/ratelimit';
import { MODES, type Mode } from '@/lib/domain';
import { GameError, startRun } from '@/lib/game';

export const maxDuration = 60;

export async function POST(req: Request) {
  const viewer = await viewerFrom(req);
  if (!viewer) return fail('unknown_player', 401);
  const body = await readBody(req);
  const mode = body?.mode as Mode;
  if (!MODES.includes(mode)) return fail('invalid_mode');
  const blocked = await limited([
    perIp(req, 'start', LIMITS.startPerIp),
    perPlayer(viewer.id, 'start', LIMITS.startPerPlayer),
  ]);
  if (blocked) return blocked;
  try {
    const run = await startRun(viewer, mode);
    return json(run);
  } catch (error) {
    if (error instanceof GameError) return fail(error.code, 503);
    console.error('[play/start]', error);
    return fail('server_error', 500);
  }
}
