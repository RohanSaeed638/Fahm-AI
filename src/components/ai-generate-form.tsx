"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect } from "react";
import { generateQuestionDrafts, type GenerateState } from "@/app/actions";
import { Btn, inputCls } from "./primitives";

interface Props {
  classId: string;
  concepts: { id: string; name: string }[];
  /** false when the server has no model credentials */
  configured: boolean;
}

export function AiGenerateForm({ classId, concepts, configured }: Props) {
  const router = useRouter();
  const [state, action, pending] = useActionState(generateQuestionDrafts, null as GenerateState | null);
  const label = "block space-y-1.5 text-sm font-medium";

  // new drafts were saved on the server: refresh the list above
  useEffect(() => {
    if (state?.saved) router.refresh();
  }, [state, router]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data)); // submit through a transition so the fields keep their values
      }}
      className="space-y-4"
    >
      <input type="hidden" name="classId" value={classId} />
      <div className="grid gap-3 sm:grid-cols-4">
        <label className={`${label} sm:col-span-2`}>Concept
          <select name="conceptId" className={inputCls} defaultValue={concepts[0]?.id}>
            {concepts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className={label}>Type
          <select name="kind" className={inputCls} defaultValue="mcq">
            <option value="mcq">Multiple choice</option>
            <option value="short">Short answer</option>
            <option value="numeric">Numeric</option>
          </select>
        </label>
        <label className={label}>Difficulty
          <select name="difficulty" className={inputCls} defaultValue="2">
            <option value="1">1 — easy</option><option value="2">2 — medium</option><option value="3">3 — hard</option>
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <label className={label}>How many
          <input name="count" type="number" min={1} max={5} defaultValue={3} className={inputCls} />
        </label>
        <label className={label}>Emphasis (optional)
          <input name="focus" maxLength={300} placeholder="e.g. mix up print and return in beginner-style code" className={inputCls} />
        </label>
      </div>

      {!configured && (
        <p className="rounded-lg bg-foreground/10 px-3 py-2 text-sm text-muted">
          AI drafting isn&apos;t enabled on this server. Set <code className="font-mono">ANTHROPIC_API_KEY</code> to turn it on; hand-written questions work either way.
        </p>
      )}
      {state?.error && <p role="alert" className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger-fg">{state.error}</p>}
      {state && !state.error && (
        <div role="status" className="space-y-2 text-sm">
          <p className={state.saved ? "rounded-lg bg-success/15 px-3 py-2 text-success-fg" : "rounded-lg bg-warning/10 px-3 py-2 text-warning-fg"}>
            {state.saved ? `${state.saved} draft${state.saved > 1 ? "s" : ""} saved — review them in the list above before publishing.` : "No drafts passed validation this time."}
          </p>
          {state.rejected && state.rejected.length > 0 && (
            <details className="text-muted">
              <summary className="cursor-pointer text-link">{state.rejected.length} suggestion{state.rejected.length > 1 ? "s" : ""} rejected by validation</summary>
              <ul className="mt-2 space-y-2">
                {state.rejected.map((r) => (
                  <li key={r.index}><b className="text-foreground">#{r.index}</b> “{r.prompt}” — {r.reasons.join("; ")}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <Btn disabled={pending || !configured}>{pending ? "Drafting…" : "Generate drafts"}</Btn>
    </form>
  );
}
