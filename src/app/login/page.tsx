import Link from "next/link";
import { AuthForm } from "@/components/forms";

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
      <Link href="/" className="font-bold text-brand">Fahm AI</Link>
      <h1 className="mb-4 mt-4 text-2xl font-bold">Log in</h1>
      <AuthForm mode="login" />
      <p className="mt-4 text-sm text-muted">New here? <Link href="/register" className="text-brand">Create an account</Link></p>
    </main>
  );
}
