import { describe, expect, it } from 'vitest';
import { sql } from '@/lib/db';
import { cleanupRateLimits, consume, ipKey } from '@/lib/ratelimit';

describe('rate limits', () => {
  it('allows requests up to the limit and then asks to wait', async () => {
    const rule = { key: 'test:a', limit: 3, windowSeconds: 3600 };
    for (let i = 0; i < 3; i++) expect(await consume([rule])).toBe(0);
    const wait = await consume([rule]);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(3600);
  });

  it('keeps separate counters per key', async () => {
    expect(await consume([{ key: 'test:b', limit: 1, windowSeconds: 60 }])).toBe(0);
    expect(await consume([{ key: 'test:c', limit: 1, windowSeconds: 60 }])).toBe(0);
  });

  it('never stores the IP address itself', () => {
    const req = new Request('http://x', { headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' } });
    const key = ipKey(req);
    expect(key).not.toContain('203.0.113.7');
    expect(key).toHaveLength(20);
    expect(ipKey(req)).toBe(key);
  });

  it('cleans up old windows', async () => {
    await sql(`insert into rate_limits (key, bucket, hits) values ('old', 1000, 5)`);
    await cleanupRateLimits();
    expect(await sql(`select 1 from rate_limits where key = 'old'`)).toHaveLength(0);
  });
});
