import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { conceptById } from "@/lib/curriculum";
import { Card, H1, Shell, pct } from "@/components/ui";

export default async function History() {
  const user = await requireRole("student");
  const attempts = (await loadStudentDB(user.id)).attempts.filter((a) => a.userId === user.id).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Shell user={user}>
      <H1>Learning history</H1>
      <Card>
        {attempts.length === 0 ? <p className="text-sm text-muted">No activity yet.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-muted"><tr><th className="py-1">When</th><th>Concept</th><th>Type</th><th>Result</th><th>Mastery</th></tr></thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="py-2">{new Date(a.at).toLocaleString()}</td>
                  <td>{conceptById(a.conceptId).name}</td>
                  <td className="capitalize">{a.context}</td>
                  <td>{a.confidence === "unclear" ? "Flagged unclear" : a.correct ? "✓ Correct" : "✗ Incorrect"}<span className="text-muted"> · {a.questionId.slice(0, 8)}</span></td>
                  <td>{pct(a.pBefore)} → {pct(a.pAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </Shell>
  );
}
