import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";

// Self-hosted (OFL) so builds never depend on reaching Google Fonts.
const outfit = localFont({ src: "./fonts/Outfit-Variable.ttf", variable: "--font-outfit", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Fahm AI — Understand. Learn. Excel.", template: "%s · Fahm AI" },
  description: "An adaptive learning platform that models what you understand, why you struggle, and what to learn next.",
};

export const viewport: Viewport = { themeColor: "#111126", colorScheme: "dark light" };

// Runs before paint so there is no flash: dark by default (the Fahm look), light if the user chose it.
const themeScript = `try{var t=localStorage.getItem("fahm-theme");document.documentElement.classList.toggle("dark",t!=="light")}catch(e){document.documentElement.classList.add("dark")}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} dark h-full`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col">
        {/* beforeInteractive runs before hydration (no theme flash) and avoids React 19's inline-<script> warning */}
        <Script id="fahm-theme" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
