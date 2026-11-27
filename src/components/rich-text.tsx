import type { ReactNode } from "react";
// NB: deliberately has no imports from ./ui — this component is also used by client components.

/**
 * Minimal, safe renderer for the formatting our own content and the tutor use:
 * ```fenced code```, `inline code` and **bold**. Builds React nodes (never HTML), so model output cannot inject markup.
 */
const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).filter(Boolean).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={i} className="rounded bg-foreground/10 px-1.5 py-0.5 font-mono text-[0.85em]">{part.slice(1, -1)}</code>;
    return part;
  });
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = text.split(/```[a-zA-Z]*\n?([\s\S]*?)```/); // odd indexes are the code bodies
  return (
    <div className={`space-y-3 ${className}`}>
      {blocks.map((b, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="code-block">{b.replace(/\n$/, "")}</pre>
        ) : (
          b.split(/\n{2,}/).filter((p) => p.trim()).map((p, j) => (
            <p key={`${i}-${j}`} className="whitespace-pre-wrap leading-relaxed">{inline(p.trim())}</p>
          ))
        ),
      )}
    </div>
  );
}
