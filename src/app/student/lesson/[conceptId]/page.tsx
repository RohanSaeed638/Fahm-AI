import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { concepts, conceptById } from "@/lib/curriculum";
import { showExplanation } from "@/app/actions";
import { Btn, Card, Code, Eyebrow, H1, H2, Illustration, Shell } from "@/components/ui";
import { RichText } from "@/components/rich-text";

const VARIANTS = [
  ["simple", "Simple explanation"],
  ["stepByStep", "Step-by-step"],
  ["analogy", "Analogy"],
] as const;

export default async function Lesson({ params, searchParams }: PageProps<"/student/lesson/[conceptId]">) {
  const user = await requireRole("student");
  const { conceptId } = await params;
  const sp = await searchParams;
  if (!concepts.some((c) => c.id === conceptId)) notFound();
  const c = conceptById(conceptId);
  const db = (await loadStudentDB(user.id));

  const shown = db.explanationsShown.filter((e) => e.userId === user.id && e.conceptId === c.id).map((e) => e.variant);
  const requested = typeof sp.variant === "string" ? sp.variant : undefined;
  // Prefer an explanation style the learner has not seen yet.
  const current = (VARIANTS.find(([v]) => v === requested)?.[0]) ?? VARIANTS.find(([v]) => !shown.includes(v))?.[0] ?? "simple";

  return (
    <Shell user={user}>
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center gap-5">
          <div className="min-w-0 flex-1">
            <Eyebrow>{c.topic}</Eyebrow>
            <H1>{c.name}</H1>
            <RichText text={c.summary} className="text-muted" />
            {c.prerequisites.length > 0 && (
              <p className="mt-2 text-sm text-muted">Builds on: {c.prerequisites.map((p) => conceptById(p).name).join(", ")}</p>
            )}
          </div>
          <Illustration name="robot" className="hidden h-36 w-36 shrink-0 sm:block [&_img]:h-full [&_img]:object-contain" sizes="144px" />
        </div>
        <Card>
          <H2>{VARIANTS.find(([v]) => v === current)![1]}</H2>
          <RichText text={c.explanations[current]} className="text-sm" />
        </Card>
        <Card>
          <H2>Worked example: {c.example.title}</H2>
          <Code>{c.example.code}</Code>
          <RichText text={c.example.walkthrough} className="mt-3 text-sm" />
        </Card>
        <Card>
          <p className="mb-2 text-sm text-muted">Still unclear? Try a different style{shown.length ? ` (seen: ${shown.length} of 3)` : ""}:</p>
          <div className="flex flex-wrap gap-2">
            {VARIANTS.filter(([v]) => v !== current).map(([v, label]) => (
              <form key={v} action={showExplanation}>
                <input type="hidden" name="conceptId" value={c.id} />
                <input type="hidden" name="variant" value={v} />
                <Btn variant="ghost">{label}</Btn>
              </form>
            ))}
          </div>
        </Card>
        {/* records the explanation style shown so Fahm avoids repeating one that failed */}
        <form action={showExplanation}>
          <input type="hidden" name="conceptId" value={c.id} />
          <input type="hidden" name="variant" value={current} />
          <input type="hidden" name="next" value="practice" />
          <Btn>Got it — back to practice</Btn>
        </form>
      </div>
    </Shell>
  );
}
