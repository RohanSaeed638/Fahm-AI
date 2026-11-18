import { submitAnswer } from "@/app/actions";
import type { Question } from "@/lib/types";
import { Btn, Code } from "./ui";

export function QuestionCard({ q, context }: { q: Question; context: "diagnostic" | "practice" }) {
  return (
    <form action={submitAnswer} className="space-y-4">
      <input type="hidden" name="questionId" value={q.id} />
      <input type="hidden" name="context" value={context} />
      <p className="font-medium">{q.prompt}</p>
      {q.code && <Code>{q.code}</Code>}
      <fieldset className="space-y-2">
        <legend className="sr-only">Answer options</legend>
        {q.options.map((o) => (
          <label key={o.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line p-3 hover:bg-brand-soft has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
            <input type="radio" name="optionId" value={o.id} required />
            <span className="font-mono text-sm">{o.text}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          How confident are you?
          <select name="confidence" defaultValue="unsure" className="rounded border border-line bg-white px-2 py-1">
            <option value="sure">Sure</option>
            <option value="unsure">Not sure</option>
            <option value="guess">Just guessing</option>
            <option value="unclear">I didn&apos;t understand the question</option>
          </select>
        </label>
        {context === "practice" && (
          <details className="text-muted">
            <summary className="cursor-pointer text-brand">Need a hint?</summary>
            <p className="mt-1">{q.hint}</p>
            <label className="mt-1 flex items-center gap-2"><input type="checkbox" name="usedHint" value="1" /> I used the hint</label>
          </details>
        )}
      </div>
      <Btn>Submit answer</Btn>
    </form>
  );
}
