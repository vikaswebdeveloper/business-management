import { Suspense } from "react";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import { PageHeader, Panel } from "@/components/layout/page";
import { Loading } from "@/components/layout/loading";
import { ChangePasswordForm } from "./change-password-form";
import { InstallGuide } from "@/components/layout/install-guide";

export const metadata: Metadata = { title: "My account" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireSession();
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
              <dt className="text-muted-foreground">Email</dt>
              <dd className="text-sm break-all">{user.username}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Role</dt>
              <dd className="font-medium">{ROLE_LABEL[user.role] ?? user.role}</dd>
            </div>
            {user.business && (
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Business</dt>
                <dd className="font-medium">{user.business.name}</dd>
              </div>
            )}
          </dl>
        </Panel>
        <Panel title="Change password" description="Other devices will be logged out when you change it.">
          <ChangePasswordForm />
        </Panel>
        <Panel title="Install the app" description="Use it like an app on your phone or computer.">
          <InstallGuide />
        </Panel>
      </div>
    </>
  );
}
