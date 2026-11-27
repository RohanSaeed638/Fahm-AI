import type { DB, Question } from "../types";
import { questions } from "../curriculum";

/** The questions a learner/class view can use: built-in items plus published instructor-authored items. */
export function bank(db: DB): Question[] {
  const authored = db.authored.filter((a) => a.status === "published").map((a) => a.question);
  return authored.length ? [...questions, ...authored] : questions;
}

/** Looks up any question (built-in, or authored in any status — needed to render history and feedback). */
export function findQuestion(db: DB, id: string): Question | undefined {
  return questions.find((q) => q.id === id) ?? db.authored.find((a) => a.question.id === id)?.question;
}
