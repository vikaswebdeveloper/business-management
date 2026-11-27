"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/fields";
import { SITE } from "@/lib/site";

/**
 * No server and no stored messages: the form prepares an email in the visitor's own mail app.
 * (Nothing typed here is sent to or kept by this website.)
 */
export function ContactForm() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? "").trim().slice(0, 100);
    const phone = String(fd.get("phone") ?? "").trim().slice(0, 30);
    const message = String(fd.get("message") ?? "").trim().slice(0, 2000);
    if (!name || !message) {
      setError("Please enter your name and a message.");
      return;
    }
    setError(null);
    const subject = encodeURIComponent(`Enquiry from ${name}`);
    const body = encodeURIComponent(`${message}\n\nName: ${name}${phone ? `\nPhone: ${phone}` : ""}`);
    window.location.href = `mailto:${SITE.email}?subject=${subject}&body=${body}`;
    setDone(true);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid content-start gap-4 rounded-2xl border bg-card p-5 shadow-sm shadow-primary/5 sm:grid-cols-2 sm:p-6">
      <Field label="Your name" required htmlFor="c-name">
        <Input id="c-name" name="name" autoComplete="name" maxLength={100} />
      </Field>
      <Field label="Phone (optional)" htmlFor="c-phone">
        <Input id="c-phone" name="phone" type="tel" autoComplete="tel" maxLength={30} />
      </Field>
      <Field label="How can we help?" required full htmlFor="c-message">
        <Textarea id="c-message" name="message" rows={5} maxLength={2000} />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm text-emerald-600 sm:col-span-2 dark:text-emerald-400">
          Your email app should have opened with the message ready to send.
        </p>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" size="lg">
          <Send className="size-4" /> Send message
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">This opens your email app. Nothing you type is stored on this website.</p>
      </div>
    </form>
  );
}
