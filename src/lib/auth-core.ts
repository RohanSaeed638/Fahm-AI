import crypto from "node:crypto";
import { mutate, readDB, uid, now } from "./store";
import type { Role, User } from "./types";

const hashPw = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 64).toString("hex");

export function createUser(input: { email: string; name: string; password: string; role: Role }): User | "exists" {
  return mutate((db) => {
    const email = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) return "exists" as const;
    const salt = crypto.randomBytes(16).toString("hex");
    const user: User = { id: uid(), email, name: input.name.trim(), role: input.role, salt, hash: hashPw(input.password, salt), createdAt: now() };
    db.users.push(user);
    return user;
  });
}

export function verifyUser(email: string, password: string): User | null {
  const u = readDB().users.find((x) => x.email === email.trim().toLowerCase());
  if (!u) return null;
  const a = Buffer.from(hashPw(password, u.salt), "hex");
  const b = Buffer.from(u.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? u : null;
}
