"use client";

import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type FancyOption = { value: string; label: string; disabled?: boolean };

type Props = {
  name?: string;
  options: FancyOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  id?: string;
};

/** Styled dropdown used everywhere. Submits through a hidden input when `name` is given. */
export function FancySelect({
  name,
  options,
  value,
  defaultValue = "",
  onValueChange,
  placeholder = "Select…",
  required,
  icon,
  disabled,
  className,
  triggerClassName,
  ariaLabel,
  id,
}: Props) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  return (
    <div className={cn("min-w-0", className)}>
      {name && <input type="hidden" name={name} value={current} />}
      <Select
        value={current === "" ? null : current}
        onValueChange={(v) => {
          const next = (v as string | null) ?? "";
          setInner(next);
          onValueChange?.(next);
        }}
        disabled={disabled}
      >
        <SelectTrigger
          id={id ?? (name ? `f-${name}` : undefined)}
          aria-label={ariaLabel}
          aria-required={required}
          className={cn("w-full", triggerClassName)}
        >
          {icon}
          <SelectValue>
            {(v: string | null) => {
              const o = options.find((x) => x.value === (v ?? ""));
              return o ? (
                <span className="truncate">{o.label}</span>
              ) : (
                <span className="truncate text-muted-foreground">{placeholder}</span>
              );
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="min-w-44">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
