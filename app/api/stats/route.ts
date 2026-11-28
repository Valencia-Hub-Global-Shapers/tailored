import { json } from '@/lib/api';
import { globalStats } from '@/lib/standing';
import { contentMode } from '@/lib/content';

export async function GET() {
  const stats = await globalStats();
  return json({ ...stats, mode: contentMode() }, {
    headers: { 'cache-control': 'public, s-maxage=120, stale-while-revalidate=600' },
  });
}
