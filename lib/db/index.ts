import 'server-only';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// One tiny query interface over two drivers: Neon in production
// (DATABASE_URL set) and an embedded PGlite for zero-setup development.
export type Row = Record<string, unknown>;

interface Driver {
  query(text: string, params?: unknown[]): Promise<Row[]>;
}

let driverPromise: Promise<Driver> | null = null;

async function createDriver(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  const schema = readFileSync(
    path.join(process.cwd(), 'lib/db/schema.sql'), 'utf8',
  );
  if (url) {
    const { Pool } = await import('@neondatabase/serverless');
    const pool = new Pool({ connectionString: url });
    await pool.query(schema);
    return {
      async query(text, params = []) {
        const result = await pool.query(text, params);
        return result.rows as Row[];
      },
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const dataDir = process.env.VERCEL ? 'memory://' : path.join(process.cwd(), '.data');
  const db = new PGlite(dataDir);
  await db.exec(schema);
  return {
    async query(text, params = []) {
      const result = await db.query(text, params);
      return result.rows as Row[];
    },
  };
}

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
