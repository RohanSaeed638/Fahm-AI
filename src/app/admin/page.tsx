import { requireRole } from "@/lib/auth";
import { adminOverview } from "@/lib/store";
import { questions, concepts, misconceptions } from "@/lib/curriculum";
import { Card, H1, H2, Shell } from "@/components/ui";

export default async function Admin() {
  const user = await requireRole("admin");
  const o = await adminOverview();
  const stats: [string, number][] = [
    ["Students", o.counts.students], ["Instructors", o.counts.instructors], ["Classes", o.counts.classes],
    ["Attempts", o.counts.attempts], ["Tutor requests", o.counts.tutor], ["Unclear-question flags", o.counts.unclear],
  ];
  return (
    <Shell user={user}>
      <H1>Platform overview</H1>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map(([k, v]) => <Card key={k}><p className="text-sm text-muted">{k}</p><p className="text-3xl font-bold">{v}</p></Card>)}
      </div>
      <Card className="mt-6"><H2>Content</H2><p className="text-sm text-muted">{concepts.length} concepts · {questions.length} questions · {misconceptions.length} misconceptions</p>
        {o.flagged.length > 0 && <><p className="mt-2 text-sm font-medium">Most-flagged questions (review for clarity)</p><ul className="text-sm text-muted">{o.flagged.map(([q, n]) => <li key={q}>{q} — {n} flag(s)</li>)}</ul></>}
      </Card>
      <Card className="mt-6"><H2>Users</H2>
        <table className="w-full text-left text-sm"><thead className="text-muted"><tr><th className="py-1">Name</th><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
          <tbody>{o.users.map((u) => <tr key={u.id} className="border-t border-line"><td className="py-2">{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{new Date(u.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table>
      </Card>
      <Card className="mt-6"><H2>Audit log</H2>
        {o.audit.length === 0 ? <p className="text-sm text-muted">No entries.</p> : (
          <ul className="space-y-1 text-sm">{o.audit.map((a) => <li key={a.id}><span className="text-muted">{new Date(a.at).toLocaleString()}</span> · {a.action} · {a.detail} <span className="text-muted">({a.actor})</span></li>)}</ul>
        )}
      </Card>
    </Shell>
  );
}
