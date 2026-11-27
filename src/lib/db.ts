import { Pool, type PoolClient, type PoolConfig } from "pg";

/** Minimal query surface shared by the pg driver and the in-process PGlite test backend. */
export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Database extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

const SCHEMA_RE = /^[a-z_][a-z0-9_]{0,62}$/;

export function schemaName(): string {
  const s = process.env.DATABASE_SCHEMA ?? "public";
  if (!SCHEMA_RE.test(s)) throw new Error("DATABASE_SCHEMA must match [a-z_][a-z0-9_]*");
  return s;
}

/**
 * Tolerant connection-string parser. Accepts SQLAlchemy-style schemes (`postgresql+psycopg://`) and
 * passwords containing URL-reserved characters (`/`, `+`, `@`, `:`) that a strict URL parser rejects.
 * Never include the URL in error messages — it contains the password.
 */
export function parseDatabaseUrl(raw: string): PoolConfig {
  const m = /^postgres(?:ql)?(?:\+\w+)?:\/\/([^:/@]+):([\s\S]*)@([^@/:?]+)(?::(\d+))?\/([^?]*)(?:\?([\s\S]*))?$/.exec(raw.trim());
  if (!m) throw new Error("DATABASE_URL is not a valid Postgres connection string (expected postgres://user:password@host:port/database).");
  const [, user, password, host, port, database, query] = m;
  const params = new URLSearchParams(query ?? "");
  const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
  const sslmode = params.get("sslmode") ?? (/^(localhost|127\.0\.0\.1|::1)$/.test(host) ? "disable" : "require");
  return {
    user: decode(user), password: decode(password), host, port: port ? Number(port) : 5432, database: decode(database) || "postgres",
    // "require" encrypts the connection; use sslmode=verify-full to also verify the server certificate.
    ssl: sslmode === "disable" ? false : sslmode === "verify-full" || sslmode === "verify-ca" ? true : { rejectUnauthorized: false },
    max: 5,
  };
}

/** Errors raised before any bytes reach the server (DNS / refused connection): always safe to retry. */
const CONNECT_PHASE_ERRORS = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"]);

async function withConnectRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const code = (e as { code?: string }).code;
      // pg raises this one only while still connecting (nothing sent yet), so a retry cannot double-apply a write
      const connectTimeout = /due to connection timeout/i.test((e as Error).message ?? "");
      if (i >= attempts || !(connectTimeout || (code && CONNECT_PHASE_ERRORS.has(code)))) throw e;
      await new Promise((r) => setTimeout(r, 300 * 2 ** (i - 1)));
    }
  }
}

function createPgDatabase(url: string): Database {
  const schema = schemaName();
  const pool = new Pool({ ...parseDatabaseUrl(url), idleTimeoutMillis: 60_000, connectionTimeoutMillis: 20_000 });
  // Only pin search_path for a non-default schema (tests). Transaction-mode poolers (PgBouncer, Supabase :6543)
  // don't keep session state, so the default `public` schema is used without any SET.
  const pin = schema !== "public";
  if (pin) pool.on("connect", (c: PoolClient) => void c.query(`SET search_path TO "${schema}"`).catch(() => {}));
  return {
    query: (text, params) => withConnectRetry(() => pool.query(text, params as unknown[])) as never,
    async tx(fn) {
      const client = await withConnectRetry(() => pool.connect());
      try {
        await client.query("BEGIN");
        if (pin) await client.query(`SET LOCAL search_path TO "${schema}"`);
        const out = await fn({ query: (t, p) => client.query(t, p as unknown[]) as never });
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

const g = globalThis as unknown as { __fahmDb?: Database };

/** Tests inject a different backend (PGlite). */
export function setDatabase(db: Database | undefined) {
  g.__fahmDb = db;
}

export function database(): Database {
  if (g.__fahmDb) return g.__fahmDb;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local (see README) and run `npm run migrate`.");
  }
  // cached on globalThis so dev hot-reload doesn't leak connection pools
  return (g.__fahmDb = createPgDatabase(url));
}
