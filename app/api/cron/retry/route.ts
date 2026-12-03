import { json } from '@/lib/api';
import { retryDue } from '@/lib/content';

export const maxDuration = 60;

// Runs due retries of failed fake generation (lib/content/retry.ts).
// Called every 10 minutes by .github/workflows/retry.yml, so countries keep
// being retried even when nobody is playing. One retry can take up to about
// 50 seconds; a second one only starts if the first was quick.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return json({ error: 'unauthorized' }, 401);
  }
  const started = Date.now();
  let ran = 0;
  while (ran < 3 && Date.now() - started < 8_000) {
    if (!(await retryDue().catch(() => false))) break;
    ran += 1;
  }
  return json({ ran });
}
