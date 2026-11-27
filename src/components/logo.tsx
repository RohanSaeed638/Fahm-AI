import Image from "next/image";

/** Wordmark logo. Both variants are rendered and CSS shows the one matching the theme (no flash on load). */
export function Logo({ height = 40, priority = false, className = "" }: { height?: number; priority?: boolean; className?: string }) {
  // logo-*.png are 1000px wide; the trimmed aspect ratio is 1000:265
  const width = Math.round(height * 3.77);
  return (
    <span className={`inline-flex ${className}`}>
      <Image src="/brand/logo-light.png" alt="Fahm AI — Understand. Learn. Excel." width={width} height={height} priority={priority} className="dark:hidden" style={{ height, width: "auto" }} />
      <Image src="/brand/logo-dark.png" alt="" aria-hidden width={width} height={height} priority={priority} className="hidden dark:block" style={{ height, width: "auto" }} />
    </span>
  );
}

/** Brain + book mark only. */
export function LogoMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex ${className}`}>
      <Image src="/brand/mark.png" alt="Fahm AI" width={Math.round(size * 1.216)} height={size} className="dark:hidden" style={{ height: size, width: "auto" }} />
      <Image src="/brand/mark-dark.png" alt="" aria-hidden width={Math.round(size * 1.216)} height={size} className="hidden dark:block" style={{ height: size, width: "auto" }} />
    </span>
  );
}
