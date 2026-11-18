import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { DB } from "./types";

// MVP persistence: a JSON file behind a tiny repository seam.
// Swap this module for PostgreSQL/SQLAlchemy-backed storage later without touching the engine.
const FILE = process.env.FAHM_DB_FILE ?? path.join(process.cwd(), ".data", "db.json");

const empty = (): DB => ({
  users: [], sessions: [], conceptStates: [], attempts: [], misconceptions: [],
  classes: [], assignments: [], explanationsShown: [], tutorMessages: [], audit: [],
});

export function readDB(): DB {
  try {
    return { ...empty(), ...JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ FILE, "utf8")) };
  } catch {
    return empty();
  }
}

function writeDB(db: DB) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

/** Read-modify-write. Synchronous, so mutations are serialized within the process. */
export function mutate<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const result = fn(db);
  writeDB(db);
  return result;
}

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
