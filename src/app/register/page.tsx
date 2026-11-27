import Link from "next/link";
import { AuthForm } from "@/components/forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Start with a short diagnostic and get a path built for you."
      footer={<>Already registered? <Link href="/login" className="font-medium text-link hover:underline">Log in</Link></>}
    >
      <AuthForm mode="register" />
    </AuthShell>
  );
}
