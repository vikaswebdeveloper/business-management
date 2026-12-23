"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useFormAction } from "@/components/forms/use-form-action";
import { verifyEmail } from "@/app/account-actions";

export function VerifyForm({ token }: { token: string }) {
  const router = useRouter();
  const { onSubmit, pending, error } = useFormAction(verifyEmail, () => router.replace("/login?verified=1"));
  return (
    <Card>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4 text-center">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm text-muted-foreground">Press the button to confirm this email address.</p>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Confirming…" : "Confirm my email"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
