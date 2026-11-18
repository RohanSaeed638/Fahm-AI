import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { mutate, readDB, now } from "./store";
import type { Role, User } from "./types";

const COOKIE = "fahm_session";

export { createUser, verifyUser } from "./auth-core";

export async function startSession(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  mutate((db) => void db.sessions.push({ token, userId, createdAt: now() }));
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14 });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) mutate((db) => void (db.sessions = db.sessions.filter((s) => s.token !== token)));
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = readDB();
  const s = db.sessions.find((x) => x.token === token);
  return s ? (db.users.find((u) => u.id === s.userId) ?? null) : null;
}

/** Server-side authorization gate. Students only ever receive their own id from here. */
export async function requireRole(...roles: Role[]): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (!roles.includes(u.role)) redirect(u.role === "student" ? "/student" : "/instructor");
  return u;
}
