import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { hasDiagnostic, recommend } from "@/lib/engine/adaptive";
import { conceptById, misconceptionById } from "@/lib/curriculum";
import { findQuestion } from "@/lib/engine/bank";
import { statusOf, stateMap, effectiveP } from "@/lib/engine/learner";
import { grade } from "@/lib/grading";
import { Bar, Card, Code, H1, Illustration, LinkBtn, Shell, StatusBadge, pct } from "@/components/ui";
import { QuestionCard } from "@/components/question";
import { RichText } from "@/components/rich-text";

export const metadata = { title: "Practice" };

const Tick = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const Cross = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>;
const Flag = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.01" /></svg>;

export default async function Practice({ searchParams }: PageProps<"/student/practice">) {
  const user = await requireRole("student");
  const db = await loadStudentDB(user.id);
  if (!user.profile) redirect("/student/onboarding");
  if (!hasDiagnostic(db, user.id)) redirect("/student/diagnostic");

  const sp = await searchParams;
  const fb = typeof sp.feedback === "string" ? sp.feedback : undefined;
  const attempt = fb ? db.attempts.find((a) => a.id === fb && a.userId === user.id) : undefined; // only own attempts

  if (attempt) {
    const q = findQuestion(db, attempt.questionId)!;
    const given = attempt.response ?? attempt.optionId;
    const shownAnswer = q.kind === "mcq" ? (q.options.find((o) => o.id === given)?.text ?? given) : given;
    const matched = grade(q, given);
    const mis = matched.misconceptionId && !attempt.correct ? misconceptionById(matched.misconceptionId) : undefined;
    const states = stateMap(db, user.id);
    const c = conceptById(attempt.conceptId);
    const unclear = attempt.confidence === "unclear";
    const tone = unclear ? "bg-foreground/10 text-muted" : attempt.correct ? "bg-success/15 text-success-fg ring-1 ring-success/40" : "bg-warning/15 text-warning-fg ring-1 ring-warning/40";
    const now = effectiveP(states.get(c.id));

    return (
      <Shell user={user}>
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex items-center gap-3">
            <span className={`grid h-11 w-11 place-items-center rounded-full ${tone}`}>{unclear ? <Flag /> : attempt.correct ? <Tick /> : <Cross />}</span>
            <H1>{unclear ? "Thanks for flagging that" : attempt.correct ? "Correct" : "Not quite"}</H1>
          </div>
          <Card className={!unclear && attempt.correct ? "!border-success/40" : ""}>
            {q.code && <Code>{q.code}</Code>}
            <p className={`${q.code ? "mt-3 " : ""}text-sm`}><b>Your answer:</b> <code className="font-mono">{shownAnswer}</code></p>
            {!attempt.correct && <p className="text-sm"><b>Correct answer:</b> <code className="font-mono">{q.answerText}</code></p>}
            <RichText text={q.explanation} className="mt-3 text-sm" />
            {unclear && <p className="mt-2 text-sm text-muted">This answer is not counted toward your mastery. Instructors can review unclear questions.</p>}
          </Card>
          {mis && (
            <Card className="!border-warning/40 !bg-warning/10">
              <p className="text-sm font-semibold text-warning-fg">Possible misconception: {mis.name}</p>
              <p className="mt-1 text-sm">{mis.description} This is a hypothesis from one answer — the next question will help confirm or rule it out.</p>
              <p className="mt-1 text-sm text-muted">Suggested approach: {mis.intervention}</p>
            </Card>
          )}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium">{c.name}</span>
              <span className="flex items-center gap-2 text-muted">mastery estimate {pct(attempt.pBefore)} → <b className="text-foreground">{pct(now)}</b> <StatusBadge status={statusOf(states.get(c.id))} /></span>
            </div>
            <div className="mt-3"><Bar value={now} /></div>
          </Card>
          <div className="flex flex-wrap gap-3">
            <LinkBtn href="/student/practice">Next activity</LinkBtn>
            {!attempt.correct && <Link href={`/student/lesson/${c.id}`} className="btn btn-ghost">Review the lesson</Link>}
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
        {sp.invalid && <p role="alert" className="mb-3 rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger-fg">That answer couldn&apos;t be read — please enter a valid answer (a number for numeric questions).</p>}
        {rec.question ? (
          <>
            <div className="mb-4 rounded-2xl border border-brand/30 bg-brand/10 p-4 text-sm">
              <p className="font-semibold">{rec.title}</p>
              <p className="mt-1 text-muted">Why this: {rec.why}</p>
              {rec.question.id.startsWith("c-") && <p className="mt-1 text-muted">Written by your instructor.</p>}
            </div>
            <Card><QuestionCard q={rec.question} context="practice" /></Card>
          </>
        ) : (
          <Card className="text-center">
            <Illustration name="growth" className="mx-auto mb-5 h-52 max-w-xs [&_img]:h-full [&_img]:object-contain" sizes="320px" />
            <p className="text-xl font-semibold">{rec.title}</p>
            <p className="mt-1 text-muted">{rec.why}</p>
            <p className="mt-2 text-sm text-muted">{rec.next}</p>
            <div className="mt-5"><LinkBtn href="/student/mastery" variant="ghost">See your mastery map</LinkBtn></div>
          </Card>
        )}
      </div>
    </Shell>
  );
}
