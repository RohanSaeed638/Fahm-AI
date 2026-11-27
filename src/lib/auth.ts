import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { deleteSession, insertSession, userBySession } from "./store";
import type { Role, User } from "./types";

export { createUser, verifyUser } from "./auth-core";

const COOKIE = "fahm_session";

export async function startSession(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  await insertSession(token, userId);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14 });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(token);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? userBySession(token) : null;
}

/** Server-side authorization gate. Students only ever receive their own id from here. */
export async function requireRole(...roles: Role[]): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (!roles.includes(u.role)) redirect(u.role === "student" ? "/student" : u.role === "admin" ? "/admin" : "/instructor");
  return u;
}
