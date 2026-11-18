// Usage: npm run make-admin -- someone@example.com
import { mutate } from "../src/lib/store";

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error("Usage: npm run make-admin -- <email>");
const ok = mutate((db) => {
  const u = db.users.find((x) => x.email === email);
  if (u) u.role = "admin";
  return !!u;
});
console.log(ok ? `${email} is now an admin.` : "No user with that email — register first.");
