import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";

export function Field({
  label,
  required,
  hint,
  full,
  className,
  htmlFor,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  full?: boolean;
  className?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid content-start gap-1.5",
        full && "sm:col-span-2",
        className,
      )}
    >
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span className="text-primary">*</span>}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TextField({
  name,
  label,
  required,
  hint,
  full,
  type = "text",
  defaultValue,
  placeholder,
  step,
  inputMode,
  autoFocus,
}: {
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  full?: boolean;
  type?: string;
  defaultValue?: string | number | null;
  placeholder?: string;
  step?: string;
  inputMode?: "decimal" | "numeric" | "text";
  autoFocus?: boolean;
}) {
  return (
    <Field
      label={label}
      required={required}
      hint={hint}
      full={full}
      htmlFor={`f-${name}`}
    >
      {type === "password" ? (
        <PasswordInput
          id={`f-${name}`}
          name={name}
          autoFocus={autoFocus}
          autoComplete="new-password"
        />
      ) : (
        <Input
          id={`f-${name}`}
          name={name}
          type={type}
          defaultValue={defaultValue ?? ""}
          placeholder={placeholder}
          step={step}
          inputMode={inputMode}
          autoFocus={autoFocus}
          autoComplete="off"
        />
      )}
    </Field>
  );
}

export function TextAreaField({
  name,
  label,
  hint,
  defaultValue,
  placeholder,
  rows = 2,
  full = true,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: string | null;
  placeholder?: string;
  rows?: number;
  full?: boolean;
}) {
  return (
    <Field label={label} hint={hint} full={full} htmlFor={`f-${name}`}>
      <Textarea
        id={`f-${name}`}
        name={name}
        rows={rows}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
      />
    </Field>
  );
}

export function DateField({
  name = "date",
  label = "Date",
  defaultValue,
  required = true,
  full,
}: {
  name?: string;
  label?: string;
  defaultValue: string;
  required?: boolean;
  full?: boolean;
}) {
  return (
    <Field label={label} required={required} full={full} htmlFor={`f-${name}`}>
      <Input
        id={`f-${name}`}
        name={name}
        type="date"
        defaultValue={defaultValue}
      />
    </Field>
  );
}

export function AmountField({
  name = "amount",
  label = "Amount (₹)",
  defaultValue,
  required = true,
  full,
}: {
  name?: string;
  label?: string;
  defaultValue?: string | number | null;
  required?: boolean;
  full?: boolean;
}) {
  return (
    <Field label={label} required={required} full={full} htmlFor={`f-${name}`}>
      <Input
        id={`f-${name}`}
        name={name}
        type="number"
        step="0.01"
        min="0"
        inputMode="decimal"
        defaultValue={defaultValue ?? ""}
        autoComplete="off"
      />
    </Field>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="text-sm text-red-600 sm:col-span-2 dark:text-red-400"
    >
      {message}
    </p>
  );
}
