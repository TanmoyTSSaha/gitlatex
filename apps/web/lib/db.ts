import { Pool, type QueryResult, type QueryResultRow } from "pg";
import { APP_SCHEMA_SQL } from "@/lib/schema";

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

function getPool(): Pool {
  const connectionString =
    process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add DATABASE_URL or POSTGRES_URL to apps/web/.env.local (copy POSTGRES_URL from Vercel Storage quickstart, or run `docker compose up -d` for local Postgres).",
    );
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      // Vercel Postgres (Neon-compatible) / serverless-friendly: short-lived connections
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ssl:
        connectionString.includes("sslmode=require") ||
        connectionString.includes("neon.tech") ||
        connectionString.includes("vercel-storage.com")
          ? { rejectUnauthorized: false }
          : undefined,
    });
  }
  return pool;
}

async function ensureSchema(db: Pool): Promise<void> {
  if (!schemaReady) {
    schemaReady = db.query(APP_SCHEMA_SQL).then(() => undefined);
    schemaReady.catch(() => {
      schemaReady = null;
    });
  }
  await schemaReady;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  const db = getPool();
  await ensureSchema(db);
  return db.query<T>(text, params);
}
