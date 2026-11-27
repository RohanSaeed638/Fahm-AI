import test from "node:test";
import assert from "node:assert/strict";
import { validateQuestion } from "../src/lib/validation";
import { questions } from "../src/lib/curriculum";
import type { Question } from "../src/lib/types";

const mcq = (over: Partial<Question> = {}): Question => ({
  id: "x", kind: "mcq", conceptId: "variables", difficulty: 2, prompt: "What does `y` hold after `y = 2 * 3`?",
  options: [{ id: "o0", text: "6" }, { id: "o1", text: "5", misconceptionId: "m-var-alias" }, { id: "o2", text: "23" }],
  correctId: "o0", answerText: "6", explanation: "2 * 3 evaluates to 6.", hint: "Evaluate the right-hand side first.", ...over,
});
const numeric = (over: Partial<Question> = {}): Question => ({
  id: "x", kind: "numeric", conceptId: "variables", difficulty: 2, prompt: "Compute 2 + 2 in Python and give the number.",
  options: [], correctId: "", numeric: { answer: 4, tolerance: 0 }, answerText: "4", patterns: [{ match: "^22$", misconceptionId: "m-var-alias" }],
  explanation: "Addition of integers gives 4.", hint: "Plain arithmetic.", ...over,
});
const short = (over: Partial<Question> = {}): Question => ({
  id: "x", kind: "short", conceptId: "parameters-arguments", difficulty: 2, prompt: "Name for the values passed in a call?",
  options: [], correctId: "", accepted: ["argument", "arguments"], answerText: "arguments", patterns: [{ match: "^parameters?$", misconceptionId: "m-param-arg" }],
  explanation: "Values passed in a call are arguments.", hint: "Definition or call?", ...over,
});
const errs = (q: Question, existing: Question[] = []) => validateQuestion(q, existing).errors.join(" | ");

test("a well-formed question of each type passes", () => {
  for (const q of [mcq(), numeric(), short()]) assert.deepEqual(validateQuestion(q).errors, [], q.kind);
});

test("every built-in question passes the same quality gate (content regression)", () => {
  for (const q of questions) {
    const r = validateQuestion(q, questions.filter((o) => o.id !== q.id));
    assert.deepEqual(r.errors, [], `${q.id}: ${r.errors.join("; ")}`);
  }
});

test("multiple choice rules", () => {
  assert.match(errs(mcq({ options: [{ id: "o0", text: "6" }], correctId: "o0" })), /2–6 options/);
  assert.match(errs(mcq({ options: [{ id: "o0", text: "6" }, { id: "o1", text: " 6 " }] })), /distinct/);
  assert.match(errs(mcq({ correctId: "nope" })), /Exactly one option/);
  assert.match(errs(mcq({ options: [{ id: "o0", text: "6", misconceptionId: "m-var-alias" }, { id: "o1", text: "5" }] })), /correct option cannot be tagged/);
  assert.match(errs(mcq({ options: [{ id: "o0", text: "6" }, { id: "o1", text: "5", misconceptionId: "m-bogus" }] })), /unknown misconception/);
  assert.ok(validateQuestion(mcq({ options: [{ id: "o0", text: "6" }, { id: "o1", text: "5" }] })).warnings.some((w) => /diagnose/.test(w)));
});

test("required pedagogical fields", () => {
  assert.match(errs(mcq({ explanation: "" })), /explanation/i);
  assert.match(errs(mcq({ hint: "  " })), /hint/i);
  assert.match(errs(mcq({ prompt: "" })), /prompt/i);
  assert.match(errs(mcq({ conceptId: "nope" })), /valid concept/i);
  assert.match(errs(mcq({ difficulty: 7 as never })), /Difficulty/);
});

test("short answer and numeric rules", () => {
  assert.match(errs(short({ accepted: [] })), /accepted answer/);
  assert.match(errs(numeric({ numeric: { answer: NaN, tolerance: 0 } })), /numeric answer/);
  assert.match(errs(numeric({ numeric: { answer: 4, tolerance: -1 } })), /Tolerance/);
  // a wrong-answer rule that would capture the correct answer
  assert.match(errs(numeric({ patterns: [{ match: "^4$", misconceptionId: "m-var-alias" }] })), /matches the correct answer/);
  assert.match(errs(short({ patterns: [{ match: "^argument", misconceptionId: "m-param-arg" }] })), /matches the correct answer/);
});

test("unsafe or invalid patterns are rejected", () => {
  assert.match(errs(short({ patterns: [{ match: "(", misconceptionId: "m-param-arg" }] })), /not a valid pattern/);
  assert.match(errs(short({ patterns: [{ match: "^(a+)+$", misconceptionId: "m-param-arg" }] })), /slow to evaluate/);
  assert.match(errs(short({ patterns: [{ match: "^" + "a".repeat(120) + "$", misconceptionId: "m-param-arg" }] })), /too long/);
});

test("duplicates of existing questions are rejected, including built-ins", () => {
  const builtin = questions.find((q) => q.kind === "mcq" && q.conceptId === "scope")!;
  assert.match(errs({ ...builtin, id: "copy" }, questions), /duplicates/);
  assert.equal(validateQuestion({ ...builtin, id: builtin.id }, questions).errors.length, 0, "a question is not a duplicate of itself");
  assert.match(errs(mcq({ id: "b" }), [mcq({ id: "a", prompt: "  WHAT does `y` hold after `y = 2 * 3`? " })]), /duplicates/);
});
