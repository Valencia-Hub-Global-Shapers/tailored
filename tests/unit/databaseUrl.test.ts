import { describe, expect, it } from 'vitest';
import { databaseUrl } from '@/lib/db';

describe('databaseUrl', () => {
  it('prefers DATABASE_URL', () => {
    expect(databaseUrl({ DATABASE_URL: 'postgres://a', STORAGE_URL: 'postgres://b' })).toBe('postgres://a');
  });

  it('finds a prefixed variable and prefers the pooled one', () => {
    expect(databaseUrl({
      STORAGE_URL_NON_POOLING: 'postgres://direct',
      STORAGE_URL: 'postgresql://pooled',
      PGHOST: 'host',
    })).toBe('postgresql://pooled');
  });

  it('uses POSTGRES_URL before the Prisma and direct variants', () => {
    expect(databaseUrl({
      DATABASE_URL_UNPOOLED: 'postgres://direct',
      POSTGRES_PRISMA_URL: 'postgres://prisma?pgbouncer=true',
      POSTGRES_URL_NON_POOLING: 'postgres://direct2',
      POSTGRES_URL: 'postgres://pooled',
    })).toBe('postgres://pooled');
  });

  it('falls back to the direct connection if it is the only one', () => {
    expect(databaseUrl({ DATABASE_URL_UNPOOLED: 'postgres://direct' })).toBe('postgres://direct');
  });

  it('returns null when there is no Postgres URL', () => {
    expect(databaseUrl({ GEMINI_API_KEY: 'x', NEXT_PUBLIC_SITE_URL: 'https://x' })).toBeNull();
  });
});
