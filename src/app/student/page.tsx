import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadStudentDB } from "@/lib/store";
import { recommend, hasDiagnostic } from "@/lib/engine/adaptive";
import { activeMisconceptions, effectiveP, stateMap, statusOf } from "@/lib/engine/learner";
import { topoOrder, misconceptionById } from "@/lib/curriculum";
import { greeting } from "@/lib/greeting";
import { Avatar, Bar, Card, GlowCard, H2, Icon, Illustration, LinkBtn, Pill, Shell, StatusBadge, pct } from "@/components/ui";
import { JoinClassForm } from "@/components/forms";

export const metadata = { title: "Home" };

export default async function StudentHome() {
  const user = await requireRole("student");
  if (!user.profile) redirect("/student/onboarding");
  const db = await loadStudentDB(user.id);
  if (!hasDiagnostic(db, user.id)) redirect("/student/diagnostic");

  const states = stateMap(db, user.id);
  const rec = recommend(db, user.id);
  const path = topoOrder();
  const proficient = path.filter((c) => statusOf(states.get(c.id)) === "proficient").length;
  const mis = activeMisconceptions(db, user.id);
  const remaining = path.length - proficient;
  const classes = db.classes.filter((c) => c.studentIds.includes(user.id));
  const progress = proficient / path.length;

  return (
    <Shell user={user}>
      {/* greeting */}
      <div className="flex items-center gap-3">
        <Avatar name={user.name} size={48} />
        <div>
          <p className="text-sm text-muted">{greeting()}</p>
          <p className="text-lg font-semibold leading-tight">{user.name}</p>
        </div>
      </div>
      <h1 className="mb-6 mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
        Ready to <span className="text-gradient">start learning?</span>
      </h1>

      {/* minmax(0, …) tracks stop long content from widening the page on phones */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* quick actions */}
          <div className="grid grid-cols-2 gap-3">
            <Link href="/student/practice" className="card group p-4 transition hover:-translate-y-0.5 hover:border-brand/60">
              <Icon name="target" size={44} />
              <p className="mt-3 text-lg font-semibold">Practice</p>
              <p className="text-xs text-muted">Adaptive questions</p>
            </Link>
            <Link href="/student/tutor" className="card group p-4 transition hover:-translate-y-0.5 hover:border-brand/60">
              <Icon name="chat" size={44} />
              <p className="mt-3 text-lg font-semibold">Ask AI</p>
              <p className="text-xs text-muted">Your tutor, with context</p>
            </Link>
          </div>

          {/* recommendation — explainable by design */}
          <GlowCard>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-link">Recommended next</p>
            <h2 className="mt-1 text-xl font-semibold leading-snug">{rec.title}</h2>
            <p className="mt-2 text-sm"><b>Why:</b> {rec.why}</p>
            <ul className="mt-2 list-inside list-disc text-sm text-muted">{rec.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
            <p className="mt-2 text-sm text-muted"><b className="text-foreground">Goal:</b> {rec.goal} <b className="ml-1 text-foreground">After:</b> {rec.next}</p>
            <div className="mt-4">
              {rec.kind === "reteach" ? <LinkBtn href={`/student/lesson/${rec.conceptId}`}>Open a new explanation</LinkBtn>
                : rec.kind === "practice" ? <LinkBtn href="/student/practice">Start</LinkBtn> : null}
            </div>
          </GlowCard>

          {/* learning path */}
          <Card className="!p-4 sm:!p-5">
            <div className="mb-3 flex items-center justify-between">
              <H2>Your learning path</H2>
              <span className="text-xs text-muted">{proficient}/{path.length} proficient</span>
            </div>
            <ol className="space-y-2">
              {path.map((c, i) => {
                const s = states.get(c.id);
                const p = effectiveP(s);
                return (
                  <li key={c.id}>
                    <Link href={`/student/lesson/${c.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-foreground/[0.03] p-3 transition hover:border-brand/60 hover:bg-brand/10">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-sm font-semibold text-link">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name}</span>
                        <span className="block truncate text-xs text-muted">{c.topic} · {pct(p)} mastery</span>
                      </span>
                      <StatusBadge status={statusOf(s)} />
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          {/* streak-style progress (concept screen 2) */}
          <Card>
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 font-semibold"><Icon name="star" size={26} /> Concept progress</p>
              <span className="text-sm text-muted">{proficient} of {path.length}</span>
            </div>
            <div className="mt-3"><Bar value={progress} /></div>
            <p className="mt-2 text-center text-sm text-muted">{pct(progress)} completed · ~{remaining * 15} min left</p>
            <div className="mt-4">
              <LinkBtn href="/student/practice" variant="ghost">Continue your path</LinkBtn>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="font-semibold">Misconceptions</p>
              <Pill tone={mis.length ? "warning" : "success"}>{mis.length ? `${mis.length} active` : "none active"}</Pill>
            </div>
            <p className="mt-2 text-sm text-muted">
              {mis.length
                ? <>Labels are hypotheses, not verdicts. Latest: “{misconceptionById(mis[0].misconceptionId).name}”.</>
                : "Nothing detected yet — keep practising and Fahm will tell you if a pattern shows up."}
            </p>
            <Link href="/student/misconceptions" className="mt-3 inline-block text-sm font-medium text-link hover:underline">View insights →</Link>
          </Card>

          <Illustration name="mountain" className="hidden h-56 lg:block [&_img]:h-full [&_img]:object-contain" sizes="340px" />

          <Card>
            <H2>Join an instructor&apos;s class</H2>
            {classes.length > 0 && <p className="mb-2 text-sm text-muted">Enrolled: {classes.map((c) => c.name).join(", ")}</p>}
            <JoinClassForm />
          </Card>
        </div>
      </div>
    </Shell>
  );
}
