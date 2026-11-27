import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "My account" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title="My account" description="Your login details and password." />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Profile">
          <dl className="grid gap-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">{user.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-mono text-xs">{user.username}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Role</dt>
              <dd className="font-medium">{user.role === "OWNER" ? "Owner" : "Staff"}</dd>
            </div>
          </dl>
        </Panel>
        <Panel title="Change password" description="Other devices will be logged out when you change it.">
          <ChangePasswordForm />
        </Panel>
      </div>
    </>
  );
}
