import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { diagnosticQueue, nextDiagnosticQuestion } from "@/lib/engine/adaptive";
import { diagnosticFindings } from "@/lib/engine/learner";
import { Bar, Card, H1, H2, LinkBtn, Shell } from "@/components/ui";
import { QuestionCard } from "@/components/question";

const outcomeLabel = {
  demonstrated: ["Demonstrated", "text-success-fg"],
  possible_guess: ["Possible guess", "text-warning-fg"],
  possible_misconception: ["Possible misconception", "text-danger-fg"],
  knowledge_gap: ["Knowledge gap", "text-danger-fg"],
  unclear_question: ["Unclear question", "text-muted"],
} as const;

export default async function Diagnostic() {
  const user = await requireRole("student");
  const db = (await loadStudentDB(user.id));
  const q = nextDiagnosticQuestion(db, user.id);
  const total = diagnosticQueue().length;
  const findings = diagnosticFindings(db, user.id);

  return (
    <Shell user={user}>
      <div className="mx-auto max-w-2xl">
        {q ? (
          <>
            <H1>Diagnostic</H1>
            <p className="mb-3 text-sm text-muted">Question {findings.length + 1} of {total}. This is not graded — it helps Fahm find where to start. Be honest about your confidence.</p>
            <Bar value={findings.length / total} />
            <Card className="mt-4"><QuestionCard q={q} context="diagnostic" /></Card>
          </>
        ) : (
          <>
            <H1>Your starting profile</H1>
            <p className="mb-4 text-sm text-muted">Each result is preliminary — one question per concept is limited evidence, so Fahm will keep refining these as you practise.</p>
            <Card>
              <ul className="divide-y divide-line">
                {findings.map((f) => {
                  const [label, tone] = outcomeLabel[f.outcome];
                  return (
                    <li key={f.conceptId} className="py-3">
                      <div className="flex items-center justify-between"><span className="font-medium">{f.conceptName}</span><span className={`text-sm font-medium ${tone}`}>{label}</span></div>
                      <p className="text-sm text-muted">{f.note}</p>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <div className="mt-4"><H2>Next</H2><LinkBtn href="/student">See my personalised plan</LinkBtn></div>
          </>
        )}
      </div>
    </Shell>
  );
}
