"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

export interface NavItem { href: string; label: string; icon?: string; exact?: boolean }

const active = (path: string, i: NavItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));

/** Desktop pills (hidden on small screens). */
export function TopNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active(path, i) ? "page" : undefined}
          className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
            active(path, i) ? "bg-brand/15 text-link ring-1 ring-brand/40" : "text-muted hover:bg-foreground/5 hover:text-foreground"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

/** Mobile tab bar (the pattern from the app concept). */
export function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/85 px-2 pt-2 backdrop-blur-xl md:hidden">
      <ul className="mx-auto flex max-w-md items-end justify-between">
        {items.map((i) => {
          const on = active(path, i);
          return (
            <li key={i.href} className="flex-1">
              <Link href={i.href} aria-current={on ? "page" : undefined} className="flex flex-col items-center gap-1 py-1">
                <span className={`grid h-10 w-10 place-items-center rounded-2xl transition ${on ? "bg-brand/20 shadow-[0_0_22px_-4px] shadow-brand ring-1 ring-brand/60" : "opacity-80"}`}>
                  {i.icon && <Image src={`/brand/icon-${i.icon}.png`} alt="" width={28} height={28} className="rounded-lg object-cover" />}
                </span>
                <span className={`text-[11px] font-medium ${on ? "text-link" : "text-muted"}`}>{i.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
