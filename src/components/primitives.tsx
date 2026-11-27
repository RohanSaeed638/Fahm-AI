// Client-safe primitives: must not import anything that touches Node APIs (store, auth, engine).
import type { ButtonHTMLAttributes } from "react";

export const inputCls = "field";

type Variant = "primary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "btn btn-primary",
  ghost: "btn btn-ghost",
  danger: "btn btn-ghost !text-danger-fg hover:!border-danger/60 hover:!bg-danger/10",
};

export function Btn({ variant = "primary", className = "", children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...p} className={`${variants[variant]} ${className}`}>{children}</button>;
}
