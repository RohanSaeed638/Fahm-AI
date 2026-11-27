// Usage: npm run make-admin -- someone@example.com
import "./env";
import { setUserRole } from "../src/lib/store";

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error("Usage: npm run make-admin -- <email>");
const ok = await setUserRole(email, "admin");
console.log(ok ? `${email} is now an admin.` : "No user with that email — register first.");
process.exit(0);
