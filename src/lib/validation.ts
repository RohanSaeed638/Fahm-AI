import type { Question } from "./types";
import { concepts, misconceptions } from "./curriculum";
import { exampleResponse, grade, normalize } from "./grading";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

const CATASTROPHIC = /\([^)]*[+*][^)]*\)[+*{]/; // nested quantifier, e.g. (a+)+

/**
 * Deterministic quality gate for any question before learners see it (human- or AI-authored).
 * `existing` is the rest of the bank, used for duplicate detection.
 */
export function validateQuestion(q: Question, existing: Question[] = []): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => errors.push(m);

  const concept = concepts.find((c) => c.id === q.conceptId);
  if (!concept) err("Choose a valid concept.");
  if (![1, 2, 3].includes(q.difficulty)) err("Difficulty must be 1, 2 or 3.");
  if (!q.prompt.trim()) err("The question needs a prompt.");
  if (q.prompt.length > 500) err("Prompt is too long (500 characters max).");
  if ((q.code ?? "").length > 1500) err("Code snippet is too long (1500 characters max).");
  if (q.explanation.trim().length < 10) err("Add an explanation (10+ characters) — learners see it after answering.");
  if (!q.hint.trim()) err("Add a hint.");
  if (q.answerText.trim() === "") err("The correct answer text is missing.");

  const knownMisconception = new Set(misconceptions.map((m) => m.id));
  const forConcept = new Set(misconceptions.filter((m) => m.conceptId === q.conceptId).map((m) => m.id));
  const checkMisconception = (id: string, where: string) => {
    if (!knownMisconception.has(id)) err(`${where}: unknown misconception "${id}".`);
    else if (!forConcept.has(id)) warnings.push(`${where}: misconception "${id}" belongs to a different concept.`);
  };

  if (q.kind === "mcq") {
    if (q.options.length < 2 || q.options.length > 6) err("Multiple choice needs 2–6 options.");
    const texts = q.options.map((o) => normalize(o.text));
    if (texts.some((t) => !t)) err("Options cannot be empty.");
    if (new Set(texts).size !== texts.length) err("Options must be distinct.");
    const correct = q.options.filter((o) => o.id === q.correctId);
    if (correct.length !== 1) err("Exactly one option must be marked correct.");
    else if (correct[0].misconceptionId) err("The correct option cannot be tagged with a misconception.");
    q.options.forEach((o) => o.misconceptionId && checkMisconception(o.misconceptionId, `Option "${o.text}"`));
    if (!q.options.some((o) => o.misconceptionId)) {
      warnings.push("No wrong option is tagged with a misconception — this question can mark answers wrong but can't diagnose why.");
    }
  } else if (q.kind === "short") {
    if (!q.accepted?.length || q.accepted.some((a) => !normalize(a))) err("Provide at least one accepted answer.");
  } else if (q.kind === "numeric") {
    const n = q.numeric;
    if (!n || !Number.isFinite(n.answer)) err("Provide the correct numeric answer.");
    else if (!(n.tolerance >= 0) || !Number.isFinite(n.tolerance)) err("Tolerance must be 0 or greater.");
  } else {
    err("Unsupported question type.");
  }

  if (q.kind !== "mcq") {
    for (const p of q.patterns ?? []) {
      checkMisconception(p.misconceptionId, `Wrong-answer rule "${p.match}"`);
      if (p.match.length > 100) { err(`Wrong-answer rule "${p.match.slice(0, 20)}…" is too long.`); continue; }
      if (CATASTROPHIC.test(p.match)) { err(`Wrong-answer rule "${p.match}" could be slow to evaluate; simplify it.`); continue; }
      try {
        new RegExp(p.match);
      } catch {
        err(`Wrong-answer rule "${p.match}" is not a valid pattern.`);
      }
    }
    if (!(q.patterns ?? []).length) warnings.push("No wrong-answer rules — wrong answers will be marked incorrect without a misconception diagnosis.");
  }

  // Self-consistency: the key must grade correct, and no wrong-answer rule may capture a correct answer.
  if (!errors.length) {
    if (!grade(q, exampleResponse(q, true)).correct) err("The answer key does not grade as correct.");
    for (const a of q.kind === "short" ? q.accepted ?? [] : q.kind === "numeric" ? [String(q.numeric!.answer)] : []) {
      for (const p of q.patterns ?? []) if (new RegExp(p.match).test(normalize(a))) err(`Wrong-answer rule "${p.match}" matches the correct answer "${a}".`);
    }
    if (grade(q, exampleResponse(q, false)).correct) err("A deliberately wrong answer grades as correct — check the answer key and tolerance.");
  }

  // Duplicate detection against the rest of the bank (same concept, same stem and code)
  const stem = (x: Question) => normalize(`${x.prompt} ${x.code ?? ""}`);
  if (existing.some((o) => o.id !== q.id && o.conceptId === q.conceptId && stem(o) === stem(q))) {
    err("This duplicates an existing question for the same concept.");
  }

  return { ok: errors.length === 0, errors, warnings };
}
