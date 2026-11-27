import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { conceptById, misconceptionById } from "@/lib/curriculum";
import { correctProfile } from "@/app/actions";
import { Btn, Card, H1, Illustration, Shell } from "@/components/ui";

export default async function Misconceptions() {
  const user = await requireRole("student");
  const list = (await loadStudentDB(user.id)).misconceptions.filter((m) => m.userId === user.id).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return (
    <Shell user={user}>
      <H1>Misconception insights</H1>
      <p className="mb-4 text-sm text-muted">These are hypotheses about why an answer was wrong, based on the evidence shown. One mistake never confirms a label. If a label seems wrong, you can dispute it.</p>
      {list.length === 0 && (
        <Card className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <Illustration name="books" className="h-36 w-44 shrink-0 [&_img]:h-full [&_img]:object-contain" sizes="176px" />
          <div>
            <p className="font-semibold">No misconceptions detected yet</p>
            <p className="mt-1 text-sm text-muted">Keep practising. If a pattern shows up in your wrong answers, Fahm will explain what it thinks is going on — and how sure it is.</p>
          </div>
        </Card>
      )}
      <div className="space-y-3">
        {list.map((m) => {
          const d = misconceptionById(m.misconceptionId);
          return (
            <Card key={m.misconceptionId}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{d.name}</h2>
                <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-xs font-medium capitalize">{m.status.replace(/_/g, " ")}</span>
              </div>
              <p className="mt-1 text-sm">{d.description}</p>
              <p className="text-sm text-muted">Concept: {conceptById(d.conceptId).name} · Seen {m.count}× · First {new Date(m.firstAt).toLocaleDateString()} · Last {new Date(m.lastAt).toLocaleDateString()}</p>
              <p className="mt-1 text-sm text-muted">Suggested approach: {d.intervention}</p>
              {m.status !== "resolved_provisionally" && (
                <form action={correctProfile} className="mt-2">
                  <input type="hidden" name="misconceptionId" value={m.misconceptionId} />
                  <Btn variant="ghost">I disagree — dismiss this</Btn>
                </form>
              )}
            </Card>
          );
        })}
      </div>
    </Shell>
  );
}
