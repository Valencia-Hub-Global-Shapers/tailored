import { json, limited, perIp, viewerFrom } from '@/lib/api';
import { resetParticipant } from '@/lib/players';
import { LIMITS } from '@/lib/ratelimit';

// "Start over": detaches this player's past answers from them for good.
// See resetParticipant. Unknown players get the same answer, nothing to do.
export async function POST(req: Request) {
  const blocked = await limited([perIp(req, 'start', LIMITS.startPerIp)]);
  if (blocked) return blocked;
  const viewer = await viewerFrom(req);
  if (viewer) await resetParticipant(viewer.id);
  return json({ ok: true });
}
