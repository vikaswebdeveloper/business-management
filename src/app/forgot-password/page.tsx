import type { Metadata } from "next";
import { AuthShell } from "@/components/site/auth-shell";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell subtitle="Reset your password">
      <ForgotForm />
    </AuthShell>
  );
}
