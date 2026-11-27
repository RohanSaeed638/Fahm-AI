import type { Question } from "./types";

export interface Grade {
  /** false when the response could not be interpreted (e.g. non-numeric) */
  valid: boolean;
  correct: boolean;
  misconceptionId?: string;
}

/** Lowercase, trim, drop surrounding quotes/trailing punctuation, collapse whitespace. */
export function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/^["'`]+|["'`.,;!]+$/g, "").replace(/["'`]+$/g, "").replace(/\s+/g, " ");
}

/** Every misconception a question can expose (distractors and answer patterns). */
export function misconceptionIdsOf(q: Question): string[] {
  const ids = [
    ...q.options.map((o) => o.misconceptionId),
    ...(q.patterns ?? []).map((p) => p.misconceptionId),
  ].filter(Boolean) as string[];
  return [...new Set(ids)];
}

/** A representative response for tests/seeding: the correct one, or a wrong one (misconception-bearing when possible). */
export function exampleResponse(q: Question, right: boolean): string {
  if (right) return q.kind === "mcq" ? q.correctId : q.kind === "numeric" ? String(q.numeric!.answer) : q.accepted![0];
  if (q.kind === "mcq") {
    return (q.options.find((o) => o.misconceptionId) ?? q.options.find((o) => o.id !== q.correctId)!).id;
  }
  const p = q.patterns?.[0];
  if (p) return p.match.replace(/^\^|\$$/g, "");
  return q.kind === "numeric" ? String(q.numeric!.answer + 1000) : "no idea";
}

/**
 * Deterministic grading — objective checks only. LLM output is never used to decide correctness.
 * `response` is the chosen option id for mcq, otherwise the learner's text.
 */
export function grade(q: Question, response: string): Grade {
  if (q.kind === "mcq") {
    const opt = q.options.find((o) => o.id === response);
    if (!opt) return { valid: false, correct: false };
    return { valid: true, correct: opt.id === q.correctId, misconceptionId: opt.id === q.correctId ? undefined : opt.misconceptionId };
  }

  const text = normalize(response);
  if (!text) return { valid: false, correct: false };

  let correct = false;
  if (q.kind === "numeric") {
    const n = Number(text);
    if (!Number.isFinite(n)) return { valid: false, correct: false };
    const spec = q.numeric!;
    correct = Math.abs(n - spec.answer) <= spec.tolerance;
  } else {
    correct = (q.accepted ?? []).some((a) => normalize(a) === text);
  }
  if (correct) return { valid: true, correct: true };

  const hit = (q.patterns ?? []).find((p) => new RegExp(p.match).test(text));
  return { valid: true, correct: false, misconceptionId: hit?.misconceptionId };
}

/** Exact-match pattern for a literal wrong answer (anchored, regex-escaped, normalised like learner input). */
export function literalPattern(text: string): string {
  return "^" + normalize(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";
}
