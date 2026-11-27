"use server";

import { redirect } from "next/navigation";
import { createUser, endSession, requireRole, startSession, verifyUser } from "@/lib/auth";
import {
  addAudit, countAudit, createAssignment, createClass as insertClass, deleteAuthoredDraft, joinClassByCode, loadClassDB, loadStudentDB, mutateStudent, now,
  saveAuthoredQuestion, setAuthoredStatus, setUserProfile, uid,
} from "@/lib/store";
import { recordAttempt } from "@/lib/engine/learner";
import { concepts } from "@/lib/curriculum";
import { bank, findQuestion } from "@/lib/engine/bank";
import { validateQuestion } from "@/lib/validation";
import { grade, normalize } from "@/lib/grading";
import { getGenerationProvider, getProvider, tutorContext } from "@/lib/ai/tutor";
import { generateQuestions } from "@/lib/ai/questions";
import type { AuthoredStatus, Confidence, Question, Role } from "@/lib/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const home = (role: Role) => (role === "student" ? "/student" : role === "admin" ? "/admin" : "/instructor");

export async function register(_: unknown, f: FormData) {
  const role = str(f, "role") === "instructor" ? "instructor" : "student"; // admin accounts are provisioned out-of-band
  const password = str(f, "password");
  if (!str(f, "name") || !str(f, "email").includes("@")) return { error: "Enter your name and a valid email." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  const u = await createUser({ email: str(f, "email"), name: str(f, "name"), password, role: role as Role });
  if (u === "exists") return { error: "An account with that email already exists." };
  await startSession(u.id);
  redirect(u.role === "student" ? "/student/onboarding" : "/instructor");
}

export async function login(_: unknown, f: FormData) {
  const u = await verifyUser(str(f, "email"), str(f, "password"));
  if (!u) return { error: "Incorrect email or password." };
  await startSession(u.id);
  redirect(home(u.role));
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function saveOnboarding(f: FormData) {
  const u = await requireRole("student");
  await setUserProfile(u.id, {
    level: str(f, "level"), goal: str(f, "goal"), priorKnowledge: str(f, "priorKnowledge"),
    minutesPerDay: Math.min(480, Math.max(5, Number(f.get("minutes")) || 30)), language: str(f, "language") || "English",
  });
  redirect("/student/diagnostic");
}

export async function submitAnswer(f: FormData) {
  const u = await requireRole("student");
  const questionId = str(f, "questionId");
  const confidence = (["guess", "unsure", "sure", "unclear"].includes(str(f, "confidence")) ? str(f, "confidence") : "unsure") as Confidence;
  const context = str(f, "context") === "diagnostic" ? "diagnostic" : "practice";
  const outcome = await mutateStudent(u.id, (db) => {
    const q = findQuestion(db, questionId);
    // only questions currently available to this learner (built-in, or published in one of their classes)
    if (!q || !bank(db).some((x) => x.id === q.id)) return { status: "missing" as const };
    const response = (q.kind === "mcq" ? str(f, "optionId") : str(f, "response")).slice(0, 200);
    if (!grade(q, response).valid) return { status: "invalid" as const };
    // Diagnostic answers are accepted once per concept
    if (context === "diagnostic" && db.attempts.some((a) => a.userId === u.id && a.context === "diagnostic" && a.conceptId === q.conceptId)) {
      return { status: "ok" as const, attemptId: null };
    }
    const r = recordAttempt(db, { userId: u.id, questionId: q.id, response, confidence, usedHint: f.get("usedHint") === "1", context });
    return { status: "ok" as const, attemptId: r.attempt.id };
  });
  if (outcome.status === "missing") redirect("/student/practice");
  if (outcome.status === "invalid") redirect(context === "diagnostic" ? "/student/diagnostic" : "/student/practice?invalid=1");
  redirect(context === "diagnostic" ? "/student/diagnostic" : `/student/practice?feedback=${outcome.attemptId ?? ""}`);
}

export async function showExplanation(f: FormData) {
  const u = await requireRole("student");
  const conceptId = str(f, "conceptId");
  const variant = str(f, "variant") as "simple" | "stepByStep" | "analogy";
  if (!concepts.some((c) => c.id === conceptId) || !["simple", "stepByStep", "analogy"].includes(variant)) redirect("/student");
  await mutateStudent(u.id, (db) => {
    // Always append (history), so "explained after the last mistake" can be detected.
    db.explanationsShown.push({ userId: u.id, conceptId, variant, at: now() });
  });
  redirect(str(f, "next") === "practice" ? "/student/practice" : `/student/lesson/${conceptId}?variant=${variant}`);
}

export async function joinClass(_: unknown, f: FormData) {
  const u = await requireRole("student");
  return { message: await joinClassByCode(u.id, str(f, "code").toUpperCase()) };
}

export async function correctProfile(f: FormData) {
  const u = await requireRole("student");
  // Learners can dismiss a misconception label they disagree with; it is kept as history, not deleted.
  const id = str(f, "misconceptionId");
  await mutateStudent(u.id, (db) => {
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
  const system = tutorContext(await loadStudentDB(u.id), u.id, conceptId);
  let answer: string;
  try {
    answer = await provider.complete(system, `${conceptId ? `CONCEPT_ID=${conceptId}\n` : ""}${question}`);
  } catch {
    answer = "The tutor is temporarily unavailable. Try the lesson page for this concept in the meantime.";
  }
  await mutateStudent(u.id, (db) => {
    db.tutorMessages.push({ id: uid(), userId: u.id, conceptId, question, answer, provider: provider.name, at: now() });
  });
  return { answer, provider: provider.name };
}

/* ---------- Instructor ---------- */

export async function createClass(f: FormData) {
  const u = await requireRole("instructor");
  const id = await insertClass(u.id, str(f, "name") || "My class");
  redirect(`/instructor/class/${id}`);
}

export async function assignPractice(f: FormData) {
  const u = await requireRole("instructor");
  const classId = str(f, "classId");
  const conceptId = str(f, "conceptId");
  if (concepts.some((c) => c.id === conceptId)) {
    // ownership of the class and enrolment of the target student are enforced inside the repository
    await createAssignment(u.id, { classId, conceptId, studentId: str(f, "studentId") || undefined, note: str(f, "note").slice(0, 300) });
  }
  redirect(`/instructor/class/${classId}`);
}

/* ---------- Instructor: question authoring ---------- */

const REGEX_SPECIAL = ".*+?^$" + "{}()|[]" + String.fromCharCode(92);
const escapeRegex = (x: string) => [...x].map((ch) => (REGEX_SPECIAL.includes(ch) ? String.fromCharCode(92) + ch : ch)).join("");

/** Turns the authoring form into a Question. Mirrors the shape of built-in items. */
function questionFromForm(f: FormData): Question {
  const kind = (["mcq", "short", "numeric"].includes(str(f, "kind")) ? str(f, "kind") : "mcq") as Question["kind"];
  const conceptId = str(f, "conceptId");
  const rules = [1, 2, 3]
    .map((i) => ({ text: str(f, `rule${i}`), mid: str(f, `ruleM${i}`) }))
    .filter((r) => r.text && r.mid)
    .map((r) => ({ match: `^${escapeRegex(normalize(r.text))}$`, misconceptionId: r.mid }));
  const base = {
    id: "pending", kind, conceptId, difficulty: Number(f.get("difficulty")) as 1 | 2 | 3,
    prompt: str(f, "prompt"), code: str(f, "code") || undefined, explanation: str(f, "explanation"), hint: str(f, "hint"),
    options: [] as Question["options"], correctId: "", answerText: "",
  };
  if (kind === "mcq") {
    const rows = [0, 1, 2, 3].map((i) => ({ i, text: str(f, `opt${i}`), mid: str(f, `optM${i}`) })).filter((r) => r.text);
    const options = rows.map((r, k) => ({ id: `o${k}`, text: r.text, misconceptionId: r.mid || undefined }));
    const correctRow = rows.findIndex((r) => String(r.i) === str(f, "correct"));
    return { ...base, options, correctId: correctRow >= 0 ? options[correctRow].id : "", answerText: correctRow >= 0 ? rows[correctRow].text : "" };
  }
  if (kind === "short") {
    const accepted = str(f, "accepted").split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean);
    return { ...base, accepted, answerText: accepted[0] ?? "", patterns: rules };
  }
  const rawAnswer = str(f, "numAnswer");
  const answer = rawAnswer === "" ? NaN : Number(rawAnswer); // Number("") is 0, which would silently accept a blank answer
  const tolerance = str(f, "tolerance") === "" ? 0 : Number(str(f, "tolerance"));
  return { ...base, numeric: { answer, tolerance }, answerText: Number.isFinite(answer) ? String(answer) : "", patterns: rules };
}

export interface AuthorState { errors?: string[]; warnings?: string[]; saved?: string }

export async function createQuestion(_: unknown, f: FormData): Promise<AuthorState> {
  const u = await requireRole("instructor");
  const classId = str(f, "classId");
  const db = await loadClassDB(classId, u.id); // null unless this instructor owns the class
  if (!db) return { errors: ["Class not found."] };
  const q = questionFromForm(f);
  const check = validateQuestion(q, [...bank(db), ...db.authored.map((a) => a.question)]);
  if (!check.ok) return { errors: check.errors, warnings: check.warnings };
  const status: AuthoredStatus = str(f, "intent") === "publish" ? "published" : "draft";
  const id = await saveAuthoredQuestion(u.id, classId, q, status);
  if (!id) return { errors: ["Could not save the question."] };
  redirect(`/instructor/class/${classId}/questions?saved=${status}`);
}

export async function changeQuestionStatus(f: FormData) {
  const u = await requireRole("instructor");
  const classId = str(f, "classId");
  const id = str(f, "id");
  const status = str(f, "status") as AuthoredStatus;
  if (!["draft", "published", "retired"].includes(status)) redirect(`/instructor/class/${classId}/questions`);
  const db = await loadClassDB(classId, u.id);
  const target = db?.authored.find((a) => a.id === id);
  if (!db || !target) redirect(`/instructor/class/${classId}/questions`);
  if (status === "published") {
    // re-validate against the current bank before it reaches learners
    const others = [...bank(db), ...db.authored.map((a) => a.question)].filter((x) => x.id !== id);
    const check = validateQuestion(target.question, others);
    if (!check.ok) redirect(`/instructor/class/${classId}/questions?error=${encodeURIComponent(check.errors[0])}`);
  }
  await setAuthoredStatus(u.id, id, status);
  redirect(`/instructor/class/${classId}/questions`);
}

export interface GenerateState {
  error?: string;
  saved?: number;
  rejected?: { index: number; prompt: string; reasons: string[] }[];
}

const GENERATION_LIMIT_PER_HOUR = 10;

/**
 * Asks the model for question drafts. The model only proposes: every draft is validated like a human-written one and
 * saved as a DRAFT labelled "AI" — a human has to review and publish it.
 */
export async function generateQuestionDrafts(_: unknown, f: FormData): Promise<GenerateState> {
  const u = await requireRole("instructor");
  const provider = getGenerationProvider();
  if (!provider) return { error: "AI generation isn't configured. Ask your administrator to set ANTHROPIC_API_KEY on the server." };

  const classId = str(f, "classId");
  const db = await loadClassDB(classId, u.id); // null unless this instructor owns the class
  if (!db) return { error: "Class not found." };

  const conceptId = str(f, "conceptId");
  if (!concepts.some((c) => c.id === conceptId)) return { error: "Choose a valid concept." };
  const kind = (["mcq", "short", "numeric"].includes(str(f, "kind")) ? str(f, "kind") : "mcq") as Question["kind"];
  const difficulty = ([1, 2, 3].includes(Number(f.get("difficulty"))) ? Number(f.get("difficulty")) : 2) as 1 | 2 | 3;
  const count = Math.max(1, Math.min(5, Math.floor(Number(f.get("count"))) || 1));

  if ((await countAudit(u.id, "question_ai_generated", 60)) >= GENERATION_LIMIT_PER_HOUR) {
    return { error: `Generation limit reached (${GENERATION_LIMIT_PER_HOUR} requests per hour). Please try again later.` };
  }
  // count the request up front so failed calls can't be used to dodge the limit
  await addAudit(u.id, "question_ai_generated", `${conceptId} · ${kind} · requested ${count}`);

  let result;
  try {
    result = await generateQuestions(provider, { conceptId, kind, difficulty, count, focus: str(f, "focus") }, [...bank(db), ...db.authored.map((a) => a.question)]);
  } catch {
    return { error: "The model's reply couldn't be used. Please try again." };
  }
  let saved = 0;
  for (const draft of result.drafts) if (await saveAuthoredQuestion(u.id, classId, draft, "draft")) saved++;
  return { saved, rejected: result.rejected };
}

export async function removeDraftQuestion(f: FormData) {
  const u = await requireRole("instructor");
  const classId = str(f, "classId");
  if (!(await loadClassDB(classId, u.id))) redirect("/instructor");
  await deleteAuthoredDraft(u.id, str(f, "id"));
  redirect(`/instructor/class/${classId}/questions`);
}
