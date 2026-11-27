import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import type { User } from "@/lib/types";
import type { MasteryStatus } from "@/lib/engine/learner";
import { statusLabel } from "@/lib/engine/learner";
import { initials } from "@/lib/greeting";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { BottomNav, TopNav, type NavItem } from "./nav";

export { Btn, inputCls } from "./primitives";

/* ---------- navigation model ---------- */
const STUDENT_TABS: NavItem[] = [
  { href: "/student", label: "Home", icon: "book", exact: true },
  { href: "/student/practice", label: "Practice", icon: "target" },
  { href: "/student/mastery", label: "Mastery", icon: "chart" },
  { href: "/student/tutor", label: "Tutor", icon: "chat" },
  { href: "/student/revision", label: "Revision", icon: "calendar" },
];
const STUDENT_MORE: NavItem[] = [
  { href: "/student/misconceptions", label: "Insights" },
  { href: "/student/history", label: "History" },
];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-2 font-semibold text-white shadow-[0_0_20px_-4px] shadow-brand"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const isStudent = user.role === "student";
  const home = isStudent ? "/student" : user.role === "admin" ? "/admin" : "/instructor";
  const items: NavItem[] = isStudent
    ? [...STUDENT_TABS, ...STUDENT_MORE]
    : user.role === "admin"
      ? [{ href: "/admin", label: "Overview", exact: true }]
      : [{ href: "/instructor", label: "Classes" }];
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 md:gap-6">
          <Link href={home} aria-label="Fahm AI home" className="shrink-0">
            <Logo height={34} priority />
          </Link>
          <TopNav items={items} />
          <div className="ml-auto flex items-center gap-2.5">
            <span className="hidden items-center gap-2 sm:flex">
              <Avatar name={user.name} size={32} />
              <span className="max-w-32 truncate text-sm text-muted">{user.name}</span>
            </span>
            <ThemeToggle />
            <form action={logout}>
              <button className="btn btn-ghost !px-3 !py-2" aria-label="Log out">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <main className={`mx-auto w-full max-w-6xl flex-1 px-4 pt-6 ${isStudent ? "pb-28 md:pb-12" : "pb-12"}`}>{children}</main>
      {isStudent && <BottomNav items={STUDENT_TABS} />}
    </>
  );
}

/* ---------- surfaces ---------- */
export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`card p-5 ${className}`}>{children}</section>
);

/** Highlighted card with a gradient hairline — the thing to do next. */
export const GlowCard = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`card-glow p-5 ${className}`}>{children}</section>
);

export const H1 = ({ children }: { children: ReactNode }) => <h1 className="mb-4 text-2xl font-bold tracking-tight sm:text-3xl">{children}</h1>;
export const H2 = ({ children }: { children: ReactNode }) => <h2 className="mb-2 text-lg font-semibold tracking-tight">{children}</h2>;

export const Eyebrow = ({ children }: { children: ReactNode }) => (
  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-link">{children}</p>
);

export function Bar({ value, tone = "brand" }: { value: number; tone?: "brand" | "warn" }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-foreground/10" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${tone === "warn" ? "bg-gradient-to-r from-warning to-accent" : "bar-fill"}`} style={{ width: `${value <= 0 ? 0 : Math.max(3, Math.round(value * 100))}%` }} />
    </div>
  );
}

const tones: Record<MasteryStatus, string> = {
  not_assessed: "bg-foreground/10 text-muted",
  not_started: "bg-foreground/10 text-muted",
  learning: "bg-danger/15 text-danger-fg",
  developing: "bg-warning/15 text-warning-fg",
  proficient: "bg-success/15 text-success-fg",
  needs_revision: "bg-brand/15 text-link",
};
export const StatusBadge = ({ status }: { status: MasteryStatus }) => (
  <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[status]}`}>{statusLabel[status]}</span>
);

export const Pill = ({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "success" | "warning" | "danger" | "brand" }) => {
  const t = { muted: "bg-foreground/10 text-muted", success: "bg-success/15 text-success-fg", warning: "bg-warning/15 text-warning-fg", danger: "bg-danger/15 text-danger-fg", brand: "bg-brand/15 text-link" }[tone];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
};

export const LinkBtn = ({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: "primary" | "ghost" }) => (
  <Link href={href} className={`btn ${variant === "primary" ? "btn-primary" : "btn-ghost"}`}>{children}</Link>
);

export const Code = ({ children }: { children: string }) => <pre className="code-block">{children}</pre>;

export const Stat = ({ label, value, hint, children }: { label: string; value: ReactNode; hint?: string; children?: ReactNode }) => (
  <Card>
    <p className="text-sm text-muted">{label}</p>
    <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
    {hint && <p className="text-xs text-muted">{hint}</p>}
    {children && <div className="mt-2">{children}</div>}
  </Card>
);

/* ---------- brand art ---------- */
const ART = {
  robot: [640, 684, "Friendly AI tutor robot reading a book"],
  brain: [640, 551, "Circuit-patterned brain"],
  course: [640, 587, "Course page with a graduation cap and target"],
  learner: [640, 579, "Student learning on a laptop"],
  growth: [640, 502, "Rising bars with a trophy"],
  checklist: [640, 539, "Checklist with a clock"],
  books: [640, 549, "Stack of books with a magnifying glass"],
  mountain: [640, 516, "Mountain path to a flag"],
} as const;
export type ArtName = keyof typeof ART;

/** Illustration on its pale "stage" tile (the artwork is multiply-blended into the tile). */
export function Illustration({ name, className = "", sizes = "(min-width: 768px) 320px, 80vw", priority = false }: { name: ArtName; className?: string; sizes?: string; priority?: boolean }) {
  const [w, h, alt] = ART[name];
  return (
    <div className={`illus ${className}`}>
      <Image src={`/brand/art-${name}.webp`} alt={alt} width={w} height={h} sizes={sizes} priority={priority} className="h-auto w-full" />
    </div>
  );
}

export type IconName = "target" | "calendar" | "chart" | "star" | "chat" | "book" | "settings";

/** Icon tile from the brand sheet (decorative unless `label` is given). */
export function Icon({ name, size = 40, label }: { name: IconName; size?: number; label?: string }) {
  return (
    <Image
      src={`/brand/icon-${name}.png`} alt={label ?? ""} aria-hidden={label ? undefined : true}
      width={size} height={size} className="shrink-0 rounded-[22%] object-cover" style={{ width: size, height: size }}
    />
  );
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
