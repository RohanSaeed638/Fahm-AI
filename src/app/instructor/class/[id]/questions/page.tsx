import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadClassDB } from "@/lib/store";
import { itemStats } from "@/lib/engine/analytics";
import { concepts, conceptById, misconceptionById, misconceptions } from "@/lib/curriculum";
import { changeQuestionStatus, removeDraftQuestion } from "@/app/actions";
import { AuthorForm } from "@/components/author-form";
import { AiGenerateForm } from "@/components/ai-generate-form";
import { RichText } from "@/components/rich-text";
import { Btn, Card, Code, H1, H2, Pill, Shell, pct } from "@/components/ui";

const badge: Record<string, string> = {
  draft: "bg-foreground/10 text-muted",
  published: "bg-success/15 text-success-fg",
  retired: "bg-warning/15 text-warning-fg",
};
const kindLabel = { mcq: "Multiple choice", short: "Short answer", numeric: "Numeric" } as const;

export default async function QuestionsPage({ params, searchParams }: PageProps<"/instructor/class/[id]/questions">) {
  const user = await requireRole("instructor");
  const { id } = await params;
  const sp = await searchParams;
  const db = await loadClassDB(id, user.id); // null unless the class belongs to this instructor
  if (!db) notFound();
  const cls = db.classes[0];
  const stats = itemStats(db);
  const list = [...db.authored].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const act = (qid: string, status: string, label: string, subtle = true) => (
    <form action={changeQuestionStatus}>
      <input type="hidden" name="classId" value={cls.id} />
      <input type="hidden" name="id" value={qid} />
      <input type="hidden" name="status" value={status} />
      <Btn variant={subtle ? "ghost" : "primary"}>{label}</Btn>
    </form>
  );

  return (
    <Shell user={user}>
      <Link href={`/instructor/class/${cls.id}`} className="text-sm text-link">← {cls.name}</Link>
      <H1>Questions for {cls.name}</H1>
      <p className="mb-4 text-sm text-muted">
        Every question is checked before it can be saved: the answer key must grade correctly, options must be distinct, explanation and hint are required, and duplicates are rejected.
        Published questions join the pool the adaptive engine draws from for your students. Published questions can&apos;t be edited (learners&apos; evidence refers to them) — retire and replace instead.
      </p>
      {sp.saved && <p role="status" className="mb-3 rounded-lg bg-success/15 p-3 text-sm text-success-fg">Question saved as {String(sp.saved)}.</p>}
      {sp.error && <p role="alert" className="mb-3 rounded-lg bg-danger/10 p-3 text-sm text-danger-fg">Could not publish: {String(sp.error)}</p>}

      <div className="space-y-3">
        {list.length === 0 && <Card><p className="text-sm text-muted">No questions yet. Write your first one below.</p></Card>}
        {list.map((a) => {
          const q = a.question;
          const s = stats.get(q.id);
          return (
            <Card key={a.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge[a.status]}`}>{a.status}</span>
                <span className="text-sm font-medium">{conceptById(q.conceptId).name}</span>
                {q.source === "ai" && <Pill tone="brand">AI-generated</Pill>}
                <span className="text-xs text-muted">{kindLabel[q.kind]} · difficulty {q.difficulty}</span>
              </div>
              <RichText text={q.prompt} className="mt-2 text-sm" />
              {q.code && <div className="mt-2"><Code>{q.code}</Code></div>}
              <p className="mt-2 text-sm text-muted">Answer: <code>{q.answerText}</code></p>
              {q.source === "ai" && a.status === "draft" && (
                <p className="mt-2 rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning-fg">
                  AI draft — structure was checked automatically, but the answer is <b>not</b> verified. Work through it yourself (trace any code) before publishing.
                </p>
              )}
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer font-medium text-link">Review details</summary>
                <div className="mt-2 space-y-2 text-muted">
                  {q.kind === "mcq" && (
                    <ul className="space-y-1">
                      {q.options.map((o) => (
                        <li key={o.id}>
                          <span className={o.id === q.correctId ? "font-semibold text-success-fg" : ""}>{o.id === q.correctId ? "✓" : "•"} {o.text}</span>
                          {o.misconceptionId && <span> — signals “{misconceptionById(o.misconceptionId).name}”</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {q.kind !== "mcq" && (q.patterns ?? []).length > 0 && (
                    <ul className="space-y-1">
                      {q.patterns!.map((p) => <li key={p.match}>Wrong answer <code>{p.match.replace(/^\^|\$$/g, "")}</code> signals “{misconceptionById(p.misconceptionId).name}”</li>)}
                    </ul>
                  )}
                  <p><b className="text-foreground">Explanation:</b> {q.explanation}</p>
                  <p><b className="text-foreground">Hint:</b> {q.hint}</p>
                </div>
              </details>
              {a.status !== "draft" && (
                <p className="mt-1 text-sm text-muted">
                  {s && s.attempts > 0
                    ? `${s.attempts} attempt(s) · ${pct(s.correctRate)} correct${s.unclear ? ` · ${s.unclear} flagged unclear` : ""}${s.topWrong ? ` · most common wrong answer: ${s.topWrong}` : ""}`
                    : "No attempts yet."}
                </p>
              )}
              {s && s.unclear >= 2 && <p className="mt-1 text-sm text-warning-fg">Several students found this question unclear — consider retiring and rewording it.</p>}
              {s && s.attempts >= 5 && (s.correctRate < 0.2 || s.correctRate > 0.95) && (
                <p className="mt-1 text-sm text-warning-fg">{s.correctRate < 0.2 ? "Almost nobody gets this right — check the key or the difficulty." : "Almost everybody gets this right — it may be too easy to be informative."}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {a.status === "draft" && act(a.id, "published", "Publish", false)}
                {a.status === "published" && act(a.id, "retired", "Retire")}
                {a.status === "retired" && act(a.id, "published", "Re-publish")}
                {a.status === "draft" && (
                  <form action={removeDraftQuestion}>
                    <input type="hidden" name="classId" value={cls.id} />
                    <input type="hidden" name="id" value={a.id} />
                    <Btn variant="danger">Delete draft</Btn>
                  </form>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="mt-6">
        <H2>Draft with AI</H2>
        <p className="mb-3 text-sm text-muted">
          The model proposes; you decide. Each draft is checked by the same validator as hand-written questions, saved as a draft, and never reaches students until you publish it.
        </p>
        <AiGenerateForm classId={cls.id} concepts={concepts.map((c) => ({ id: c.id, name: c.name }))} configured={Boolean(process.env.ANTHROPIC_API_KEY)} />
      </Card>

      <Card className="mt-6">
        <H2>Write a question</H2>
        <AuthorForm
          classId={cls.id}
          concepts={concepts.map((c) => ({ id: c.id, name: c.name }))}
          misconceptions={misconceptions.map((m) => ({ id: m.id, name: m.name, conceptId: m.conceptId }))}
        />
      </Card>
    </Shell>
  );
}
