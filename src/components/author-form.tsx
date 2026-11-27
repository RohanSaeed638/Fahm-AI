"use client";

import { startTransition, useActionState, useState } from "react";
import { createQuestion, type AuthorState } from "@/app/actions";
import { Btn, inputCls } from "./primitives";

interface Props {
  classId: string;
  concepts: { id: string; name: string }[];
  misconceptions: { id: string; name: string; conceptId: string }[];
}

export function AuthorForm({ classId, concepts, misconceptions }: Props) {
  const [state, action, pending] = useActionState(createQuestion, null as AuthorState | null);
  const [kind, setKind] = useState<"mcq" | "short" | "numeric">("mcq");
  const [conceptId, setConceptId] = useState(concepts[0]?.id ?? "");
  const label = "block space-y-1 text-sm font-medium";
  const own = misconceptions.filter((m) => m.conceptId === conceptId);
  const other = misconceptions.filter((m) => m.conceptId !== conceptId);
  const misSelect = (name: string) => (
    <select name={name} defaultValue="" className={inputCls} aria-label="Misconception this answer signals">
      <option value="">— no misconception —</option>
      <optgroup label="This concept">{own.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>
      <optgroup label="Other concepts">{other.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>
    </select>
  );

  return (
    // Submit through a transition instead of the form `action` prop: React resets uncontrolled fields after an
    // `action` form completes, which would wipe the instructor's whole question whenever validation fails.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); // include which button was pressed
        startTransition(() => action(data));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="classId" value={classId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>Concept
          <select name="conceptId" value={conceptId} onChange={(e) => setConceptId(e.target.value)} className={inputCls}>
            {concepts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className={label}>Type
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={inputCls}>
            <option value="mcq">Multiple choice</option>
            <option value="short">Short answer</option>
            <option value="numeric">Numeric</option>
          </select>
        </label>
        <label className={label}>Difficulty
          <select name="difficulty" defaultValue="2" className={inputCls}>
            <option value="1">1 — easy</option><option value="2">2 — medium</option><option value="3">3 — hard</option>
          </select>
        </label>
      </div>
      <label className={label}>Question
        <textarea name="prompt" required rows={2} maxLength={500} className={inputCls} placeholder="What does this code print?" />
      </label>
      <label className={label}>Code (optional)
        <textarea name="code" rows={4} maxLength={1500} className={`${inputCls} font-mono`} />
      </label>

      {kind === "mcq" && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Options — tick the correct one; tag wrong options with the misconception they reveal</legend>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[auto_1fr_1fr]">
              <input type="radio" name="correct" value={i} defaultChecked={i === 0} aria-label={`Option ${i + 1} is correct`} />
              <input name={`opt${i}`} placeholder={`Option ${i + 1}${i < 2 ? " (required)" : ""}`} className={inputCls} />
              {misSelect(`optM${i}`)}
            </div>
          ))}
        </fieldset>
      )}

      {kind === "short" && (
        <label className={label}>Accepted answers (one per line)
          <textarea name="accepted" rows={3} className={inputCls} placeholder={"parameter\nparameters"} />
        </label>
      )}

      {kind === "numeric" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Correct answer<input name="numAnswer" inputMode="decimal" className={inputCls} /></label>
          <label className={label}>Tolerance (± allowed)<input name="tolerance" inputMode="decimal" defaultValue="0" className={inputCls} /></label>
        </div>
      )}

      {kind !== "mcq" && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Wrong-answer rules (optional) — a specific wrong answer that signals a misconception</legend>
          {[1, 2, 3].map((i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-2">
              <input name={`rule${i}`} placeholder="Wrong answer, e.g. 20" className={inputCls} />
              {misSelect(`ruleM${i}`)}
            </div>
          ))}
        </fieldset>
      )}

      <label className={label}>Explanation shown after answering
        <textarea name="explanation" required rows={2} className={inputCls} />
      </label>
      <label className={label}>Hint
        <input name="hint" required className={inputCls} />
      </label>

      {state?.errors && (
        <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger-fg">
          <p className="font-semibold">Fix these before saving:</p>
          <ul className="list-inside list-disc">{state.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      {state?.warnings && state.warnings.length > 0 && (
        <ul className="list-inside list-disc rounded-lg bg-warning/10 p-3 text-sm text-warning-fg">{state.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      )}

      <div className="flex gap-2">
        <Btn name="intent" value="publish" disabled={pending}>{pending ? "Checking…" : "Validate & publish to class"}</Btn>
        <Btn name="intent" value="draft" disabled={pending} variant="ghost">Validate & save draft</Btn>
      </div>
    </form>
  );
}
