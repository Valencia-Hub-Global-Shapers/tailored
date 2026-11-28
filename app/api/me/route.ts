import { fail, json, viewerFrom } from '@/lib/api';
import { playerStats } from '@/lib/standing';

export async function GET(req: Request) {
  const viewer = await viewerFrom(req);
  if (!viewer) return fail('unknown_player', 404);
  return json({ participant: viewer, stats: await playerStats(viewer.id) });
}
