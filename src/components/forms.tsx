"use client";

import { useActionState } from "react";
import { askTutor, joinClass, login, register } from "@/app/actions";
import { Btn, inputCls } from "./primitives";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, action, pending] = useActionState(mode === "login" ? login : register, null as { error?: string } | null);
  return (
    <form action={action} className="space-y-3">
      {mode === "register" && (
        <>
          <input name="name" placeholder="Full name" required className={inputCls} />
          <select name="role" className={inputCls} defaultValue="student">
            <option value="student">I am a student</option>
            <option value="instructor">I am an instructor</option>
          </select>
        </>
      )}
      <input name="email" type="email" placeholder="Email" required className={inputCls} />
      <input name="password" type="password" placeholder="Password (8+ characters)" required minLength={mode === "register" ? 8 : 1} className={inputCls} />
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <Btn disabled={pending} className="w-full">{pending ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</Btn>
    </form>
  );
}

export function JoinClassForm() {
  const [state, action, pending] = useActionState(joinClass, null as { message?: string } | null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input name="code" placeholder="Class code" required className={`${inputCls} max-w-40 uppercase`} />
      <Btn disabled={pending}>Join class</Btn>
      {state?.message && <span className="text-sm text-muted">{state.message}</span>}
    </form>
  );
}

export function TutorForm({ concepts }: { concepts: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(askTutor, null as { answer?: string; provider?: string; error?: string } | null);
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-3">
        <select name="conceptId" className={inputCls} defaultValue="">
          <option value="">Any topic</option>
          {concepts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <textarea name="question" required rows={3} placeholder="Ask about a concept, a mistake, or a problem you're stuck on…" className={inputCls} />
        <Btn disabled={pending}>{pending ? "Thinking…" : "Ask tutor"}</Btn>
      </form>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.answer && (
        <div className="whitespace-pre-wrap rounded-lg bg-brand-soft p-4 text-sm">
          {state.answer}
          <p className="mt-2 text-xs text-muted">Answered by: {state.provider}</p>
        </div>
      )}
    </div>
  );
}
