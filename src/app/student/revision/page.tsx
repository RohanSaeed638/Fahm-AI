import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { topoOrder } from "@/lib/curriculum";
import { daysSince, effectiveP, stateMap, statusOf } from "@/lib/engine/learner";
import { Card, H1, Illustration, LinkBtn, Shell, StatusBadge, pct } from "@/components/ui";
import Link from "next/link";

export default async function Revision() {
  const user = await requireRole("student");
  const states = stateMap((await loadStudentDB(user.id)), user.id);
  const rows = topoOrder()
    .map((c) => {
      const s = states.get(c.id);
      const days = s ? daysSince(s.lastAt) : null;
      return { c, s, days, p: effectiveP(s), status: statusOf(s) };
    })
    .filter((r) => r.s && r.s.attempts > 0 && (r.status === "needs_revision" || (r.status === "proficient" && (r.days ?? 0) >= 14) || (r.s.p - r.p) > 0.1));
  return (
    <Shell user={user}>
      <H1>Revision center</H1>
      <p className="mb-4 text-sm text-muted">Knowledge fades without practice. These concepts have drifted since you last practised them, so a short review now is cheaper than relearning later.</p>
      {rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <Illustration name="checklist" className="h-36 w-44 shrink-0 [&_img]:h-full [&_img]:object-contain" sizes="176px" />
          <div>
            <p className="font-semibold">Nothing needs revision right now</p>
            <p className="mt-1 text-sm text-muted">When a concept you&apos;ve mastered starts to fade, it will show up here with a short review plan.</p>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map(({ c, s, days, p, status }) => (
            <Card key={c.id} className="flex flex-wrap items-center gap-3">
              <div className="flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-muted">Peak {pct(s!.p)} → now {pct(p)} · last practised {days} day(s) ago</p>
              </div>
              <StatusBadge status={status} />
              <Link href={`/student/lesson/${c.id}`} className="text-sm text-link">Review lesson</Link>
            </Card>
          ))}
          <LinkBtn href="/student/practice">Start revision practice</LinkBtn>
        </div>
      )}
    </Shell>
  );
}
