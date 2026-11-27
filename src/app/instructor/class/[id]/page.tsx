import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadClassDB } from "@/lib/store";
import { classAnalytics } from "@/lib/engine/analytics";
import { concepts } from "@/lib/curriculum";
import { assignPractice } from "@/app/actions";
import { Bar, Btn, Card, H1, H2, Shell, inputCls, pct } from "@/components/ui";

export default async function ClassPage({ params }: PageProps<"/instructor/class/[id]">) {
  const user = await requireRole("instructor");
  const { id } = await params;
  const db = await loadClassDB(id, user.id); // returns null unless the class belongs to this instructor
  if (!db) notFound();
  const cls = db.classes[0];
  const a = classAnalytics(db, cls);
  const assignments = db.assignments.filter((x) => x.classId === cls.id).slice(-5).reverse();

  return (
    <Shell user={user}>
      <H1>{cls.name}</H1>
      <p className="mb-4 text-sm text-muted">Join code: <b className="font-mono">{cls.code}</b> · <Link href={`/instructor/class/${cls.id}/questions`} className="text-link">Manage questions</Link></p>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><p className="text-sm text-muted">Students</p><p className="text-3xl font-bold">{cls.studentIds.length}</p></Card>
        <Card><p className="text-sm text-muted">Active this week</p><p className="text-3xl font-bold">{a.activeThisWeek}</p></Card>
        <Card><p className="text-sm text-muted">Diagnostic avg (pre)</p><p className="text-3xl font-bold">{a.preAvg === undefined ? "—" : pct(a.preAvg)}</p></Card>
        <Card><p className="text-sm text-muted">Current mastery avg</p><p className="text-3xl font-bold">{pct(a.currentAvg)}</p></Card>
      </div>

      <Card className="mt-6">
        <H2>Class-wide misconceptions</H2>
        {a.sharedMisconceptions.length === 0 ? <p className="text-sm text-muted">None detected yet.</p> : (
          <ul className="space-y-3 text-sm">
            {a.sharedMisconceptions.map((m) => (
              <li key={m.id}><b>{m.name}</b> <span className="text-muted">({m.conceptName}, {m.students} student{m.students > 1 ? "s" : ""})</span><p>{m.insight}</p></li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <H2>Concept difficulty</H2>
        <ul className="space-y-3">
          {a.concepts.map((c) => (
            <li key={c.id} className="text-sm">
              <div className="flex justify-between"><span>{c.name}</span><span className="text-muted">{c.assessed ? `avg ${pct(c.avg)} · ${pct(c.strugglingPct)} struggling` : "no data"}</span></div>
              <Bar value={c.avg} tone={c.strugglingPct >= 0.5 ? "warn" : "brand"} />
              {c.strugglingPct >= 0.5 && c.assessed >= 2 && <p className="mt-1 text-xs text-warning-fg">Consider a short revision session on {c.name}.</p>}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6">
        <H2>Students</H2>
        {a.students.length === 0 ? <p className="text-sm text-muted">No students yet — share the join code.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-muted"><tr><th className="py-1">Name</th><th>Proficient</th><th>Mastery</th><th>Pre → now</th><th>Needs attention</th></tr></thead>
            <tbody>
              {a.students.map((s) => (
                <tr key={s.id} className="border-t border-line align-top">
                  <td className="py-2 font-medium">{s.name}</td>
                  <td>{s.proficient}/{concepts.length}</td>
                  <td>{pct(s.avgMastery)}</td>
                  <td>{s.diagnosticScore === undefined ? "—" : `${pct(s.diagnosticScore)} → ${pct(s.avgMastery)}`}</td>
                  <td className="text-warning-fg">{s.attention.join("; ") || <span className="text-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card className="mt-6">
        <H2>Assign targeted practice</H2>
        <form action={assignPractice} className="grid gap-2 sm:grid-cols-4">
          <input type="hidden" name="classId" value={cls.id} />
          <select name="conceptId" className={inputCls}>{concepts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select name="studentId" className={inputCls}>
            <option value="">Whole class</option>
            {a.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input name="note" placeholder="Note to students (optional)" className={inputCls} />
          <Btn>Assign</Btn>
        </form>
        {assignments.length > 0 && (
          <ul className="mt-3 text-sm text-muted">
            {assignments.map((x) => <li key={x.id}>{new Date(x.at).toLocaleDateString()} — {concepts.find((c) => c.id === x.conceptId)?.name} → {x.studentId ? a.students.find((s) => s.id === x.studentId)?.name : "whole class"}</li>)}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">Assignments take priority in each student&apos;s next-activity selection and are recorded in the audit log.</p>
      </Card>
    </Shell>
  );
}
