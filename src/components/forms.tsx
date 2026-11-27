"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { askTutor, joinClass, login, register } from "@/app/actions";
import { Btn, inputCls } from "./primitives";
import { RichText } from "./rich-text";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, action, pending] = useActionState(mode === "login" ? login : register, null as { error?: string } | null);
  const label = "block space-y-1.5 text-sm font-medium";
  return (
    <form action={action} className="space-y-4">
      {mode === "register" && (
        <>
          <label className={label}>Full name
            <input name="name" placeholder="Ada Lovelace" required autoComplete="name" className={inputCls} />
          </label>
          <label className={label}>I am a…
            <select name="role" className={inputCls} defaultValue="student">
              <option value="student">Student</option>
              <option value="instructor">Instructor</option>
            </select>
          </label>
        </>
      )}
      <label className={label}>Email
        <input name="email" type="email" placeholder="you@school.edu" required autoComplete="email" className={inputCls} />
      </label>
      <label className={label}>Password
        <input name="password" type="password" placeholder={mode === "register" ? "8+ characters" : "Your password"} required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "register" ? "new-password" : "current-password"} className={inputCls} />
      </label>
      {state?.error && <p role="alert" className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger-fg">{state.error}</p>}
      <Btn disabled={pending} className="w-full !py-3">{pending ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</Btn>
    </form>
  );
}

export function JoinClassForm() {
  const [state, action, pending] = useActionState(joinClass, null as { message?: string } | null);
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <input name="code" placeholder="Class code" required aria-label="Class code" className={`${inputCls} uppercase tracking-widest`} />
        <Btn disabled={pending} className="shrink-0">Join</Btn>
      </div>
      {state?.message && <p role="status" className="text-sm text-muted">{state.message}</p>}
    </form>
  );
}

/* ---------- AI tutor chat ---------- */

interface Msg { id: string; role: "user" | "ai"; text: string; provider?: string }

const CHIPS = ["Explain it a different way", "Give me a hint", "Quiz me on this", "Why was my answer wrong?"];

function TutorAvatar({ size = 36 }: { size?: number }) {
  return <Image src="/brand/tutor-avatar.png" alt="" aria-hidden width={size} height={size} className="shrink-0 rounded-full ring-2 ring-brand/50 shadow-[0_0_18px_-2px] shadow-brand" />;
}

export function TutorChat({ name, concepts, history }: { name: string; concepts: { id: string; name: string }[]; history: { id: string; question: string; answer: string; provider: string }[] }) {
  const [messages, setMessages] = useState<Msg[]>(() =>
    history.flatMap((m): Msg[] => [{ id: `${m.id}-q`, role: "user", text: m.question }, { id: `${m.id}-a`, role: "ai", text: m.answer, provider: m.provider }]),
  );
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    const data = new FormData(e.currentTarget); // read before clearing the field
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", text: q }]);
    setText("");
    setBusy(true);
    try {
      const res = await askTutor(null, data);
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "ai", text: res.answer ?? res.error ?? "Something went wrong.", provider: res.provider }]);
    } catch {
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "ai", text: "The tutor couldn't be reached. Please try again in a moment." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex h-[min(70vh,640px)] flex-col overflow-hidden">
      <div role="log" aria-live="polite" aria-label="Conversation with your AI tutor" className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <TutorAvatar size={40} />
          <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-line bg-surface/70 px-4 py-3">
            <p className="font-semibold">Hello, {name.split(" ")[0]}!</p>
            <p className="text-sm text-muted">How can I help you today? I know your mastery, your past mistakes and which explanations you&apos;ve already seen.</p>
          </div>
        </div>

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-gradient-to-br from-brand to-brand-2 px-4 py-2.5 text-sm text-white shadow-lg shadow-brand/20">{m.text}</p>
            </div>
          ) : (
            <div key={m.id} className="flex items-start gap-3">
              <TutorAvatar />
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-line bg-surface/70 px-4 py-3 text-sm">
                <RichText text={m.text} className="text-sm" />
                {m.provider && <p className="mt-2 text-xs text-muted">Answered by: {m.provider}</p>}
              </div>
            </div>
          ),
        )}

        {busy && (
          <div className="flex items-center gap-3" aria-label="Tutor is typing">
            <TutorAvatar />
            <div className="flex gap-1.5 rounded-2xl border border-line bg-surface/70 px-4 py-3.5"><span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" /></div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="space-y-3 border-t border-line bg-background/40 p-3 sm:p-4">
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Quick prompts">
          {CHIPS.map((c) => (
            <button key={c} type="button" onClick={() => setText(c)} className="shrink-0 rounded-full border border-line bg-surface/70 px-3.5 py-1.5 text-xs font-medium text-muted transition hover:border-brand hover:text-foreground">
              {c}
            </button>
          ))}
        </div>
        <label className="block text-xs font-medium text-muted">Topic
          <select name="conceptId" defaultValue="" className={`${inputCls} mt-1`}>
            <option value="">Any topic</option>
            {concepts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <textarea
            name="question" required rows={2} value={text} maxLength={800}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            placeholder="Ask about a concept, a mistake, or a problem you're stuck on…"
            aria-label="Your question"
            className={`${inputCls} resize-none`}
          />
          <Btn disabled={busy || !text.trim()} className="h-11 shrink-0">{busy ? "Thinking…" : "Ask tutor"}</Btn>
        </div>
      </form>
    </div>
  );
}
