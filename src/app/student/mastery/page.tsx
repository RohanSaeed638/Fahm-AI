import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { topoOrder, conceptById } from "@/lib/curriculum";
import { effectiveP, estimateConfidence, stateMap, statusOf } from "@/lib/engine/learner";
import { Bar, Card, H1, Shell, StatusBadge, pct } from "@/components/ui";

export default async function Mastery() {
  const user = await requireRole("student");
  const states = stateMap((await loadStudentDB(user.id)), user.id);
  return (
    <Shell user={user}>
      <H1>Concept mastery map</H1>
      <p className="mb-4 text-sm text-muted">Estimates come from your answers (weighted by guesses and hints) and fade slowly if you stop practising. “Evidence” shows how much data backs each number.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {topoOrder().map((c) => {
          const s = states.get(c.id);
          const p = effectiveP(s);
          return (
            <Card key={c.id}>
              <div className="flex items-center justify-between"><h2 className="font-semibold">{c.name}</h2><StatusBadge status={statusOf(s)} /></div>
              <div className="my-3"><Bar value={p} tone={p < 0.5 ? "warn" : "brand"} /></div>
              <p className="text-sm text-muted">Mastery {pct(p)} · Evidence {pct(estimateConfidence(s))} · {s ? `${s.correct} correct / ${s.incorrect} incorrect` : "no attempts"}</p>
              {c.prerequisites.length > 0 && (
                <p className="mt-1 text-xs text-muted">Requires: {c.prerequisites.map((id) => `${conceptById(id).name} (${pct(effectiveP(states.get(id)))})`).join(", ")}</p>
              )}
            </Card>
          );
        })}
      </div>
    </Shell>
  );
}
