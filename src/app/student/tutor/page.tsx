import { requireRole } from "@/lib/auth";
import { readDB } from "@/lib/store";
import { concepts } from "@/lib/curriculum";
import { Card, H1, H2, Shell } from "@/components/ui";
import { TutorForm } from "@/components/forms";

export default async function Tutor() {
  const user = await requireRole("student");
  const past = readDB().tutorMessages.filter((m) => m.userId === user.id).slice(-5).reverse();
  return (
    <Shell user={user}>
      <div className="mx-auto max-w-2xl space-y-4">
        <H1>AI tutor</H1>
        <p className="text-sm text-muted">The tutor knows your mastery estimates, active misconceptions and which explanations you have already seen, and tries to guide you rather than hand over answers. Set <code>ANTHROPIC_API_KEY</code> to enable free-form answers; without it, it falls back to curated lesson content.</p>
        <Card><TutorForm concepts={concepts.map((c) => ({ id: c.id, name: c.name }))} /></Card>
        {past.length > 0 && (
          <Card>
            <H2>Recent questions</H2>
            <ul className="space-y-3 text-sm">
              {past.map((m) => <li key={m.id}><b>{m.question}</b><p className="whitespace-pre-wrap text-muted">{m.answer}</p></li>)}
            </ul>
          </Card>
        )}
      </div>
    </Shell>
  );
}
