// Integration tests for the Postgres repository, run against in-process Postgres (PGlite).
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { setDatabase, type Database, type Queryable } from "../src/lib/db";
import { migrate } from "../src/lib/migrate";
import { createUser, verifyUser } from "../src/lib/auth-core";
import {
  adminOverview, classesForInstructor, createAssignment, createClass, findUserByEmail, insertSession, joinClassByCode,
  loadClassDB, loadStudentDB, mutateStudent, setUserProfile, setUserRole, userBySession,
} from "../src/lib/store";
import { recordAttempt } from "../src/lib/engine/learner";
import { recommend } from "../src/lib/engine/adaptive";
import { classAnalytics } from "../src/lib/engine/analytics";
import { questions } from "../src/lib/curriculum";
import { exampleResponse } from "../src/lib/grading";
import type { User } from "../src/lib/types";

type Runner = { query: (t: string, p?: unknown[]) => Promise<{ rows: unknown[] }>; exec: (t: string) => Promise<{ rows: unknown[] }[]> };
const wrap = (c: Runner): Queryable => ({
  query: async (text, params) => {
    // PGlite prepares parameterised statements; multi-statement scripts (migrations) need exec()
    if (!params?.length && (text.match(/;/g) ?? []).length > 1) {
      const r = await c.exec(text);
      return { rows: (r[r.length - 1]?.rows ?? []) as never[] };
    }
    return (await c.query(text, params)) as never;
  },
});
const pglite = new PGlite();
const testDb: Database = { ...wrap(pglite as unknown as Runner), tx: (fn) => pglite.transaction((t) => fn(wrap(t as unknown as Runner))) };

const mk = async (role: "student" | "instructor", name: string): Promise<User> => {
  const u = await createUser({ email: `${name.toLowerCase()}@t.test`, name, password: "password-123", role });
  assert.notEqual(u, "exists");
  return u as User;
};
const answer = (userId: string, qid: string, right: boolean, confidence: "sure" | "unsure" | "guess" | "unclear" = "unsure") =>
  mutateStudent(userId, (db) => {
    const q = questions.find((x) => x.id === qid)!;
    return recordAttempt(db, { userId, questionId: qid, response: exampleResponse(q, right), confidence, usedHint: false, context: "practice" });
  });

before(async () => {
  setDatabase(testDb);
  await migrate(testDb);
});

test("migrations are idempotent and create the schema", async () => {
  assert.deepEqual(await migrate(testDb), []);
  const { rows } = await testDb.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
  for (const t of ["users", "attempts", "concept_states", "learner_misconceptions", "classes", "class_enrollments", "assignments", "audit_log"]) {
    assert.ok(rows.some((r) => r.table_name === t), `table ${t}`);
  }
});

test("users: unique email, password verification, sessions, roles", async () => {
  const ann = await mk("student", "Ann");
  assert.equal(await createUser({ email: "ANN@t.test", name: "Dup", password: "password-123", role: "student" }), "exists");
  assert.equal((await verifyUser("ann@t.test", "password-123"))?.id, ann.id);
  assert.equal(await verifyUser("ann@t.test", "wrong-password"), null);
  assert.equal(await verifyUser("nobody@t.test", "password-123"), null);
  await insertSession("tok-1", ann.id);
  assert.equal((await userBySession("tok-1"))?.id, ann.id);
  assert.equal(await userBySession("missing"), null);
  await setUserProfile(ann.id, { level: "university", goal: "g", priorKnowledge: "none", minutesPerDay: 20, language: "English" });
  assert.equal((await findUserByEmail("ann@t.test"))?.profile?.minutesPerDay, 20);
  assert.equal(await setUserRole("ann@t.test", "admin"), true);
  assert.equal(await setUserRole("ghost@t.test", "admin"), false);
});

test("learner state persists across requests and timestamps round-trip as ISO strings", async () => {
  const bo = await mk("student", "Bo");
  await answer(bo.id, "q2", false);
  const db = await loadStudentDB(bo.id);
  assert.equal(db.attempts.length, 1);
  assert.equal(db.conceptStates[0].attempts, 1);
  assert.equal(typeof db.attempts[0].at, "string");
  assert.ok(!Number.isNaN(Date.parse(db.attempts[0].at)));
  assert.ok(db.attempts[0].pAfter < db.attempts[0].pBefore + 0.2);
  assert.equal(db.misconceptions[0].status, "suspected");
});

test("misconception lifecycle persists through the database", async () => {
  const cy = await mk("student", "Cy");
  const status = async () => (await loadStudentDB(cy.id)).misconceptions[0]?.status;
  await answer(cy.id, "q2", false); assert.equal(await status(), "suspected");
  await answer(cy.id, "q3", false); assert.equal(await status(), "confirmed");
  await answer(cy.id, "q2", true); assert.equal(await status(), "addressed");
  await answer(cy.id, "q3", true); assert.equal(await status(), "resolved_provisionally");
  await answer(cy.id, "q2", false); assert.equal(await status(), "reappeared");
  const db = await loadStudentDB(cy.id);
  assert.equal(db.misconceptions[0].evidence.length, 3, "one evidence entry per matching wrong answer");
  assert.equal(db.attempts.length, 5);
  assert.deepEqual(db.attempts.map((a) => a.correct), [false, false, true, true, false], "chronological order preserved");
});

test("concurrent submissions for one learner are all recorded (no lost updates)", async () => {
  const di = await mk("student", "Di");
  await Promise.all(["q1", "q2", "q3", "q1", "q2"].map((q) => answer(di.id, q, true)));
  const db = await loadStudentDB(di.id);
  assert.equal(db.attempts.length, 5);
  assert.equal(db.conceptStates[0].attempts, 5);
});

test("a failed mutation rolls back completely", async () => {
  const ed = await mk("student", "Ed");
  await assert.rejects(mutateStudent(ed.id, (db) => {
    recordAttempt(db, { userId: ed.id, questionId: "q1", response: "q1-1", confidence: "sure", usedHint: false, context: "practice" });
    throw new Error("boom");
  }));
  assert.equal((await loadStudentDB(ed.id)).attempts.length, 0);
});

test("learners cannot see each other's data", async () => {
  const [a, b] = [await mk("student", "Fay"), await mk("student", "Gus")];
  await answer(a.id, "q1", true);
  await answer(b.id, "q1", false);
  const da = await loadStudentDB(a.id);
  assert.ok(da.attempts.every((x) => x.userId === a.id));
  assert.ok(da.users.every((u) => u.id === a.id));
  assert.equal((await loadStudentDB(b.id)).attempts.length, 1);
});

test("classes: ownership, enrolment, assignments, analytics", async () => {
  const inst = await mk("instructor", "Ivy");
  const other = await mk("instructor", "Otto");
  const s1 = await mk("student", "Hal");
  const s2 = await mk("student", "Ida");
  const outsider = await mk("student", "Jo");

  const classId = await createClass(inst.id, "CS101");
  const [cls] = await classesForInstructor(inst.id);
  assert.equal(cls.id, classId);
  assert.match(cls.code, /^[A-Z0-9]{6}$/);

  assert.equal(await joinClassByCode(s1.id, "NOPE00"), "Class code not found.");
  assert.match(await joinClassByCode(s1.id, cls.code), /Joined CS101/);
  await joinClassByCode(s1.id, cls.code); // idempotent
  await joinClassByCode(s2.id, cls.code);

  // another instructor cannot load or assign into this class
  assert.equal(await loadClassDB(classId, other.id), null);
  assert.equal(await createAssignment(other.id, { classId, conceptId: "scope", note: "" }), false);
  // cannot target a student who is not enrolled
  assert.equal(await createAssignment(inst.id, { classId, conceptId: "scope", studentId: outsider.id, note: "" }), false);
  assert.equal(await createAssignment(inst.id, { classId, conceptId: "scope", studentId: s1.id, note: "Friday" }), true);

  await answer(s1.id, "q2", false);
  await answer(s2.id, "q2", false);

  const cdb = (await loadClassDB(classId, inst.id))!;
  assert.equal(cdb.classes[0].studentIds.length, 2);
  assert.equal(cdb.assignments.length, 1);
  const a = classAnalytics(cdb, cdb.classes[0]);
  assert.equal(a.students.length, 2);
  assert.equal(a.sharedMisconceptions[0]?.students, 2);

  // the assignment targets s1 only, and drives that student's recommendation
  assert.equal(recommend(await loadStudentDB(s1.id), s1.id).conceptId, "scope");
  assert.notEqual(recommend(await loadStudentDB(s2.id), s2.id).conceptId, "scope");
  assert.equal((await loadStudentDB(outsider.id)).assignments.length, 0);
});

test("admin overview aggregates and audit log records actions", async () => {
  const o = await adminOverview();
  assert.ok(o.counts.students >= 8);
  assert.ok(o.counts.attempts > 0);
  assert.ok(o.audit.some((x) => x.action === "class_created"));
  assert.ok(o.audit.some((x) => x.action === "practice_assigned"));
  assert.ok(o.users.length > 0);
});

test("deleting an instructor cascades to their classes, enrolments and assignments", async () => {
  const inst = await mk("instructor", "Zed");
  const stu = await mk("student", "Zoe");
  const classId = await createClass(inst.id, "Doomed");
  const [cls] = await classesForInstructor(inst.id);
  await joinClassByCode(stu.id, cls.code);
  assert.equal(await createAssignment(inst.id, { classId, conceptId: "scope", note: "" }), true);
  await testDb.query("DELETE FROM users WHERE id = $1", [inst.id]);
  assert.equal((await testDb.query("SELECT 1 FROM classes WHERE id = $1", [classId])).rows.length, 0);
  assert.equal((await testDb.query("SELECT 1 FROM assignments WHERE class_id = $1", [classId])).rows.length, 0);
  assert.equal((await testDb.query("SELECT 1 FROM class_enrollments WHERE class_id = $1", [classId])).rows.length, 0);
  assert.equal((await findUserByEmail("zoe@t.test"))?.id, stu.id, "the student account is untouched");
});
