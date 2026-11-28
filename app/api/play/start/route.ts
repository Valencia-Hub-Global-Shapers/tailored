import { byokFrom, fail, json, readBody, viewerFrom } from '@/lib/api';
import { MODES, type Mode } from '@/lib/domain';
import { GameError, startRun } from '@/lib/game';

export const maxDuration = 60;

export async function POST(req: Request) {
  const viewer = await viewerFrom(req);
  if (!viewer) return fail('unknown_player', 401);
  const body = await readBody(req);
  const mode = body?.mode as Mode;
  if (!MODES.includes(mode)) return fail('invalid_mode');
  try {
    const run = await startRun(viewer, mode, mode === 'train' ? byokFrom(req) : undefined);
    return json(run);
  } catch (error) {
    if (error instanceof GameError) return fail(error.code, 503);
    console.error('[play/start]', error);
    return fail('server_error', 500);
  }
}
