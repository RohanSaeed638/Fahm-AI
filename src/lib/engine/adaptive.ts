import type { DB, Question } from "../types";
import { conceptById, misconceptionById, questions, topoOrder, concepts } from "../curriculum";
import { misconceptionIdsOf } from "../grading";
import { bank } from "./bank";
import { activeMisconceptions, effectiveP, statusOf, stateMap } from "./learner";

export interface Recommendation {
  kind: "practice" | "reteach" | "complete";
  conceptId?: string;
  question?: Question;
  /** Transparency: what, why, evidence, goal, what happens next */
  title: string;
  why: string;
  evidence: string[];
  goal: string;
  next: string;
}

/** The diagnostic: one mid-difficulty question per concept, in prerequisite order. */
export function diagnosticQueue(): Question[] {
  return topoOrder().map((c) => {
    const qs = questions.filter((q) => q.conceptId === c.id && q.kind === "mcq"); // diagnostic stays quick: multiple choice only
    return qs.find((q) => q.difficulty === 2) ?? qs[0];
  });
}

export function nextDiagnosticQuestion(db: DB, userId: string): Question | undefined {
  const done = new Set(db.attempts.filter((a) => a.userId === userId && a.context === "diagnostic").map((a) => a.conceptId));
  return diagnosticQueue().find((q) => !done.has(q.conceptId));
}

export const diagnosticDone = (db: DB, userId: string) => !nextDiagnosticQuestion(db, userId);
export const hasDiagnostic = (db: DB, userId: string) =>
  db.attempts.some((a) => a.userId === userId && a.context === "diagnostic");

function pickQuestion(db: DB, userId: string, conceptId: string, targetDifficulty: number, onlyIds?: string[]): Question | undefined {
  const mine = db.attempts.filter((a) => a.userId === userId).sort((a, b) => a.at.localeCompare(b.at));
  const last = mine[mine.length - 1]?.questionId;
  const counts = new Map<string, number>();
  mine.forEach((a) => counts.set(a.questionId, (counts.get(a.questionId) ?? 0) + 1));
  let pool = bank(db).filter((q) => q.conceptId === conceptId && (!onlyIds || onlyIds.includes(q.id)));
  if (pool.length > 1) pool = pool.filter((q) => q.id !== last); // never repeat the same item back-to-back
  // Lower is better: unseen items, closest difficulty; at high mastery prefer producing an answer over recognising one.
  const score = (x: Question) =>
    (counts.get(x.id) ?? 0) * 10 + Math.abs(x.difficulty - targetDifficulty) - (targetDifficulty === 3 && x.kind !== "mcq" ? 0.5 : 0);
  return pool.sort(
    (a, b) =>
      score(a) - score(b),
  )[0];
}

const difficultyFor = (p: number) => (p < 0.4 ? 1 : p < 0.75 ? 2 : 3);
const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Transparent, rule-based selection of the next intervention (PRD §6, §11.3-D).
 * Priority: instructor assignment → active misconception → weak prerequisite → path order/revision.
 */
export function recommend(db: DB, userId: string): Recommendation {
  const states = stateMap(db, userId);
  const eff = (id: string) => effectiveP(states.get(id));

  // 1. Instructor assignments (instructors stay in control)
  const classIds = db.classes.filter((c) => c.studentIds.includes(userId)).map((c) => c.id);
  const pending = db.assignments
    .filter((a) => classIds.includes(a.classId) && (!a.studentId || a.studentId === userId))
    .filter((a) => db.attempts.filter((t) => t.userId === userId && t.conceptId === a.conceptId && t.at > a.at).length < 2)
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  if (pending) {
    const q = pickQuestion(db, userId, pending.conceptId, difficultyFor(eff(pending.conceptId)));
    if (q) {
      const c = conceptById(pending.conceptId);
      return {
        kind: "practice", conceptId: c.id, question: q,
        title: `Practice assigned by your instructor: ${c.name}`,
        why: `Your instructor assigned extra practice${pending.note ? `: “${pending.note}”` : "."}`,
        evidence: ["Instructor assignment"], goal: `Answer 2 questions on ${c.name}.`, next: "Then Fahm continues your personalised path.",
      };
    }
  }

  // 2. Active misconceptions
  const active = activeMisconceptions(db, userId).sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
  const mc = active.find((m) => m.status !== "addressed") ?? active[0];
  if (mc) {
    const def = misconceptionById(mc.misconceptionId);
    const targeting = bank(db).filter((q) => misconceptionIdsOf(q).includes(mc.misconceptionId)).map((q) => q.id);
    // Re-teach once per failure streak: only if no new explanation has been viewed since the latest mistake.
    const shownForConcept = db.explanationsShown.filter((e) => e.userId === userId && e.conceptId === def.conceptId);
    const explainedSince = shownForConcept.some((e) => e.at > mc.lastAt);
    // Once every explanation style has been tried, stop re-teaching; the instructor is flagged instead (see analytics).
    const stylesLeft = new Set(shownForConcept.map((e) => e.variant)).size < 3;
    if (mc.count >= 3 && mc.correctStreak === 0 && !explainedSince && stylesLeft) {
      return {
        kind: "reteach", conceptId: def.conceptId,
        title: `Try a different explanation of ${conceptById(def.conceptId).name}`,
        why: `The same mistake (“${def.name}”) has appeared ${mc.count} times, so more of the same practice is unlikely to help.`,
        evidence: [`${mc.count} matching incorrect answers`], goal: "Understand the idea through a new explanation style.",
        next: "Fahm will then re-check with a fresh question.",
      };
    }
    const q = pickQuestion(db, userId, def.conceptId, 2, targeting);
    if (q) {
      return {
        kind: "practice", conceptId: def.conceptId, question: q,
        title: `Check understanding: ${def.name}`,
        why: mc.status === "addressed"
          ? "Your last answer on this idea was correct. One more correct answer will provisionally resolve it."
          : `Your answers suggest a possible misconception: “${def.description}” (${mc.status.replace("_", " ")}).`,
        evidence: [`${mc.count} related incorrect answer(s)`, `Status: ${mc.status.replace(/_/g, " ")}`],
        goal: "Show you can distinguish the correct idea from the common mix-up.",
        next: "Your mastery estimate and misconception status update after this answer.",
      };
    }
  }

  // 3. Path order: first concept not yet proficient
  const order = topoOrder();
  const target = order.find((c) => statusOf(states.get(c.id)) !== "proficient");
  if (!target) {
    return {
      kind: "complete", title: "You have demonstrated proficiency in every concept",
      why: "All concepts are currently proficient.", evidence: [`${concepts.length} of ${concepts.length} proficient`],
      goal: "Keep knowledge fresh.", next: "Fahm will schedule revision when your estimates begin to decay.",
    };
  }

  const s = states.get(target.id);
  const st = statusOf(s);

  // 3a. Struggling on the target and a prerequisite is only shaky → support the prerequisite first
  if (s && s.attempts >= 2 && eff(target.id) < 0.4) {
    const weak = target.prerequisites
      .map((id) => ({ id, p: eff(id) }))
      .filter((x) => x.p < 0.75)
      .sort((a, b) => a.p - b.p)[0];
    if (weak) {
      const q = pickQuestion(db, userId, weak.id, difficultyFor(weak.p));
      if (q) {
        const pre = conceptById(weak.id);
        return {
          kind: "practice", conceptId: weak.id, question: q,
          title: `Strengthen a prerequisite: ${pre.name}`,
          why: `You are finding ${target.name} difficult (${pct(eff(target.id))} estimated mastery) and ${pre.name} is only at ${pct(weak.p)}. Fixing the foundation first usually works better.`,
          evidence: [`${target.name}: ${s.correct} correct / ${s.incorrect} incorrect`, `${pre.name}: ${pct(weak.p)} mastery`],
          goal: `Reach proficiency in ${pre.name}.`, next: `Then you return to ${target.name}.`,
        };
      }
    }
  }

  const p = eff(target.id);
  const q = pickQuestion(db, userId, target.id, difficultyFor(p));
  const why =
    st === "needs_revision"
      ? `You previously showed proficiency in ${target.name}, but your estimate has dropped to ${pct(p)} since you last practised it.`
      : st === "not_assessed" || st === "not_started"
        ? `${target.name} is the next concept on your path${target.prerequisites.length ? ", and its prerequisites are in place" : ""}.`
        : `${target.name} is at ${pct(p)} estimated mastery; a couple more correct answers would make it proficient.`;
  return {
    kind: "practice", conceptId: target.id, question: q,
    title: st === "needs_revision" ? `Revise: ${target.name}` : `Practice: ${target.name}`,
    why,
    evidence: s ? [`${s.correct} correct / ${s.incorrect} incorrect so far`, `Estimated mastery ${pct(p)}`] : ["No evidence yet"],
    goal: `Reach proficiency in ${target.name} (≥85% with at least 2 attempts).`,
    next: "Fahm adjusts difficulty based on how you do.",
  };
}
