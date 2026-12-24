"use client";

import * as React from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSay } from "./use-say";

export const inputClass = "h-13 rounded-xl bg-background px-4 text-base md:text-base";

export function FieldError({ id, children }: { id?: string; children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-2 flex items-start gap-2 text-sm font-medium text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

type TextFieldProps = Omit<React.ComponentProps<"input">, "onChange" | "id"> & {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
};

export function TextField({ id, label, value, onChange, hint, error, optional, prefix, suffix, className, ...input }: TextFieldProps) {
  const say = useSay();

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-base font-medium">
        {label}
        {optional ? <span className="ml-2 text-sm font-normal text-muted-foreground">{say("optional")}</span> : null}
      </label>
      <div className="relative flex items-center">
        {prefix ? <span className="pointer-events-none absolute left-4 text-base text-muted-foreground">{prefix}</span> : null}
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(inputClass, className)}
          {...input}
        />
        {suffix}
      </div>
      {error
        ? <FieldError id={`${id}-error`}>{error}</FieldError>
        : hint ? <p id={`${id}-hint`} className="mt-2 text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function PasswordField(props: Omit<TextFieldProps, "type" | "suffix">) {
  const say = useSay();
  const [shown, setShown] = React.useState(false);

  return (
    <TextField
      {...props}
      type={shown ? "text" : "password"}
      className="pr-14"
      suffix={(
        <button
          type="button"
          onClick={() => setShown((value) => !value)}
          aria-label={shown ? say("Hide password") : say("Show password")}
          className="absolute right-1 flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          {shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      )}
    />
  );
}

type Choice = {
  value: string;
  label: React.ReactNode;
  detail?: React.ReactNode;
  aside?: React.ReactNode;
};

/** One answer out of a few, as rows that are easy to tap. */
export function ChoiceList({ name, legend, hideLegend, choices, value, onChange, error, columns }: {
  name: string;
  legend: string;
  hideLegend?: boolean;
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  columns?: boolean;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={cn("mb-2 text-base font-medium", hideLegend && "sr-only")}>{legend}</legend>
      <div className={cn("grid gap-2", columns && "sm:grid-cols-2")}>
        {choices.map((choice) => {
          const checked = choice.value === value;
          return (
            <label
              key={choice.value}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border bg-background px-4 py-3.5",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                checked ? "border-primary bg-primary/8 ring-1 ring-primary" : "border-border/60 hover:border-border",
              )}
            >
              <input
                type="radio"
                name={name}
                value={choice.value}
                checked={checked}
                onChange={() => onChange(choice.value)}
                data-invalid={Boolean(error)}
                className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline-none"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-medium">{choice.label}</span>
                  {choice.aside}
                </span>
                {choice.detail ? <span className="mt-0.5 block text-sm text-muted-foreground">{choice.detail}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError>{error}</FieldError>
    </fieldset>
  );
}

export function CheckRow({ label, detail, aside, checked, disabled, onChange }: {
  label: string;
  detail?: string;
  aside?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={cn("flex min-h-12 items-start gap-3 py-3", disabled ? "cursor-default" : "cursor-pointer")}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-primary"
      />
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {detail ? <span className="mt-0.5 block text-sm text-muted-foreground">{detail}</span> : null}
      </span>
      {aside ? <span className="shrink-0 text-sm text-muted-foreground">{aside}</span> : null}
    </label>
  );
}

/** Optional questions, closed until someone wants them. */
export function MoreOptions({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) {
  return (
    <details className="group border-y border-border/50">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-medium">{title}</span>
          <span className="block text-sm text-muted-foreground">{detail}</span>
        </span>
        <span aria-hidden="true" className="text-2xl font-light text-muted-foreground transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="space-y-8 pt-3 pb-7">{children}</div>
    </details>
  );
}
