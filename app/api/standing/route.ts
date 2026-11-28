import { json, limited, perIp, viewerFrom } from '@/lib/api';
import { LIMITS } from '@/lib/ratelimit';
import { standing, techniquesInsight } from '@/lib/standing';

export async function GET(req: Request) {
  const blocked = await limited([perIp(req, 'standing', LIMITS.readPerIp)]);
  if (blocked) return blocked;
  const viewer = await viewerFrom(req);
  const [global, local] = await Promise.all([
    techniquesInsight(),
    viewer ? techniquesInsight(viewer.country) : Promise.resolve([]),
  ]);
  if (!viewer) return json({ standing: null, techniques: { global, local } });
  const [daily, streak, accuracy] = await Promise.all([
    standing('daily', viewer),
    standing('streak', viewer),
    standing('accuracy', viewer),
  ]);
  return json({
    country: viewer.country,
    ageBand: viewer.age_band,
    standing: { daily, streak, accuracy },
    techniques: { global, local },
  });
}
