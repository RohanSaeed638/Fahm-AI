import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";

export default async function Landing() {
  const u = await currentUser();
  if (u) redirect(u.role === "student" ? "/student" : "/instructor");
  const pillars = [
    ["Learner model", "Concept-level mastery estimated with Bayesian Knowledge Tracing — from evidence, never a single quiz."],
    ["Misconception detection", "Wrong answers are diagnosed, not just marked. Fahm finds why you struggle and tracks it until it is resolved."],
    ["Adaptive path", "The next activity is chosen from mastery, prerequisites and misconceptions — and always explained."],
    ["Instructor insight", "See class-wide misconceptions, struggling concepts, and who needs help — and stay in control."],
  ];
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-16">
      <p className="text-sm font-semibold uppercase tracking-wide text-brand">Fahm AI</p>
      <h1 className="mt-2 max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">Learning that understands <span className="text-brand">you</span>.</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">An adaptive learning platform that works out what you know, what you are missing, why you are stuck, and what to learn next.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/register" className="rounded-lg bg-brand px-5 py-2.5 font-medium text-white">Get started</Link>
        <Link href="/login" className="rounded-lg border border-line bg-card px-5 py-2.5 font-medium">Log in</Link>
      </div>
      <div className="mt-14 grid gap-4 sm:grid-cols-2">
        {pillars.map(([t, d]) => (
          <div key={t} className="rounded-xl border border-line bg-card p-5">
            <h2 className="font-semibold">{t}</h2>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </div>
      <p className="mt-10 text-sm text-muted">Launch course: Python Fundamentals → Functions.</p>
    </main>
  );
}
