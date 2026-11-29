import 'server-only';
import path from 'node:path';
import { MIGRATIONS } from './migrations';

// One tiny query interface over two drivers: Neon in production
// (DATABASE_URL set) and an embedded PGlite for development and tests.
export type Row = Record<string, unknown>;

interface Driver {
  query(text: string, params?: unknown[]): Promise<Row[]>;
}

// A single connection that can run plain multi-statement SQL, used to apply
// migrations inside one transaction.
interface Session {
  exec(text: string): Promise<void>;
  query(text: string, params?: unknown[]): Promise<Row[]>;
}

const MIGRATION_LOCK = 727274;

export async function migrate(session: Session): Promise<number[]> {
  await session.exec('begin');
  try {
    await session.query('select pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    await session.exec(`create table if not exists schema_migrations (
      version integer primary key,
      name text not null,
      applied_at timestamptz not null default now()
    )`);
    const done = new Set(
      (await session.query('select version from schema_migrations')).map((r) => Number(r.version)),
    );
    const applied: number[] = [];
    for (const m of MIGRATIONS) {
      if (done.has(m.version)) continue;
      await session.exec(m.sql);
      await session.query('insert into schema_migrations (version, name) values ($1, $2)', [m.version, m.name]);
      applied.push(m.version);
    }
    await session.exec('commit');
    return applied;
  } catch (error) {
    await session.exec('rollback').catch(() => undefined);
    throw error;
  }
}

// Which variable holds the Postgres connection string. The Vercel and Neon
// integration creates several (DATABASE_URL, POSTGRES_URL, a Prisma-specific
// one, direct "unpooled" ones) and may prefix them. Order: DATABASE_URL,
// POSTGRES_URL, then any other Postgres URL, always preferring the pooled
// connection and avoiding the Prisma-specific one.
export function databaseVariable(env: Record<string, string | undefined> = process.env): string | null {
  if (env.DATABASE_URL) return 'DATABASE_URL';
  if (env.POSTGRES_URL) return 'POSTGRES_URL';
  const urls = Object.entries(env).filter(
    ([, v]) => typeof v === 'string' && /^postgres(ql)?:\/\//.test(v),
  ) as [string, string][];
  const pooled = urls.find(([k]) => !/UNPOOLED|NON_POOLING|PRISMA|NO_SSL/i.test(k));
  const direct = urls.find(([k]) => !/PRISMA|NO_SSL/i.test(k));
  return (pooled ?? direct ?? urls[0])?.[0] ?? null;
}

export function databaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const name = databaseVariable(env);
  return name ? env[name] ?? null : null;
}

function pgliteDir(): string {
  if (process.env.PGLITE_DIR) return process.env.PGLITE_DIR;
  return process.env.VERCEL ? 'memory://' : path.join(process.cwd(), '.data');
}

async function createDriver(): Promise<Driver> {
  const url = databaseUrl();
  if (url) {
    const { Pool } = await import('@neondatabase/serverless');
    const pool = new Pool({ connectionString: url });
    const client = await pool.connect();
    try {
      await migrate({
        exec: async (text) => { await client.query(text); },
        query: async (text, params = []) => (await client.query(text, params)).rows as Row[],
      });
    } finally {
      client.release();
    }
    return {
      async query(text, params = []) {
        const result = await pool.query(text, params);
        return result.rows as Row[];
      },
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(pgliteDir());
  await migrate({
    exec: async (text) => { await db.exec(text); },
    query: async (text, params = []) => (await db.query(text, params)).rows as Row[],
  });
  return {
    async query(text, params = []) {
      const result = await db.query(text, params);
      return result.rows as Row[];
    },
  };
}

let driverPromise: Promise<Driver> | null = null;

function driver(): Promise<Driver> {
  if (!driverPromise) {
    driverPromise = createDriver().catch((error) => {
      driverPromise = null;
      throw error;
    });
  }
  return driverPromise;
}

export async function sql<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const d = await driver();
  return (await d.query(text, params)) as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}
