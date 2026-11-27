import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Eyebrow, Icon, Illustration, type ArtName, type IconName } from "@/components/ui";

const FEATURES: { art: ArtName; title: string; body: string }[] = [
  { art: "brain", title: "A learner model that remembers", body: "Concept-level mastery estimated with Bayesian Knowledge Tracing — from evidence across many answers, never one quiz." },
  { art: "books", title: "Finds why you're stuck", body: "Wrong answers are diagnosed, not just marked. Fahm tracks each misconception from suspected to resolved." },
  { art: "mountain", title: "A path that adapts", body: "The next activity comes from mastery, prerequisites and misconceptions — and always tells you why." },
  { art: "robot", title: "An AI tutor that knows you", body: "Guides with hints and questions instead of dumping answers, and never repeats an explanation that didn't work." },
  { art: "checklist", title: "Practice that fits", body: "Multiple choice, short answer and numeric questions, graded by rules — not by a chatbot's opinion." },
  { art: "growth", title: "Instructors stay in control", body: "Class-wide misconceptions, who needs help, your own questions — every recommendation is explainable." },
];

const STEPS: { icon: IconName; title: string; body: string }[] = [
  { icon: "target", title: "Assess", body: "A short diagnostic finds where you really are." },
  { icon: "star", title: "Diagnose", body: "Fahm separates gaps, slips, guesses and misconceptions." },
  { icon: "book", title: "Adapt", body: "Lessons and questions are picked for what you need next." },
  { icon: "chart", title: "Improve", body: "Mastery updates after every answer, and fades if you stop." },
];

export default async function Landing() {
  const u = await currentUser();
  if (u) redirect(u.role === "student" ? "/student" : u.role === "admin" ? "/admin" : "/instructor");

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-4">
        <Link href="/" aria-label="Fahm AI home"><Logo height={38} priority /></Link>
        <nav aria-label="Sections" className="ml-8 hidden items-center gap-6 text-sm text-muted md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#how" className="hover:text-foreground">How it works</a>
        </nav>
        <div className="ml-auto flex items-center gap-2.5">
          <ThemeToggle />
          <Link href="/login" className="btn btn-ghost hidden sm:inline-flex">Log in</Link>
          <Link href="/register" className="btn btn-primary">Get started</Link>
        </div>
      </header>

      <main className="flex-1">
        {/* ---------- hero ---------- */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-8 md:grid-cols-2 md:pt-14">
          <div>
            <Eyebrow>Adaptive learning intelligence</Eyebrow>
            <h1 className="mt-3 text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">
              Study smarter.<br />
              With an AI tutor that <span className="text-gradient">understands you.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              Fahm works out what you know, what you&apos;re missing, <em className="not-italic text-foreground">why</em> you&apos;re stuck, and what to learn next — then adapts every lesson and question to you.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="btn btn-primary !px-6 !py-3.5 text-base">Get started — it&apos;s free</Link>
              <Link href="/login" className="btn btn-ghost !px-6 !py-3.5 text-base">I have an account</Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              {["Explainable recommendations", "Instructor-controlled", "Built on evidence, not guesses"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{t}</li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div aria-hidden className="absolute -inset-10 -z-10 rounded-full bg-gradient-to-tr from-brand/40 via-brand-2/25 to-transparent blur-3xl" />
            <Illustration name="brain" priority sizes="(min-width: 768px) 440px, 90vw" className="shadow-[0_30px_80px_-30px] shadow-brand" />
            {/* floating insight cards, echoing the concept screens */}
            <div className="card float absolute -left-3 top-6 w-44 p-3 sm:-left-8">
              <p className="text-xs text-muted">Mastery · Return values</p>
              <p className="text-2xl font-bold">82%</p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/10"><div className="bar-fill h-full w-[82%] rounded-full" /></div>
            </div>
            <div className="card float-delay absolute -right-2 bottom-10 w-52 p-3 sm:-right-8">
              <p className="text-xs font-semibold text-warning-fg">Possible misconception</p>
              <p className="mt-0.5 text-sm">Printing ≠ returning a value</p>
            </div>
            <div className="card float absolute bottom-[-18px] left-6 flex items-center gap-2 px-3 py-2">
              <Icon name="target" size={28} />
              <span className="text-sm font-medium">Next: Scope</span>
            </div>
          </div>
        </section>

        {/* ---------- features ---------- */}
        <section id="features" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14">
          <Eyebrow>What makes Fahm different</Eyebrow>
          <h2 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Not a course player. A learning engine.</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="card overflow-hidden p-4 transition hover:-translate-y-1 hover:border-brand/60">
                <Illustration name={f.art} sizes="(min-width: 1024px) 340px, (min-width: 640px) 45vw, 90vw" className="h-44 [&_img]:h-full [&_img]:w-full [&_img]:object-contain" />
                <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- how it works ---------- */}
        <section id="how" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14">
          <div className="grid items-center gap-10 md:grid-cols-[1fr_1.1fr]">
            <Illustration name="learner" className="mx-auto w-full max-w-sm" sizes="(min-width: 768px) 380px, 90vw" />
            <div>
              <Eyebrow>How it works</Eyebrow>
              <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">A loop that never stops learning about you</h2>
              <ol className="mt-6 space-y-3">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="card flex items-center gap-4 p-4">
                    <Icon name={s.icon} size={44} />
                    <div>
                      <p className="font-semibold"><span className="mr-2 text-link">0{i + 1}</span>{s.title}</p>
                      <p className="text-sm text-muted">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ---------- final call to action ---------- */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6">
          <div className="card-glow relative overflow-hidden p-8 text-center sm:p-12">
            <Image src="/brand/mark-dark.png" alt="" aria-hidden width={190} height={156} className="pointer-events-none absolute -right-8 -top-8 hidden opacity-20 sm:block" />
            <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Ready to learn the way <span className="text-gradient">you</span> learn?</h2>
            <p className="mx-auto mt-3 max-w-xl text-muted">Launch course: Python Fundamentals → Functions. Takes a 7-question diagnostic to get started.</p>
            <Link href="/register" className="btn btn-primary mt-7 !px-8 !py-3.5 text-base">Get started</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-sm text-muted">
        <Logo height={26} className="mb-2" />
        <p>© Fahm AI · Understand. Learn. Excel.</p>
      </footer>
    </div>
  );
}
