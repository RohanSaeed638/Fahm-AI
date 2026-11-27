import Link from "next/link";
import { AuthForm } from "@/components/forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to pick up where you left off."
      footer={<>New to Fahm? <Link href="/register" className="font-medium text-link hover:underline">Create an account</Link></>}
    >
      <AuthForm mode="login" />
    </AuthShell>
  );
}
