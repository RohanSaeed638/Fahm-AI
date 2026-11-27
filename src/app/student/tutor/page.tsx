import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { concepts } from "@/lib/curriculum";
import { H1, Shell } from "@/components/ui";
import { TutorChat } from "@/components/forms";

export const metadata = { title: "AI tutor" };

export default async function Tutor() {
  const user = await requireRole("student");
  const db = await loadStudentDB(user.id);
  const history = db.tutorMessages.slice(-6).map((m) => ({ id: m.id, question: m.question, answer: m.answer, provider: m.provider }));
  return (
    <Shell user={user}>
      <div className="mx-auto max-w-3xl">
        <H1>AI tutor</H1>
        <p className="mb-4 text-sm text-muted">
          Guides with hints and questions rather than handing over answers. Set <code className="rounded bg-foreground/10 px-1.5 py-0.5 font-mono text-xs">ANTHROPIC_API_KEY</code> for free-form answers; without it, the tutor falls back to curated lesson content.
        </p>
        <TutorChat name={user.name} concepts={concepts.map((c) => ({ id: c.id, name: c.name }))} history={history} />
      </div>
    </Shell>
  );
}
