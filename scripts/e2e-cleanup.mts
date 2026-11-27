// Removes ONLY the throwaway accounts created by scripts/e2e.mjs (emails ending in @t.test) and their data.
import "./env";
import { database } from "../src/lib/db";

const db = database();
const users = await db.query("DELETE FROM users WHERE email LIKE '%@t.test' RETURNING id"); // cascades to sessions, attempts, classes, ...
const audit = await db.query("DELETE FROM audit_log WHERE actor_id IS NULL RETURNING id"); // rows orphaned by the deletes above
console.log(`Removed ${users.rows.length} test user(s) and ${audit.rows.length} orphaned audit row(s).`);
process.exit(0);
