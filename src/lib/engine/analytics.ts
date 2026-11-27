import type { ClassRoom, DB } from "../types";
import { concepts, conceptById, misconceptions } from "../curriculum";
import { ACTIVE_MISCONCEPTION, effectiveP, statusOf } from "./learner";

export interface StudentRow {
  id: string;
  name: string;
  proficient: number;
  avgMastery: number;
  lastActive?: string;
  diagnosticScore?: number; // 0..1 pre
  attention: string[];
}

export interface ClassAnalytics {
  students: StudentRow[];
  concepts: { id: string; name: string; avg: number; strugglingPct: number; assessed: number }[];
  sharedMisconceptions: { id: string; name: string; conceptName: string; pct: number; students: number; insight: string }[];
  activeThisWeek: number;
  preAvg?: number;
  currentAvg: number;
}

export function classAnalytics(db: DB, cls: ClassRoom): ClassAnalytics {
  const week = Date.now() - 7 * 86_400_000;
  const students: StudentRow[] = cls.studentIds.flatMap((id) => {
    const u = db.users.find((x) => x.id === id);
    if (!u) return [];
    const states = db.conceptStates.filter((s) => s.userId === id);
    const att = db.attempts.filter((a) => a.userId === id);
    const diag = att.filter((a) => a.context === "diagnostic" && a.confidence !== "unclear");
    const proficient = states.filter((s) => statusOf(s) === "proficient").length;
    const avg = concepts.reduce((sum, c) => sum + effectiveP(states.find((s) => s.conceptId === c.id)), 0) / concepts.length;
    const mis = db.misconceptions.filter((m) => m.userId === id && (m.status === "confirmed" || m.status === "reappeared"));
    const last = att.map((a) => a.at).sort().pop();
    const attention: string[] = [];
    // Stuck: persistent misconception even after all three explanation styles were tried
    for (const m of db.misconceptions.filter((x) => x.userId === id && x.count >= 4 && x.correctStreak === 0 && x.status !== "resolved_provisionally")) {
      const styles = new Set(db.explanationsShown.filter((e) => e.userId === id && e.conceptId === misconceptions.find((d) => d.id === m.misconceptionId)?.conceptId).map((e) => e.variant));
      if (styles.size >= 3) attention.push(`Stuck on “${misconceptions.find((d) => d.id === m.misconceptionId)?.name}” after all explanation styles — needs your help`);
    }
    if (mis.length) attention.push(`${mis.length} confirmed misconception${mis.length > 1 ? "s" : ""}`);
    const recent = att.slice(-3);
    if (recent.length === 3 && recent.every((a) => !a.correct && a.confidence !== "unclear")) attention.push("3 incorrect answers in a row");
    if (last && new Date(last).getTime() < week) attention.push("Inactive for 7+ days");
    if (!att.length) attention.push("Has not started");
    return [{
      id, name: u.name, proficient, avgMastery: avg, lastActive: last,
      diagnosticScore: diag.length ? diag.filter((a) => a.correct).length / diag.length : undefined,
      attention,
    }];
  });

  const withData = (id: string) => db.conceptStates.filter((s) => cls.studentIds.includes(s.userId) && s.conceptId === id && s.attempts > 0);
  const conceptRows = concepts.map((c) => {
    const rows = withData(c.id);
    const ps = rows.map((s) => effectiveP(s));
    return {
      id: c.id, name: c.name, assessed: rows.length,
      avg: ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0,
      strugglingPct: rows.length ? ps.filter((p) => p < 0.5).length / rows.length : 0,
    };
  });

  const n = Math.max(1, cls.studentIds.length);
  const shared = misconceptions
    .map((m) => {
      const affected = new Set(
        db.misconceptions
          .filter((x) => x.misconceptionId === m.id && cls.studentIds.includes(x.userId) && (ACTIVE_MISCONCEPTION as readonly string[]).includes(x.status))
          .map((x) => x.userId),
      );
      return { m, count: affected.size };
    })
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .map(({ m, count }) => ({
      id: m.id, name: m.name, conceptName: conceptById(m.conceptId).name, students: count, pct: count / n,
      insight: `${Math.round((count / n) * 100)}% of students show signs of “${m.name}”. Suggested intervention: ${m.intervention}`,
    }));

  const pre = students.filter((s) => s.diagnosticScore !== undefined);
  return {
    students,
    concepts: conceptRows,
    sharedMisconceptions: shared,
    activeThisWeek: students.filter((s) => s.lastActive && new Date(s.lastActive).getTime() >= week).length,
    preAvg: pre.length ? pre.reduce((a, s) => a + s.diagnosticScore!, 0) / pre.length : undefined,
    currentAvg: students.length ? students.reduce((a, s) => a + s.avgMastery, 0) / students.length : 0,
  };
}

export interface ItemStat {
  attempts: number;
  correctRate: number;
  unclear: number;
  /** most common wrong response, as text */
  topWrong?: string;
}

/** Item analysis for instructor-authored questions: how hard they are, whether they confuse learners. */
export function itemStats(db: DB): Map<string, ItemStat> {
  const out = new Map<string, ItemStat>();
  for (const a of db.authored) {
    const q = a.question;
    const rows = db.attempts.filter((x) => x.questionId === q.id);
    const graded = rows.filter((x) => x.confidence !== "unclear");
    const wrong = new Map<string, number>();
    for (const x of graded.filter((r) => !r.correct)) {
      const text = q.kind === "mcq" ? (q.options.find((o) => o.id === (x.response ?? x.optionId))?.text ?? "?") : (x.response ?? "?");
      wrong.set(text, (wrong.get(text) ?? 0) + 1);
    }
    const top = [...wrong.entries()].sort((p, r) => r[1] - p[1])[0];
    out.set(q.id, {
      attempts: graded.length,
      correctRate: graded.length ? graded.filter((x) => x.correct).length / graded.length : 0,
      unclear: rows.length - graded.length,
      topWrong: top ? `${top[0]} (${top[1]}×)` : undefined,
    });
  }
  return out;
}
