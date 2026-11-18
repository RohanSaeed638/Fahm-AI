import { requireRole } from "@/lib/auth";
import { readDB } from "@/lib/store";
import { topoOrder } from "@/lib/curriculum";
import { effectiveP, stateMap, statusOf } from "@/lib/engine/learner";
import { Card, H1, LinkBtn, Shell, StatusBadge, pct } from "@/components/ui";
import Link from "next/link";

export default async function Revision() {
  const user = await requireRole("student");
  const states = stateMap(readDB(), user.id);
  const rows = topoOrder()
    .map((c) => {
      const s = states.get(c.id);
      const days = s ? Math.floor((Date.now() - new Date(s.lastAt).getTime()) / 86_400_000) : null;
      return { c, s, days, p: effectiveP(s), status: statusOf(s) };
    })
    .filter((r) => r.s && r.s.attempts > 0 && (r.status === "needs_revision" || (r.status === "proficient" && (r.days ?? 0) >= 14) || (r.s.p - r.p) > 0.1));
  return (
    <Shell user={user}>
      <H1>Revision center</H1>
      <p className="mb-4 text-sm text-muted">Knowledge fades without practice. These concepts have drifted since you last practised them, so a short review now is cheaper than relearning later.</p>
      {rows.length === 0 ? <Card><p className="text-sm text-muted">Nothing needs revision right now.</p></Card> : (
        <div className="space-y-3">
          {rows.map(({ c, s, days, p, status }) => (
            <Card key={c.id} className="flex flex-wrap items-center gap-3">
              <div className="flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-muted">Peak {pct(s!.p)} → now {pct(p)} · last practised {days} day(s) ago</p>
              </div>
              <StatusBadge status={status} />
              <Link href={`/student/lesson/${c.id}`} className="text-sm text-brand">Review lesson</Link>
            </Card>
          ))}
          <LinkBtn href="/student/practice">Start revision practice</LinkBtn>
        </div>
      )}
    </Shell>
  );
}
