import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { readDB } from "@/lib/store";
import { hasDiagnostic, recommend } from "@/lib/engine/adaptive";
import { conceptById, misconceptionById, questionById } from "@/lib/curriculum";
import { statusOf, stateMap, effectiveP } from "@/lib/engine/learner";
import { Card, Code, H1, LinkBtn, Shell, StatusBadge, pct } from "@/components/ui";
import { QuestionCard } from "@/components/question";

export default async function Practice({ searchParams }: PageProps<"/student/practice">) {
  const user = await requireRole("student");
  const db = readDB();
  if (!user.profile) redirect("/student/onboarding");
  if (!hasDiagnostic(db, user.id)) redirect("/student/diagnostic");

  const sp = await searchParams;
  const fb = typeof sp.feedback === "string" ? sp.feedback : undefined;
  const attempt = fb ? db.attempts.find((a) => a.id === fb && a.userId === user.id) : undefined; // only own attempts

  if (attempt) {
    const q = questionById(attempt.questionId);
    const chosen = q.options.find((o) => o.id === attempt.optionId)!;
    const mis = chosen.misconceptionId && !attempt.correct ? misconceptionById(chosen.misconceptionId) : undefined;
    const states = stateMap(db, user.id);
    const c = conceptById(attempt.conceptId);
    return (
      <Shell user={user}>
        <div className="mx-auto max-w-2xl space-y-4">
          <H1>{attempt.confidence === "unclear" ? "Thanks for flagging that" : attempt.correct ? "Correct" : "Not quite"}</H1>
          <Card>
            {q.code && <Code>{q.code}</Code>}
            <p className="mt-3 text-sm"><b>Your answer:</b> <code>{chosen.text}</code></p>
            {!attempt.correct && <p className="text-sm"><b>Correct answer:</b> <code>{q.options.find((o) => o.id === q.correctId)!.text}</code></p>}
            <p className="mt-2 text-sm">{q.explanation}</p>
            {attempt.confidence === "unclear" && <p className="mt-2 text-sm text-muted">This answer is not counted toward your mastery. Instructors can review unclear questions.</p>}
          </Card>
          {mis && (
            <Card className="border-amber-300 bg-amber-50">
              <p className="text-sm font-semibold">Possible misconception: {mis.name}</p>
              <p className="mt-1 text-sm">{mis.description} This is a hypothesis from one answer — the next question will help confirm or rule it out.</p>
              <p className="mt-1 text-sm text-muted">Suggested approach: {mis.intervention}</p>
            </Card>
          )}
          <Card>
            <p className="flex items-center gap-2 text-sm">{c.name}: mastery estimate {pct(attempt.pBefore)} → <b>{pct(effectiveP(states.get(c.id)))}</b> <StatusBadge status={statusOf(states.get(c.id))} /></p>
          </Card>
          <div className="flex gap-3">
            <LinkBtn href="/student/practice">Next activity</LinkBtn>
            {!attempt.correct && <Link href={`/student/lesson/${c.id}`} className="rounded-lg border border-line bg-card px-4 py-2 text-sm">Review the lesson</Link>}
          </div>
        </div>
      </Shell>
    );
  }

  const rec = recommend(db, user.id);
  if (rec.kind === "reteach") redirect(`/student/lesson/${rec.conceptId}`);
  return (
    <Shell user={user}>
      <div className="mx-auto max-w-2xl">
        <H1>Practice</H1>
        {rec.question ? (
          <>
            <Card className="mb-4 bg-brand-soft text-sm">
              <p><b>{rec.title}</b></p>
              <p className="mt-1 text-muted">Why this: {rec.why}</p>
            </Card>
            <Card><QuestionCard q={rec.question} context="practice" /></Card>
          </>
        ) : (
          <Card><p>{rec.why}</p><p className="mt-2 text-sm text-muted">{rec.next}</p></Card>
        )}
      </div>
    </Shell>
  );
}
