// Creates a demo instructor, class and 6 students with varied answer patterns. Password for all: demo-pass-1
import "./env";
import { createUser } from "../src/lib/auth-core";
import { createClass, joinClassByCode, mutateStudent, setUserProfile } from "../src/lib/store";
import { database } from "../src/lib/db";
import { recordAttempt } from "../src/lib/engine/learner";
import { nextDiagnosticQuestion } from "../src/lib/engine/adaptive";
import { questions } from "../src/lib/curriculum";
import { exampleResponse } from "../src/lib/grading";

const inst = await createUser({ email: "instructor@demo.test", name: "Demo Instructor", password: "demo-pass-1", role: "instructor" });
if (inst === "exists") throw new Error("Demo data already seeded.");
const classId = await createClass(inst.id, "CS101 Demo");
await database().query("UPDATE classes SET code = 'DEMO01' WHERE id = $1", [classId]);

const profiles = [
  { name: "Ayesha", skill: 0.9 }, { name: "Bilal", skill: 0.7 }, { name: "Chen", skill: 0.5 },
  { name: "Dina", skill: 0.35 }, { name: "Emre", skill: 0.5 }, { name: "Farah", skill: 0.2 },
];
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

for (const p of profiles) {
  const u = await createUser({ email: `${p.name.toLowerCase()}@demo.test`, name: p.name, password: "demo-pass-1", role: "student" });
  if (u === "exists") continue;
  await setUserProfile(u.id, { level: "university", goal: "pass exam", priorKnowledge: "none", minutesPerDay: 30, language: "English" });
  await joinClassByCode(u.id, "DEMO01");
  await mutateStudent(u.id, (db) => {
    const answer = (qid: string, ctx: "diagnostic" | "practice") => {
      const q = questions.find((x) => x.id === qid)!;
      const right = rnd() < p.skill;
      recordAttempt(db, { userId: u.id, questionId: qid, response: exampleResponse(q, right), confidence: right ? "sure" : "unsure", usedHint: false, context: ctx });
    };
    for (let q = nextDiagnosticQuestion(db, u.id); q; q = nextDiagnosticQuestion(db, u.id)) answer(q.id, "diagnostic");
    for (const q of questions.filter((_, i) => i % 2 === 0)) answer(q.id, "practice");
  });
}
console.log("Seeded. Instructor: instructor@demo.test / demo-pass-1 — class code DEMO01. Students: ayesha@demo.test … farah@demo.test");
process.exit(0);
