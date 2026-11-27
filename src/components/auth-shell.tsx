import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { Illustration } from "./ui";

/** Split layout for login / register: brand panel on the left (hidden on phones), form on the right. */
export function AuthShell({ title, subtitle, footer, children }: { title: string; subtitle: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line lg:block">
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-brand/30 via-transparent to-brand-2/25" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Link href="/" aria-label="Fahm AI home"><Logo height={40} /></Link>
          <div className="mx-auto w-full max-w-sm">
            <Illustration name="learner" priority sizes="384px" />
            <h2 className="mt-8 text-3xl font-bold tracking-tight">Learning that <span className="text-gradient">understands you</span></h2>
            <p className="mt-2 text-muted">Know what you know. Fix what you don&apos;t. Always see why Fahm recommends what it does.</p>
          </div>
          <p className="text-sm text-muted">Understand. Learn. Excel.</p>
        </div>
      </aside>

      <main className="flex flex-col px-4 py-6 sm:px-10">
        <div className="mb-8 flex items-center justify-between">
          <Link href="/" aria-label="Fahm AI home" className="lg:invisible"><Logo height={34} priority /></Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-10">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mb-6 mt-1 text-muted">{subtitle}</p>
          <div className="card p-6">{children}</div>
          <p className="mt-5 text-center text-sm text-muted">{footer}</p>
        </div>
      </main>
    </div>
  );
}
