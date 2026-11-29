import { MIGRATIONS } from '@/lib/db/migrations';
import { afterEach, describe, expect, it } from 'vitest';
import { GET } from '@/app/api/health/route';

afterEach(() => {
  delete process.env.ADMIN_PASSWORD;
  delete process.env.GEMINI_API_KEY;
});

const call = (headers: Record<string, string> = {}) =>
  GET(new Request('http://x/api/health', { headers }));

describe('/api/health', () => {
  it('answers publicly with only the basics', async () => {
    const body = await (await call()).json();
    expect(body).toEqual({ status: 'ok', db: true, mode: 'demo' });
  });

  it('gives no details for a wrong password', async () => {
    process.env.ADMIN_PASSWORD = 'secret-pass';
    const body = await (await call({ 'x-admin-password': 'nope' })).json();
    expect(body.config).toBeUndefined();
  });

  it('reports which settings exist, never their values', async () => {
    process.env.ADMIN_PASSWORD = 'secret-pass';
    process.env.GEMINI_API_KEY = 'AIza-super-secret-key';
    const res = await call({ 'x-admin-password': 'secret-pass' });
    const text = JSON.stringify(await res.json());
    expect(text).toContain('"GEMINI_API_KEY":true');
    expect(text).toContain('"CRON_SECRET":false');
    expect(text).not.toContain('AIza-super-secret-key');
    expect(text).not.toContain('secret-pass');
    expect(text).toContain(`"migrations":${MIGRATIONS.length}`);
  });
});
