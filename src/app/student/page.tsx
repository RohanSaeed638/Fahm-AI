import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { readDB } from "@/lib/store";
import { recommend, hasDiagnostic } from "@/lib/engine/adaptive";
import { activeMisconceptions, effectiveP, stateMap, statusOf } from "@/lib/engine/learner";
import { topoOrder, misconceptionById } from "@/lib/curriculum";
import { Bar, Card, H1, H2, LinkBtn, Shell, StatusBadge, pct } from "@/components/ui";
import { JoinClassForm } from "@/components/forms";

export default async function StudentHome() {
  const user = await requireRole("student");
  if (!user.profile) redirect("/student/onboarding");
  const db = readDB();
  if (!hasDiagnostic(db, user.id)) redirect("/student/diagnostic");

  const states = stateMap(db, user.id);
  const rec = recommend(db, user.id);
  const path = topoOrder();
  const proficient = path.filter((c) => statusOf(states.get(c.id)) === "proficient").length;
  const mis = activeMisconceptions(db, user.id);
  const remaining = path.length - proficient;
  const classes = db.classes.filter((c) => c.studentIds.includes(user.id));

  return (
    <Shell user={user}>
      <H1>Welcome back, {user.name.split(" ")[0]}</H1>

      <Card className="border-brand">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">Recommended next</p>
        <h2 className="mt-1 text-xl font-semibold">{rec.title}</h2>
        <p className="mt-2 text-sm"><b>Why:</b> {rec.why}</p>
        <ul className="mt-2 list-inside list-disc text-sm text-muted">{rec.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
        <p className="mt-2 text-sm"><b>Goal:</b> {rec.goal} <b className="ml-2">After:</b> {rec.next}</p>
        <div className="mt-4">
          {rec.kind === "reteach" ? <LinkBtn href={`/student/lesson/${rec.conceptId}`}>Open a new explanation</LinkBtn>
            : rec.kind === "practice" ? <LinkBtn href="/student/practice">Start</LinkBtn> : null}
        </div>
      </Card>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card><p className="text-sm text-muted">Concepts proficient</p><p className="text-3xl font-bold">{proficient}/{path.length}</p><Bar value={proficient / path.length} /></Card>
        <Card><p className="text-sm text-muted">Active misconceptions</p><p className="text-3xl font-bold">{mis.length}</p><Link href="/student/misconceptions" className="text-sm text-brand">View insights</Link></Card>
        <Card><p className="text-sm text-muted">Estimated workload left</p><p className="text-3xl font-bold">~{remaining * 15} min</p><p className="text-xs text-muted">≈15 min per remaining concept</p></Card>
      </div>

      <Card className="mt-6">
        <H2>Your learning path</H2>
        <ol className="divide-y divide-line">
          {path.map((c, i) => {
            const s = states.get(c.id);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="w-6 text-sm text-muted">{i + 1}</span>
                <Link href={`/student/lesson/${c.id}`} className="flex-1 font-medium hover:text-brand">{c.name}</Link>
                <span className="w-16 text-right text-sm text-muted">{pct(effectiveP(s))}</span>
                <StatusBadge status={statusOf(s)} />
              </li>
            );
          })}
        </ol>
      </Card>

      <Card className="mt-6">
        <H2>Join an instructor&apos;s class</H2>
        {classes.length > 0 && <p className="mb-2 text-sm text-muted">Enrolled: {classes.map((c) => c.name).join(", ")}</p>}
        <JoinClassForm />
      </Card>
      <p className="mt-4 text-xs text-muted">Active misconception labels are always hypotheses: {mis.slice(0, 1).map((m) => misconceptionById(m.misconceptionId).name).join("")}{mis.length ? " — you can dispute them under Misconceptions." : "none detected yet."}</p>
    </Shell>
  );
}
