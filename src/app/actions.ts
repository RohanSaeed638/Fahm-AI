"use server";

import { redirect } from "next/navigation";
import { createUser, endSession, requireRole, startSession, verifyUser } from "@/lib/auth";
import { mutate, now, uid } from "@/lib/store";
import { recordAttempt } from "@/lib/engine/learner";
import { questionById, concepts } from "@/lib/curriculum";
import { getProvider, tutorContext } from "@/lib/ai/tutor";
import type { Confidence, Role } from "@/lib/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function register(_: unknown, f: FormData) {
  const role = str(f, "role") === "instructor" ? "instructor" : "student"; // admin accounts are provisioned out-of-band
  const password = str(f, "password");
  if (!str(f, "name") || !str(f, "email").includes("@")) return { error: "Enter your name and a valid email." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  const u = createUser({ email: str(f, "email"), name: str(f, "name"), password, role: role as Role });
  if (u === "exists") return { error: "An account with that email already exists." };
  await startSession(u.id);
  redirect(u.role === "student" ? "/student/onboarding" : "/instructor");
}

export async function login(_: unknown, f: FormData) {
  const u = verifyUser(str(f, "email"), str(f, "password"));
  if (!u) return { error: "Incorrect email or password." };
  await startSession(u.id);
  redirect(u.role === "student" ? "/student" : "/instructor");
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function saveOnboarding(f: FormData) {
  const u = await requireRole("student");
  mutate((db) => {
    const me = db.users.find((x) => x.id === u.id)!;
    me.profile = {
      level: str(f, "level"), goal: str(f, "goal"), priorKnowledge: str(f, "priorKnowledge"),
      minutesPerDay: Math.min(480, Math.max(5, Number(f.get("minutes")) || 30)), language: str(f, "language") || "English",
    };
  });
  redirect("/student/diagnostic");
}

export async function submitAnswer(f: FormData) {
  const u = await requireRole("student");
  const q = questionById(str(f, "questionId"));
  const optionId = str(f, "optionId");
  if (!q || !q.options.some((o) => o.id === optionId)) redirect("/student");
  const confidence = (["guess", "unsure", "sure", "unclear"].includes(str(f, "confidence")) ? str(f, "confidence") : "unsure") as Confidence;
  const context = str(f, "context") === "diagnostic" ? "diagnostic" : "practice";
  const attemptId = mutate((db) => {
    // Diagnostic answers are accepted once per concept
    if (context === "diagnostic" && db.attempts.some((a) => a.userId === u.id && a.context === "diagnostic" && a.conceptId === q.conceptId)) return null;
    return recordAttempt(db, { userId: u.id, questionId: q.id, optionId, confidence, usedHint: f.get("usedHint") === "1", context }).attempt.id;
  });
  redirect(context === "diagnostic" ? "/student/diagnostic" : `/student/practice?feedback=${attemptId ?? ""}`);
}

export async function showExplanation(f: FormData) {
  const u = await requireRole("student");
  const conceptId = str(f, "conceptId");
  const variant = str(f, "variant") as "simple" | "stepByStep" | "analogy";
  if (!concepts.some((c) => c.id === conceptId) || !["simple", "stepByStep", "analogy"].includes(variant)) redirect("/student");
  mutate((db) => {
    // Always append (history), so "explained after the last mistake" can be detected.
    db.explanationsShown.push({ userId: u.id, conceptId, variant, at: now() });
  });
  redirect(str(f, "next") === "practice" ? "/student/practice" : `/student/lesson/${conceptId}?variant=${variant}`);
}

export async function joinClass(_: unknown, f: FormData) {
  const u = await requireRole("student");
  const code = str(f, "code").toUpperCase();
  const res = mutate((db) => {
    const c = db.classes.find((x) => x.code === code);
    if (!c) return "Class code not found.";
    if (!c.studentIds.includes(u.id)) c.studentIds.push(u.id);
    return "Joined " + c.name + ".";
  });
  return { message: res };
}

export async function correctProfile(f: FormData) {
  const u = await requireRole("student");
  // Learners can dismiss a misconception label they disagree with; it is kept as history, not deleted.
  const id = str(f, "misconceptionId");
  mutate((db) => {
    const m = db.misconceptions.find((x) => x.userId === u.id && x.misconceptionId === id);
    if (m) {
      m.status = "resolved_provisionally";
      m.correctStreak = Math.max(m.correctStreak, 2);
      db.audit.push({ id: uid(), actorId: u.id, action: "learner_disputed_misconception", detail: id, at: now() });
    }
  });
  redirect("/student/misconceptions");
}

export async function askTutor(_: unknown, f: FormData) {
  const u = await requireRole("student");
  const question = str(f, "question").slice(0, 800);
  const conceptId = str(f, "conceptId") || undefined;
  if (!question) return { error: "Type a question first." };
  const provider = getProvider();
  const { readDB } = await import("@/lib/store");
  const system = tutorContext(readDB(), u.id, conceptId);
  let answer: string;
  try {
    answer = await provider.complete(system, `${conceptId ? `CONCEPT_ID=${conceptId}\n` : ""}${question}`);
  } catch {
    answer = "The tutor is temporarily unavailable. Try the lesson page for this concept in the meantime.";
  }
  mutate((db) => {
    db.tutorMessages.push({ id: uid(), userId: u.id, conceptId, question, answer, provider: provider.name, at: now() });
  });
  return { answer, provider: provider.name };
}

/* ---------- Instructor ---------- */

export async function createClass(f: FormData) {
  const u = await requireRole("instructor");
  const name = str(f, "name") || "My class";
  const id = mutate((db) => {
    const id = uid();
    db.classes.push({ id, name, code: Math.random().toString(36).slice(2, 8).toUpperCase(), instructorId: u.id, studentIds: [], createdAt: now() });
    db.audit.push({ id: uid(), actorId: u.id, action: "class_created", detail: name, at: now() });
    return id;
  });
  redirect(`/instructor/class/${id}`);
}

export async function assignPractice(f: FormData) {
  const u = await requireRole("instructor");
  const classId = str(f, "classId");
  const conceptId = str(f, "conceptId");
  const studentId = str(f, "studentId") || undefined;
  mutate((db) => {
    const cls = db.classes.find((c) => c.id === classId && c.instructorId === u.id); // authorization: own class only
    if (!cls || !concepts.some((c) => c.id === conceptId)) return;
    if (studentId && !cls.studentIds.includes(studentId)) return;
    db.assignments.push({ id: uid(), classId, studentId, conceptId, note: str(f, "note").slice(0, 300), createdBy: u.id, at: now() });
    db.audit.push({ id: uid(), actorId: u.id, action: "practice_assigned", detail: `${conceptId} → ${studentId ?? "class " + cls.name}`, at: now() });
  });
  redirect(`/instructor/class/${classId}`);
}
