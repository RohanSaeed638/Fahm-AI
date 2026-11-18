import Link from "next/link";
import { AuthForm } from "@/components/forms";

export default function RegisterPage() {
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
      <Link href="/" className="font-bold text-brand">Fahm AI</Link>
      <h1 className="mb-4 mt-4 text-2xl font-bold">Create your account</h1>
      <AuthForm mode="register" />
      <p className="mt-4 text-sm text-muted">Already registered? <Link href="/login" className="text-brand">Log in</Link></p>
    </main>
  );
}
