import fs from "node:fs";
import path from "node:path";
import { schemaName, type Database } from "./db";

/** Applies every migrations/*.sql not yet recorded in schema_migrations, each in its own transaction. */
export async function migrate(db: Database, dir = path.join(process.cwd(), "migrations")): Promise<string[]> {
  const schema = schemaName();
  await db.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
  await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await db.query<{ version: string }>("SELECT version FROM schema_migrations")).rows.map((r) => r.version));
  const applied: string[] = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await db.tx(async (q) => {
      await q.query(sql);
      await q.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
    });
    applied.push(file);
  }
  return applied;
}
