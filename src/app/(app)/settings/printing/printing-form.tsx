"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { useFormAction } from "@/components/forms/use-form-action";
import { removePrintImage, savePrintImage, savePrintSettings } from "@/app/print-settings-actions";
import { IMAGE_LABEL, IMAGE_LIMITS, PAPERS, type ImageKey } from "@/lib/print-options";

function Saved({ show }: { show: boolean }) {
  return show ? (
    <span role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
      Saved
    </span>
  ) : null;
}

export function PrintSettingsForm({
  values,
}: {
  values: {
    invoiceTerms: string;
    signatoryName: string;
    printPaper: string;
    upiId: string;
    upiName: string;
  };
}) {
  const [saved, setSaved] = useState(false);
  const { onSubmit, pending, error, setError } = useFormAction(savePrintSettings, () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  });
  return (
    <form
      onSubmit={(e) => {
        setSaved(false);
        setError(null);
        onSubmit(e);
      }}
      className="grid gap-4 sm:grid-cols-2"
      noValidate
      data-print-settings-form
    >
      <Field
        label="Terms and conditions"
        full
        htmlFor="p-invoiceTerms"
        hint="One per line, for example: Goods once sold will not be taken back. Up to 1000 characters."
      >
        <Textarea id="p-invoiceTerms" name="invoiceTerms" rows={5} maxLength={1000} defaultValue={values.invoiceTerms} />
      </Field>
      <Field label="Authorised signatory" htmlFor="p-signatoryName" hint="Name printed under the signature line">
        <Input id="p-signatoryName" name="signatoryName" maxLength={100} defaultValue={values.signatoryName} />
      </Field>
      <Field label="Paper size" htmlFor="p-printPaper" hint="The default; each print can still change it">
        <FancySelect
          id="p-printPaper"
          name="printPaper"
          ariaLabel="Paper size"
          options={PAPERS.map((p) => ({ value: p.value, label: p.label }))}
          defaultValue={values.printPaper || "a4"}
        />
      </Field>
      <Field label="UPI ID" htmlFor="p-upiId" hint="Printed on sale invoices so clients can pay, e.g. shop@okhdfcbank">
        <Input id="p-upiId" name="upiId" maxLength={100} defaultValue={values.upiId} autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="UPI payee name" htmlFor="p-upiName">
        <Input id="p-upiName" name="upiName" maxLength={60} defaultValue={values.upiName} />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-600 sm:col-span-2 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save printing settings"}
        </Button>
        <Saved show={saved} />
      </div>
    </form>
  );
}

export function ImageUpload({ kind, current }: { kind: ImageKey; current: string | null }) {
  const label = IMAGE_LABEL[kind];
  const limit = Math.round(IMAGE_LIMITS[kind] / 1024);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const { onSubmit, pending: saving, error, setError } = useFormAction(savePrintImage, (form) => form.reset());
  return (
    <div className="grid gap-3" data-image-upload={kind}>
      <div className="grid h-24 place-items-center rounded-lg border border-dashed bg-white p-2">
        {current ? (
          // a data URL checked on the server (src/lib/print-options.ts isImageDataUrl)
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt={`Current ${label.toLowerCase()}`} className="max-h-20 w-auto max-w-full object-contain" data-current-image={kind} />
        ) : (
          <span className="text-sm text-muted-foreground">No {label.toLowerCase()} yet</span>
        )}
      </div>
      <form
        onSubmit={(e) => {
          setError(null);
          const f = fileRef.current?.files?.[0];
          if (f && f.size > IMAGE_LIMITS[kind]) {
            e.preventDefault();
            setError(`${label} is too large (max ${limit} KB)`);
            return;
          }
          onSubmit(e);
        }}
        className="flex flex-wrap items-center gap-2"
        noValidate
      >
        <input type="hidden" name="kind" value={kind} />
        <Input ref={fileRef} type="file" name="file" accept="image/png,image/jpeg,image/webp" aria-label={`${label} file`} className="max-w-xs" />
        <Button type="submit" variant="secondary" disabled={saving}>
          {saving ? "Uploading…" : `Upload ${label.toLowerCase()}`}
        </Button>
        {current && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const fd = new FormData();
                fd.set("kind", kind);
                const res = await removePrintImage(fd);
                if (!res.ok) setError(res.error ?? "Could not remove");
              })
            }
          >
            Remove
          </Button>
        )}
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
