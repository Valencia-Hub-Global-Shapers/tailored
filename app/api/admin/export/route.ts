import { exportAnswers, exportSummary, isAdmin } from '@/lib/admin';
import { filtersFrom } from '../filters';

export const maxDuration = 60;

export async function GET(req: Request) {
  if (!isAdmin(req)) return new Response('unauthorized', { status: 401 });
  const f = filtersFrom(req);
  const type = new URL(req.url).searchParams.get('type') === 'answers' ? 'answers' : 'summary';
  const body = type === 'answers' ? await exportAnswers(f) : await exportSummary(f);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="tailored-${type}-${stamp}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
