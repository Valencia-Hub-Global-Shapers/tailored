import { fail, json, limited, perIp, perPlayer, readBody } from '@/lib/api';
import { LIMITS } from '@/lib/ratelimit';
import { parseProfile, upsertParticipant } from '@/lib/players';

export async function POST(req: Request) {
  const profile = parseProfile(await readBody(req));
  if (!profile) return fail('invalid_profile');
  const blocked = await limited([
    perIp(req, 'profile', LIMITS.profilePerIp),
    perPlayer(profile.id, 'profile', LIMITS.profilePerPlayer),
  ]);
  if (blocked) return blocked;
  const participant = await upsertParticipant(profile);
  return json({ participant });
}
