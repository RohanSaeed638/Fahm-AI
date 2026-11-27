import { submitAnswer } from "@/app/actions";
import type { Question } from "@/lib/types";
import { Btn } from "./primitives";
import { Code } from "./ui";
import { RichText } from "./rich-text";

export function QuestionCard({ q, context }: { q: Question; context: "diagnostic" | "practice" }) {
  return (
    <form action={submitAnswer} className="space-y-5">
      <input type="hidden" name="questionId" value={q.id} />
      <input type="hidden" name="context" value={context} />
      <RichText text={q.prompt} className="text-lg font-medium leading-snug" />
      {q.code && <Code>{q.code}</Code>}

      {q.kind === "mcq" ? (
        <fieldset className="space-y-2.5">
          <legend className="sr-only">Answer options</legend>
          {q.options.map((o) => (
            <label
              key={o.id}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-foreground/[0.03] p-3.5 transition hover:border-brand/60 hover:bg-brand/10 has-[:checked]:border-brand has-[:checked]:bg-brand/15 has-[:checked]:shadow-[0_0_0_1px] has-[:checked]:shadow-brand has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
            >
              <input type="radio" name="optionId" value={o.id} required className="h-4 w-4 accent-[var(--brand-primary)]" />
              <span className="font-mono text-sm">{o.text}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <label className="block text-sm">
          <span className="sr-only">Your answer</span>
          <input
            name="response" required maxLength={200} autoComplete="off"
            inputMode={q.kind === "numeric" ? "decimal" : "text"}
            placeholder={q.kind === "numeric" ? "Type a number" : "Type your answer"}
            className="field max-w-xs font-mono"
          />
        </label>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
        <label className="flex items-center gap-2 text-muted">
          How confident are you?
          <select name="confidence" defaultValue="unsure" className="field !w-auto !py-1.5">
            <option value="sure">Sure</option>
            <option value="unsure">Not sure</option>
            <option value="guess">Just guessing</option>
            <option value="unclear">I didn&apos;t understand the question</option>
          </select>
        </label>
        {context === "practice" && (
          <details className="text-muted">
            <summary className="cursor-pointer font-medium text-link">Need a hint?</summary>
            <p className="mt-2 rounded-lg bg-accent/10 px-3 py-2 text-foreground">{q.hint}</p>
            <label className="mt-2 flex items-center gap-2"><input type="checkbox" name="usedHint" value="1" className="accent-[var(--brand-primary)]" /> I used the hint</label>
          </details>
        )}
      </div>
      <Btn className="w-full sm:w-auto sm:min-w-44">Submit answer</Btn>
    </form>
  );
}
