import crypto from "node:crypto";
import { findUserByEmail, insertUser, uid, now } from "./store";
import type { Role, User } from "./types";

const hashPw = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 64).toString("hex");

export async function createUser(input: { email: string; name: string; password: string; role: Role }): Promise<User | "exists"> {
  const salt = crypto.randomBytes(16).toString("hex");
  const user: User = {
    id: uid(), email: input.email.trim().toLowerCase(), name: input.name.trim(), role: input.role,
    salt, hash: hashPw(input.password, salt), createdAt: now(),
  };
  return (await insertUser(user)) ?? "exists";
}

export async function verifyUser(email: string, password: string): Promise<User | null> {
  const u = await findUserByEmail(email);
  if (!u) return null;
  const a = Buffer.from(hashPw(password, u.salt), "hex");
  const b = Buffer.from(u.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? u : null;
}
