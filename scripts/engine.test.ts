import test from "node:test";
import assert from "node:assert/strict";
import { bktUpdate, effectiveP, recordAttempt, statusOf } from "../src/lib/engine/learner";
import { recommend, nextDiagnosticQuestion } from "../src/lib/engine/adaptive";
import { questions, concepts, misconceptions, topoOrder } from "../src/lib/curriculum";
import { exampleResponse, grade, normalize, misconceptionIdsOf } from "../src/lib/grading";
import type { DB } from "../src/lib/types";

const mk = (): DB => ({ users: [], sessions: [], conceptStates: [], attempts: [], misconceptions: [], classes: [], assignments: [], explanationsShown: [], tutorMessages: [], audit: [], authored: [] });
const U = "u1";
const answer = (db: DB, qid: string, right: boolean, confidence: "sure" | "unsure" | "guess" | "unclear" = "unsure") => {
  const q = questions.find((x) => x.id === qid)!;
  return recordAttempt(db, { userId: U, questionId: qid, response: exampleResponse(q, right), confidence, usedHint: false, context: "practice" });
};

test("curriculum integrity", () => {
  const ids = new Set(concepts.map((c) => c.id));
  concepts.forEach((c) => c.prerequisites.forEach((p) => assert.ok(ids.has(p), `${c.id} prereq ${p}`)));
  assert.equal(topoOrder().length, concepts.length);
  const mids = new Set(misconceptions.map((m) => m.id));
  for (const q of questions) {
    if (q.kind === "mcq") {
      assert.ok(q.options.some((o) => o.id === q.correctId), `${q.id} has correct option`);
      assert.ok(!q.options.find((o) => o.id === q.correctId)!.misconceptionId, `${q.id} correct option untagged`);
    } else {
      assert.ok(q.kind === "numeric" ? q.numeric : q.accepted?.length, `${q.id} has a rubric`);
      assert.ok(grade(q, exampleResponse(q, true)).correct, `${q.id} own answer grades correct`);
      assert.ok(!grade(q, exampleResponse(q, false)).correct, `${q.id} wrong example grades wrong`);
      for (const p of q.patterns ?? []) assert.ok(!grade(q, p.match.replace(/^^|$/g, "")).correct, `${q.id} pattern ${p.match} must not match the right answer`);
    }
    misconceptionIdsOf(q).forEach((id) => assert.ok(mids.has(id), `${q.id} references known misconception ${id}`));
  }
});

test("BKT: correct raises, incorrect lowers, guess is weaker evidence", () => {
  assert.ok(bktUpdate(0.5, true, {}) > 0.5);
  assert.ok(bktUpdate(0.5, false, {}) < bktUpdate(0.5, true, {}));
  assert.ok(bktUpdate(0.5, true, { guessed: true }) < bktUpdate(0.5, true, {}));
});

test("mastery decays with time", () => {
  const s = { userId: U, conceptId: "variables", p: 0.95, attempts: 3, correct: 3, incorrect: 0, lastAt: new Date(Date.now() - 90 * 86_400_000).toISOString(), lastMasteredAt: "x" };
  assert.ok(effectiveP(s) < 0.6);
  assert.equal(statusOf(s), "needs_revision");
});

test("one wrong answer only suspects; repeat confirms; two correct resolve; relapse reappears", () => {
  const db = mk();
  assert.equal(answer(db, "q2", false).misconceptionStatus, "suspected");
  assert.equal(answer(db, "q3", false).misconceptionStatus, "confirmed");
  assert.equal(answer(db, "q2", true).misconceptionStatus, "addressed");
  assert.equal(answer(db, "q3", true).misconceptionStatus, "resolved_provisionally");
  assert.equal(answer(db, "q2", false).misconceptionStatus, "reappeared");
});

test("'unclear' answers are recorded but do not change mastery", () => {
  const db = mk();
  answer(db, "q2", false, "unclear");
  assert.equal(db.attempts.length, 1);
  assert.equal(db.conceptStates[0].attempts, 0);
  assert.equal(db.misconceptions.length, 0);
});

test("repeated failure triggers re-teach, then practice resumes after explanation", () => {
  const db = mk();
  answer(db, "q2", false); answer(db, "q3", false); answer(db, "q2", false);
  assert.equal(recommend(db, U).kind, "reteach");
  db.explanationsShown.push({ userId: U, conceptId: "variables", variant: "analogy", at: new Date(Date.now() + 1000).toISOString() });
  assert.equal(recommend(db, U).kind, "practice");
});

test("stops re-teaching once all three explanation styles were tried", () => {
  const db = mk();
  answer(db, "q2", false); answer(db, "q3", false); answer(db, "q2", false);
  (["simple", "stepByStep", "analogy"] as const).forEach((variant, k) =>
    db.explanationsShown.push({ userId: U, conceptId: "variables", variant, at: new Date(Date.now() + 1000 + k).toISOString() }));
  answer(db, "q3", false); // mistake after every style was shown
  db.misconceptions[0].lastAt = new Date(Date.now() + 5000).toISOString();
  assert.equal(recommend(db, U).kind, "practice");
});

test("never serves the same question twice in a row", () => {
  const db = mk();
  answer(db, "q1", true);
  for (let i = 0; i < 6; i++) {
    const last = db.attempts[db.attempts.length - 1].questionId;
    const r = recommend(db, U);
    if (!r.question) break;
    assert.notEqual(r.question.id, last);
    answer(db, r.question.id, true);
  }
});

test("instructor assignment takes priority and is enforced per class membership", () => {
  const db = mk();
  db.classes.push({ id: "c1", name: "C", code: "ABC", instructorId: "i", studentIds: [U], createdAt: "" });
  db.assignments.push({ id: "a", classId: "c1", conceptId: "scope", note: "", createdBy: "i", at: new Date().toISOString() });
  assert.equal(recommend(db, U).conceptId, "scope");
  assert.notEqual(recommend(db, "other").conceptId, "scope");
});

test("diagnostic covers each concept once", () => {
  const db = mk();
  let n = 0;
  for (let q = nextDiagnosticQuestion(db, U); q; q = nextDiagnosticQuestion(db, U)) {
    recordAttempt(db, { userId: U, questionId: q.id, response: q.correctId, confidence: "sure", usedHint: false, context: "diagnostic" });
    n++;
  }
  assert.equal(n, concepts.length);
});

test("a learner who masters everything is told they are complete", () => {
  const db = mk();
  for (const c of concepts) for (const q of questions.filter((x) => x.conceptId === c.id).slice(0, 2)) answer(db, q.id, true, "sure");
  assert.equal(recommend(db, U).kind, "complete");
});

test("short-answer grading normalizes input and maps wrong answers to misconceptions", () => {
  const q = questions.find((x) => x.kind === "short" && x.conceptId === "parameters-arguments")!;
  assert.ok(grade(q, "  Parameters. ").correct);
  assert.ok(grade(q, "\"parameter\"").correct);
  const wrong = grade(q, "Arguments");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.misconceptionId, "m-param-arg");
  assert.equal(grade(q, "banana").misconceptionId, undefined);
  assert.equal(grade(q, "   ").valid, false);
  assert.equal(normalize("  None. "), "none");
});

test("numeric grading: tolerance, invalid input, misconception values", () => {
  const q = questions.find((x) => x.kind === "numeric" && x.conceptId === "variables")!;
  assert.ok(grade(q, "15").correct);
  assert.ok(grade(q, "15.0").correct);
  assert.equal(grade(q, "20").misconceptionId, "m-var-alias");
  assert.equal(grade(q, "fifteen").valid, false);
  const tol = { ...q, numeric: { answer: 3.14, tolerance: 0.01 } };
  assert.ok(grade(tol, "3.141").correct);
  assert.ok(!grade(tol, "3.2").correct);
});

test("constructed-response misconception evidence flows through the lifecycle", () => {
  const db = mk();
  const q = questions.find((x) => x.kind === "numeric" && x.conceptId === "scope")!;
  const r = recordAttempt(db, { userId: U, questionId: q.id, response: "21", confidence: "sure", usedHint: false, context: "practice" });
  assert.equal(r.misconceptionId, "m-shadow-modifies");
  assert.equal(r.misconceptionStatus, "under_investigation");
  assert.throws(() => recordAttempt(db, { userId: U, questionId: q.id, response: "abc", confidence: "sure", usedHint: false, context: "practice" }));
});

test("diagnostic uses multiple choice only", () => {
  const db = mk();
  for (let q = nextDiagnosticQuestion(db, U); q; q = nextDiagnosticQuestion(db, U)) {
    assert.equal(q.kind, "mcq");
    recordAttempt(db, { userId: U, questionId: q.id, response: q.correctId, confidence: "sure", usedHint: false, context: "diagnostic" });
  }
});

import { parseDatabaseUrl } from "../src/lib/db";
test("connection string parser accepts SQLAlchemy schemes and passwords with reserved characters", () => {
  const c = parseDatabaseUrl("postgresql+psycopg://user.name:p/a+s@s:w@host.example.com:6543/postgres?sslmode=require");
  assert.equal(c.user, "user.name");
  assert.equal(c.password, "p/a+s@s:w");
  assert.equal(c.host, "host.example.com");
  assert.equal(c.port, 6543);
  assert.equal(c.database, "postgres");
  assert.deepEqual(c.ssl, { rejectUnauthorized: false });
  assert.equal(parseDatabaseUrl("postgres://u:p@localhost/db").ssl, false);
  assert.equal(parseDatabaseUrl("postgres://u:p%40x@h/db?sslmode=verify-full").password, "p@x");
  assert.throws(() => parseDatabaseUrl("not a url"), (e: Error) => !e.message.includes("not a url"));
});
