import { iconResponse } from '@/lib/og/icon';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const size = [192, 512].includes(Number(url.searchParams.get('s'))) ? Number(url.searchParams.get('s')) : 192;
  const res = await iconResponse(size, url.searchParams.get('maskable') === '1');
  res.headers.set('cache-control', 'public, max-age=604800, immutable');
  return res;
}
