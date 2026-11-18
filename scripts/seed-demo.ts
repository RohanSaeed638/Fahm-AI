// Creates a demo instructor, class and 6 students with varied answer patterns. Password for all: demo-pass-1
import { createUser } from "../src/lib/auth-core";
import { mutate, uid, now } from "../src/lib/store";
import { recordAttempt } from "../src/lib/engine/learner";
import { nextDiagnosticQuestion } from "../src/lib/engine/adaptive";
import { questions } from "../src/lib/curriculum";

const inst = createUser({ email: "instructor@demo.test", name: "Demo Instructor", password: "demo-pass-1", role: "instructor" });
if (inst === "exists") throw new Error("Demo data already seeded (delete .data/db.json to reseed).");
const cls = mutate((db) => {
  const c = { id: uid(), name: "CS101 Demo", code: "DEMO01", instructorId: inst.id, studentIds: [] as string[], createdAt: now() };
  db.classes.push(c);
  return c.id;
});

// each student: probability of choosing a misconception distractor / correct on a given concept
const profiles = [
  { name: "Ayesha", skill: 0.9 }, { name: "Bilal", skill: 0.7 }, { name: "Chen", skill: 0.5 },
  { name: "Dina", skill: 0.35 }, { name: "Emre", skill: 0.5 }, { name: "Farah", skill: 0.2 },
];
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

for (const p of profiles) {
  const u = createUser({ email: `${p.name.toLowerCase()}@demo.test`, name: p.name, password: "demo-pass-1", role: "student" });
  if (u === "exists") continue;
  mutate((db) => {
    db.users.find((x) => x.id === u.id)!.profile = { level: "university", goal: "pass exam", priorKnowledge: "none", minutesPerDay: 30, language: "English" };
    db.classes.find((c) => c.id === cls)!.studentIds.push(u.id);
    const answer = (qid: string, ctx: "diagnostic" | "practice") => {
      const q = questions.find((x) => x.id === qid)!;
      const right = rnd() < p.skill;
      const wrong = q.options.filter((o) => o.id !== q.correctId);
      const tagged = wrong.filter((o) => o.misconceptionId);
      const opt = right ? q.correctId : (tagged.length && rnd() < 0.7 ? tagged : wrong)[0].id;
      recordAttempt(db, { userId: u.id, questionId: qid, optionId: opt, confidence: right ? "sure" : "unsure", usedHint: false, context: ctx });
    };
    for (let q = nextDiagnosticQuestion(db, u.id); q; q = nextDiagnosticQuestion(db, u.id)) answer(q.id, "diagnostic");
    for (const q of questions.filter((_, i) => i % 2 === 0)) answer(q.id, "practice");
  });
}
console.log("Seeded. Instructor: instructor@demo.test / demo-pass-1 — class code DEMO01. Students: ayesha@demo.test … farah@demo.test");
