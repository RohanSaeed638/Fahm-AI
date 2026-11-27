import "./env";
import { database } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";

const applied = await migrate(database());
console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
process.exit(0);
