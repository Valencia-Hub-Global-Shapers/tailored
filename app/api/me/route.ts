import { fail, json, limited, perIp, viewerFrom } from '@/lib/api';
import { LIMITS } from '@/lib/ratelimit';
import { playerStats } from '@/lib/standing';

export async function GET(req: Request) {
  const blocked = await limited([perIp(req, 'me', LIMITS.readPerIp)]);
  if (blocked) return blocked;
  const viewer = await viewerFrom(req);
  if (!viewer) return fail('unknown_player', 404);
  return json({ participant: viewer, stats: await playerStats(viewer.id) });
}
