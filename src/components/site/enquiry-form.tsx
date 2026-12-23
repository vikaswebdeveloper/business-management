"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFormAction } from "@/components/forms/use-form-action";
import { sendEnquiry } from "@/app/enquiry-actions";
import { TOPIC_LABEL } from "@/lib/enquiry";

export function EnquiryForm() {
  const [sent, setSent] = useState(false);
  const { onSubmit, pending, error } = useFormAction(sendEnquiry, () => setSent(true));
  if (sent) {
    return (
      <div role="status" className="grid justify-items-center gap-2 py-6 text-center">
        <CheckCircle2 className="size-10 text-emerald-600" />
        <h3 className="text-lg font-semibold">Message sent</h3>
        <p className="max-w-sm text-sm text-muted-foreground">Thank you. We will reply by email, usually within one working day.</p>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Your name" required htmlFor="q-name">
        <Input id="q-name" name="name" autoComplete="name" />
      </Field>
      <Field label="Email address" required htmlFor="q-email">
        <Input id="q-email" name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" />
      </Field>
      <Field label="Mobile number" htmlFor="q-phone" hint="Optional">
        <Input id="q-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" />
      </Field>
      <Field label="What is it about?" htmlFor="q-topic">
        <FancySelect name="topic" options={Object.entries(TOPIC_LABEL).map(([value, label]) => ({ value, label }))} defaultValue="SUPPORT" />
      </Field>
      <Field label="Message" required full htmlFor="q-message">
        <Textarea id="q-message" name="message" rows={5} maxLength={2000} />
      </Field>
      {/* hidden trap for robots: people never see or fill this */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="sm:col-span-2" disabled={pending}>
        {pending ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
