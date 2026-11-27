// Integration tests for instructor-authored questions, run on in-process Postgres (PGlite).
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { setDatabase, type Database, type Queryable } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";
import { createUser } from "../src/lib/auth-core";
import {
  classesForInstructor, createAssignment, createClass, deleteAuthoredDraft, joinClassByCode, loadClassDB, loadStudentDB,
  mutateStudent, saveAuthoredQuestion, setAuthoredStatus,
} from "../src/lib/store";
import { recordAttempt } from "../src/lib/engine/learner";
import { recommend } from "../src/lib/engine/adaptive";
import { bank, findQuestion } from "../src/lib/engine/bank";
import { itemStats } from "../src/lib/engine/analytics";
import { validateQuestion } from "../src/lib/validation";
import type { Question, User } from "../src/lib/types";

type Runner = { query: (t: string, p?: unknown[]) => Promise<{ rows: unknown[] }>; exec: (t: string) => Promise<{ rows: unknown[] }[]> };
const wrap = (c: Runner): Queryable => ({
  query: async (text, params) => {
    if (!params?.length && (text.match(/;/g) ?? []).length > 1) {
      const r = await c.exec(text);
      return { rows: (r[r.length - 1]?.rows ?? []) as never[] };
    }
    return (await c.query(text, params)) as never;
  },
});
const pglite = new PGlite();
const testDb: Database = { ...wrap(pglite as unknown as Runner), tx: (fn) => pglite.transaction((t) => fn(wrap(t as unknown as Runner))) };

before(async () => {
  setDatabase(testDb);
  await migrate(testDb);
});

const mk = async (role: "student" | "instructor", name: string): Promise<User> => {
  const u = await createUser({ email: `${name.toLowerCase()}@a.test`, name, password: "password-123", role });
  assert.notEqual(u, "exists");
  return u as User;
};
const authored = (over: Partial<Question> = {}): Question => ({
  id: "tmp", kind: "numeric", conceptId: "variables", difficulty: 2, prompt: "Authored: what is 3 + 4?", options: [], correctId: "",
  numeric: { answer: 7, tolerance: 0 }, answerText: "7", patterns: [{ match: "^34$", misconceptionId: "m-var-alias" }],
  explanation: "3 + 4 is 7.", hint: "Add them.", ...over,
});
const attempt = (userId: string, questionId: string, response: string) =>
  mutateStudent(userId, (db) => recordAttempt(db, { userId, questionId, response, confidence: "sure", usedHint: false, context: "practice" }));

test("authored questions: draft → publish → answer → retire, with ownership and class isolation", async () => {
  const inst = await mk("instructor", "Quin");
  const rival = await mk("instructor", "Rex");
  const inClass = await mk("student", "Sia");
  const outside = await mk("student", "Tom");
  const classId = await createClass(inst.id, "Authoring");
  const otherClassId = await createClass(rival.id, "Rival");
  const [cls] = await classesForInstructor(inst.id);
  await joinClassByCode(inClass.id, cls.code);

  const q = authored();
  assert.ok(validateQuestion(q).ok);
  assert.equal(await saveAuthoredQuestion(rival.id, classId, q, "draft"), null, "another instructor cannot author into this class");
  const id = (await saveAuthoredQuestion(inst.id, classId, q, "draft"))!;
  assert.match(id, /^c-/);

  // drafts are invisible to learners but visible to the owning instructor
  assert.equal((await loadStudentDB(inClass.id)).authored.length, 0);
  assert.equal((await loadClassDB(classId, inst.id))!.authored[0].status, "draft");

  assert.equal(await setAuthoredStatus(rival.id, id, "published"), false, "non-owner cannot publish");
  assert.equal(await setAuthoredStatus(inst.id, id, "published"), true);

  const sdb = await loadStudentDB(inClass.id);
  assert.equal(bank(sdb).filter((x) => x.id === id).length, 1, "published question joins the learner's pool");
  assert.equal((await loadStudentDB(outside.id)).authored.length, 0, "students outside the class never see it");

  // a learner answers it: evidence persists and the misconception rule fires
  const wrong = await attempt(inClass.id, id, "34");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.misconceptionId, "m-var-alias");
  await attempt(inClass.id, id, "7");

  const stats = itemStats((await loadClassDB(classId, inst.id))!).get(id)!;
  assert.equal(stats.attempts, 2);
  assert.equal(stats.correctRate, 0.5);
  assert.match(stats.topWrong ?? "", /34/);

  // published questions cannot be deleted; retiring removes them from the pool but history stays renderable
  assert.equal(await deleteAuthoredDraft(inst.id, id), false);
  await setAuthoredStatus(inst.id, id, "retired");
  const after = await loadStudentDB(inClass.id);
  assert.equal(bank(after).some((x) => x.id === id), false, "retired question leaves the pool");
  assert.ok(findQuestion(after, id), "...but past attempts can still be rendered");
  await assert.rejects(attempt(inClass.id, "c-missing", "1"));

  // drafts can be deleted, only by their owner
  const d = (await saveAuthoredQuestion(inst.id, classId, authored({ prompt: "Authored: another draft?" }), "draft"))!;
  assert.equal(await deleteAuthoredDraft(rival.id, d), false);
  assert.equal(await deleteAuthoredDraft(inst.id, d), true);
  assert.equal((await loadClassDB(otherClassId, rival.id))!.authored.length, 0, "classes are isolated from each other");
});

test("the adaptive engine serves a published authored question once built-in items are used up", async () => {
  const inst = await mk("instructor", "Uma");
  const stu = await mk("student", "Vic");
  const classId = await createClass(inst.id, "Serve");
  const [cls] = await classesForInstructor(inst.id);
  await joinClassByCode(stu.id, cls.code);
  const id = (await saveAuthoredQuestion(inst.id, classId, authored({ prompt: "Authored: unique serve test?" }), "published"))!;
  await createAssignment(inst.id, { classId, conceptId: "variables", studentId: stu.id, note: "" });
  // Use up every built-in "variables" item with plain wrong answers (no misconception, so the learner stays at
  // "learning" rather than becoming proficient or being routed to a misconception probe). The authored item is
  // then the only unseen candidate for the concept.
  const builtins = bank(await loadStudentDB(stu.id)).filter((x) => x.conceptId === "variables" && !x.id.startsWith("c-"));
  for (const b of builtins) {
    const wrong = b.kind === "mcq" ? b.options.find((o) => o.id !== b.correctId && !o.misconceptionId)!.id : String(b.numeric!.answer + 1000);
    await attempt(stu.id, b.id, wrong);
  }
  const rec = recommend(await loadStudentDB(stu.id), stu.id);
  assert.equal(rec.question?.id, id);
});

import { addAudit, countAudit } from "../src/lib/store";
import { generateQuestions } from "../src/lib/ai/questions";

test("AI drafts keep their label through the database, stay hidden from students, and count toward the rate limit", async () => {
  const inst = await mk("instructor", "Wes");
  const stu = await mk("student", "Xia");
  const classId = await createClass(inst.id, "AI class");
  const [cls] = await classesForInstructor(inst.id);
  await joinClassByCode(stu.id, cls.code);

  const reply = JSON.stringify({ questions: [{
    prompt: "AI: after m = 2 and n = m, then m = 7, what is n?", explanation: "n kept the value m had when n = m ran.", hint: "When was n assigned?",
    options: [{ text: "2", correct: true }, { text: "7", correct: false, misconceptionId: "m-var-alias" }],
  }] });
  const provider = { name: "fake", complete: async () => reply };
  const result = await generateQuestions(provider, { conceptId: "variables", kind: "mcq", difficulty: 2, count: 1 }, []);
  assert.equal(result.drafts.length, 1);

  const id = (await saveAuthoredQuestion(inst.id, classId, result.drafts[0], "draft"))!;
  const stored = (await loadClassDB(classId, inst.id))!.authored.find((a) => a.id === id)!;
  assert.equal(stored.status, "draft");
  assert.equal(stored.question.source, "ai");
  assert.equal((await loadStudentDB(stu.id)).authored.length, 0, "AI drafts never reach students before a human publishes them");

  assert.equal(await countAudit(inst.id, "question_ai_generated", 60), 0);
  await addAudit(inst.id, "question_ai_generated", "variables · mcq · requested 1");
  await addAudit(inst.id, "question_ai_generated", "variables · mcq · requested 1");
  assert.equal(await countAudit(inst.id, "question_ai_generated", 60), 2);
  assert.equal(await countAudit(stu.id, "question_ai_generated", 60), 0, "counts are per user");

  // publishing is the explicit human step
  assert.equal(await setAuthoredStatus(inst.id, id, "published"), true);
  assert.equal(bank(await loadStudentDB(stu.id)).some((q) => q.id === id), true);
});
