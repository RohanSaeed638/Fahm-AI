import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import type { User } from "@/lib/types";
import type { MasteryStatus } from "@/lib/engine/learner";
import { statusLabel } from "@/lib/engine/learner";

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const links =
    user.role === "student"
      ? [["/student", "Dashboard"], ["/student/practice", "Practice"], ["/student/mastery", "Mastery map"], ["/student/misconceptions", "Misconceptions"], ["/student/revision", "Revision"],["/student/tutor", "Tutor"], ["/student/history", "History"]]
      : user.role === "admin"
        ? [["/admin", "Overview"]]
        : [["/instructor", "Classes"]];
  return (
    <>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href={user.role === "student" ? "/student" : user.role === "admin" ? "/admin" : "/instructor"} className="text-lg font-bold text-brand">Fahm AI</Link>
          <nav className="flex flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">
            {links.map(([href, label]) => (
              <Link key={href} href={href} className="text-muted hover:text-foreground">{label}</Link>
            ))}
          </nav>
          <span className="text-sm text-muted">{user.name}</span>
          <form action={logout}><button className="text-sm text-brand hover:underline">Log out</button></form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`rounded-xl border border-line bg-card p-5 ${className}`}>{children}</section>
);

export const H1 = ({ children }: { children: ReactNode }) => <h1 className="mb-4 text-2xl font-bold">{children}</h1>;
export const H2 = ({ children }: { children: ReactNode }) => <h2 className="mb-2 text-lg font-semibold">{children}</h2>;

export function Bar({ value, tone = "brand" }: { value: number; tone?: "brand" | "warn" }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full ${tone === "warn" ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

const tones: Record<MasteryStatus, string> = {
  not_assessed: "bg-slate-100 text-slate-600",
  not_started: "bg-slate-100 text-slate-600",
  learning: "bg-red-50 text-red-700",
  developing: "bg-amber-50 text-amber-700",
  proficient: "bg-emerald-50 text-emerald-700",
  needs_revision: "bg-orange-50 text-orange-700",
};
export const StatusBadge = ({ status }: { status: MasteryStatus }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tones[status]}`}>{statusLabel[status]}</span>
);

export { Btn, inputCls } from "./primitives";

export const LinkBtn = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="inline-block rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90">{children}</Link>
);

export const Code = ({ children }: { children: string }) => (
  <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-sm text-slate-100">{children}</pre>
);

export const pct = (x: number) => `${Math.round(x * 100)}%`;
