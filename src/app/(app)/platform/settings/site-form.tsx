"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/fields";
import { useFormAction } from "@/components/forms/use-form-action";
import { saveSiteSettings } from "@/app/site-settings-actions";

export type SiteFieldSpec = {
  key: string;
  label: string;
  hint?: string;
  kind?: "text" | "textarea" | "email" | "url" | "tel" | "switch";
  full?: boolean;
  /** saved value; for switches "true" or "false" */
  value: string;
  /** default shown as a placeholder when the field is blank */
  placeholder: string;
};

/** One section of Site settings, saved on its own. */
export function SiteForm({ section, fields }: { section: string; fields: SiteFieldSpec[] }) {
  const [saved, setSaved] = useState(false);
  const { onSubmit, pending, error, setError } = useFormAction(saveSiteSettings, () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  });
  return (
    <form
      data-site-form={section}
      onSubmit={(e) => {
        setSaved(false);
        setError(null);
        onSubmit(e);
      }}
      className="grid gap-4 sm:grid-cols-2"
      noValidate
    >
      {fields.map((f) => {
        const id = `site-${f.key}`;
        if (f.kind === "switch") {
          return (
            <label key={f.key} className="flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
              <input type="hidden" name={`${f.key}__present`} value="1" />
              <input
                id={id}
                type="checkbox"
                name={f.key}
                defaultChecked={f.value === "true"}
                aria-labelledby={`${id}-label`}
                aria-describedby={f.hint ? `${id}-hint` : undefined}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              <span>
                <span id={`${id}-label`} className="block text-sm font-medium">
                  {f.label}
                </span>
                {f.hint && (
                  <span id={`${id}-hint`} className="block text-xs text-muted-foreground">
                    {f.hint}
                  </span>
                )}
              </span>
            </label>
          );
        }
        return (
          <Field key={f.key} label={f.label} hint={f.hint} full={f.full} htmlFor={id}>
            {f.kind === "textarea" ? (
              <Textarea id={id} name={f.key} rows={8} defaultValue={f.value} placeholder={f.placeholder} />
            ) : (
              <Input
                id={id}
                name={f.key}
                type={f.kind === "email" ? "email" : f.kind === "url" ? "url" : f.kind === "tel" ? "tel" : "text"}
                defaultValue={f.value}
                placeholder={f.placeholder}
              />
            )}
          </Field>
        );
      })}
      {error && (
        <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save"}
        </Button>
        {saved && (
          <span role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
            Saved. The website shows it now.
          </span>
        )}
      </div>
    </form>
  );
}
