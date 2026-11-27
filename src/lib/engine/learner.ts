import type { Attempt, Confidence, ConceptState, DB, LearnerMisconception } from "../types";
import { conceptById } from "../curriculum";
import { findQuestion } from "./bank";
import { uid, now } from "../ids";
import { grade, misconceptionIdsOf } from "../grading";

/* ---------- Knowledge tracing (Bayesian Knowledge Tracing) ---------- */

export const BKT = { init: 0.3, learn: 0.15, slip: 0.1, guess: 0.25 };

export function bktUpdate(p: number, correct: boolean, o: { guessed?: boolean; hinted?: boolean }) {
  // A flagged guess or a hint makes a correct answer weaker evidence of mastery.
  const guess = o.guessed ? 0.6 : o.hinted ? 0.45 : BKT.guess;
  const s = BKT.slip;
  const post = correct
    ? (p * (1 - s)) / (p * (1 - s) + (1 - p) * guess)
    : (p * s) / (p * s + (1 - p) * (1 - guess));
  return post + (1 - post) * BKT.learn;
}

/** Knowledge decays: effective mastery drifts toward a floor with time since last practice. */
export function effectiveP(state: ConceptState | undefined, at = new Date()) {
  if (!state) return BKT.init;
  const days = (at.getTime() - new Date(state.lastAt).getTime()) / 86_400_000;
  const floor = 0.25;
  return state.p > floor ? floor + (state.p - floor) * Math.exp(-days / 45) : state.p;
}

export const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

export type MasteryStatus =
  | "not_assessed" | "not_started" | "learning" | "developing" | "proficient" | "needs_revision";

export function statusOf(state: ConceptState | undefined, at = new Date()): MasteryStatus {
  if (!state) return "not_assessed";
  if (state.attempts === 0) return "not_started";
  const p = effectiveP(state, at);
  if (state.lastMasteredAt && p < 0.6) return "needs_revision";
  if (p >= 0.85 && state.attempts >= 2) return "proficient";
  if (p >= 0.6) return "developing";
  return "learning";
}

/** 0..1 — how much evidence backs the estimate. */
export const estimateConfidence = (s?: ConceptState) => (s ? Math.min(1, s.attempts / 5) : 0);

export const statusLabel: Record<MasteryStatus, string> = {
  not_assessed: "Not assessed", not_started: "Not started", learning: "Learning",
  developing: "Developing", proficient: "Proficient", needs_revision: "Needs revision",
};

/* ---------- Recording evidence ---------- */

export const ACTIVE_MISCONCEPTION = ["suspected", "under_investigation", "confirmed", "reappeared", "addressed"] as const;

export interface AttemptResult {
  attempt: Attempt;
  correct: boolean;
  misconceptionId?: string;
  misconceptionStatus?: string;
}

/**
 * Applies one answer: appends immutable evidence, updates the BKT estimate and the
 * misconception lifecycle. Mutates the db passed in (call inside store.mutate).
 */
export function recordAttempt(
  db: DB,
  a: { userId: string; questionId: string; response: string; confidence: Confidence; usedHint: boolean; context: "diagnostic" | "practice" },
): AttemptResult {
  const q = findQuestion(db, a.questionId);
  if (!q) throw new Error("Unknown question");
  const g = grade(q, a.response);
  if (!g.valid) throw new Error("Uninterpretable response"); // callers validate first
  const correct = g.correct;
  const t = now();
  let st = db.conceptStates.find((s) => s.userId === a.userId && s.conceptId === q.conceptId);
  if (!st) {
    st = { userId: a.userId, conceptId: q.conceptId, p: BKT.init, attempts: 0, correct: 0, incorrect: 0, lastAt: t };
    db.conceptStates.push(st);
  }
  const pBefore = st.p;
  const unclear = a.confidence === "unclear"; // "I didn't understand the question" — not mastery evidence
  if (!unclear) {
    st.p = bktUpdate(st.p, correct, { guessed: a.confidence === "guess", hinted: a.usedHint });
    st.attempts++;
    if (correct) st.correct++;
    else st.incorrect++;
    st.lastAt = t;
    if (st.p >= 0.85 && st.attempts >= 2 && correct) st.lastMasteredAt = t;
  }
  const attempt: Attempt = {
    id: uid(), userId: a.userId, questionId: q.id, conceptId: q.conceptId, optionId: q.kind === "mcq" ? a.response : "", response: a.response.slice(0, 200), correct,
    confidence: a.confidence, usedHint: a.usedHint, context: a.context, at: t, pBefore, pAfter: st.p,
  };
  db.attempts.push(attempt);

  const result: AttemptResult = { attempt, correct };
  if (unclear) return result;

  const find = (id: string) => db.misconceptions.find((m) => m.userId === a.userId && m.misconceptionId === id);

  if (!correct && g.misconceptionId) {
    let m = find(g.misconceptionId);
    if (!m) {
      m = { userId: a.userId, misconceptionId: g.misconceptionId, status: "suspected", evidence: [], count: 0, correctStreak: 0, firstAt: t, lastAt: t };
      db.misconceptions.push(m);
    }
    const wasResolved = m.status === "resolved_provisionally";
    m.count++;
    m.evidence.push(attempt.id);
    m.lastAt = t;
    m.correctStreak = 0;
    // Never label from one response: a single error is only "suspected" (or under investigation if made confidently).
    m.status = wasResolved ? "reappeared" : m.count >= 2 ? "confirmed" : a.confidence === "sure" ? "under_investigation" : "suspected";
    result.misconceptionId = m.misconceptionId;
    result.misconceptionStatus = m.status;
  } else if (correct && a.confidence !== "guess") {
    // A correct answer on a question that exposes the misconception is evidence it is being resolved.
    for (const id of misconceptionIdsOf(q)) {
      const m = find(id);
      if (!m || m.status === "resolved_provisionally") continue;
      m.correctStreak++;
      m.lastAt = t;
      m.status = m.correctStreak >= 2 ? "resolved_provisionally" : "addressed";
      result.misconceptionId = id;
      result.misconceptionStatus = m.status;
    }
  }
  return result;
}

export const statesFor = (db: DB, userId: string) => db.conceptStates.filter((s) => s.userId === userId);
export const stateMap = (db: DB, userId: string) =>
  new Map(statesFor(db, userId).map((s) => [s.conceptId, s] as const));
export const activeMisconceptions = (db: DB, userId: string): LearnerMisconception[] =>
  db.misconceptions.filter((m) => m.userId === userId && (ACTIVE_MISCONCEPTION as readonly string[]).includes(m.status));

/* ---------- Diagnostic ---------- */

export interface DiagnosticFinding {
  conceptId: string;
  conceptName: string;
  outcome: "demonstrated" | "possible_guess" | "possible_misconception" | "knowledge_gap" | "unclear_question";
  note: string;
}

export function diagnosticFindings(db: DB, userId: string): DiagnosticFinding[] {
  return db.attempts
    .filter((a) => a.userId === userId && a.context === "diagnostic")
    .map((a) => {
      const q = findQuestion(db, a.questionId);
      if (!q) return { conceptId: a.conceptId, conceptName: conceptById(a.conceptId).name, outcome: "knowledge_gap" as const, note: "Question no longer available." };
      const name = conceptById(a.conceptId).name;
      const matched = grade(q, a.response ?? a.optionId); // older records only have optionId
      let outcome: DiagnosticFinding["outcome"];
      let note: string;
      if (a.confidence === "unclear") {
        outcome = "unclear_question"; note = "You flagged the question as unclear — no conclusion drawn.";
      } else if (a.correct && a.confidence === "guess") {
        outcome = "possible_guess"; note = "Correct, but you marked it as a guess — treated as weak evidence.";
      } else if (a.correct) {
        outcome = "demonstrated"; note = "Correct. One question is preliminary evidence; practice will confirm it.";
      } else if (matched.misconceptionId) {
        outcome = "possible_misconception"; note = "Your answer matches a common pattern. More evidence is needed before we are sure.";
      } else {
        outcome = "knowledge_gap"; note = a.confidence === "sure" ? "Incorrect despite confidence — worth reviewing (could also be a slip)." : "Incorrect — likely a gap to work on.";
      }
      return { conceptId: a.conceptId, conceptName: name, outcome, note };
    });
}
