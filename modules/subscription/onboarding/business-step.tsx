"use client";

import * as React from "react";
import { Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  checkTenantAvailability,
  isValidTenantSlug,
  sanitizeTenantSlug,
  type TenantAvailabilityStatus,
} from "@/lib/tenant-availability";
import { getPlatformRootDomain } from "@/lib/runtime-context";
import { cn } from "@/lib/utils";
import { businessKind } from "@/modules/tenancy/business-kind";
import { BusinessScene, businessPalette } from "@/modules/tenancy/components/business-preloader";
import { FieldError, TextField } from "./fields";
import type { BusinessTypeOption } from "./types";
import { useSay } from "./use-say";

export type WorkspaceAddress = ReturnType<typeof useWorkspaceAddress>;

/**
 * The workspace address: written from the business name until someone types
 * their own, and checked against the addresses already in use.
 */
export function useWorkspaceAddress(businessName: string) {
  const [typed, setTyped] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [check, setCheck] = React.useState<{ slug: string; status: TenantAvailabilityStatus }>({ slug: "", status: "idle" });
  const slug = typed ?? sanitizeTenantSlug(businessName);

  React.useEffect(() => {
    if (!isValidTenantSlug(slug)) return;

    const controller = new AbortController();
    const settle = (status: TenantAvailabilityStatus) => {
      if (!controller.signal.aborted) setCheck({ slug, status });
    };
    const timer = setTimeout(() => {
      checkTenantAvailability(slug, controller.signal).then((result) => settle(result.status), () => settle("error"));
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [slug, attempt]);

  const status: TenantAvailabilityStatus = !slug
    ? "idle"
    : !isValidTenantSlug(slug)
      ? "invalid"
      : check.slug === slug ? check.status : "checking";

  return {
    slug,
    status,
    typed,
    host: slug ? `${slug}.${getPlatformRootDomain()}` : "",
    /** Empty goes back to following the business name. */
    setTyped: React.useCallback((value: string) => {
      setTyped(value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20) || null);
    }, []),
    retry: () => {
      setCheck({ slug: "", status: "idle" });
      setAttempt((value) => value + 1);
    },
  };
}

function AddressField({ address, showErrors }: { address: WorkspaceAddress; showErrors: boolean }) {
  const say = useSay();
  const [editing, setEditing] = React.useState(false);
  const { slug, status } = address;
  // A name in Amharic gives no address, so it has to be typed.
  const mustType = (status === "idle" && showErrors) || status === "invalid" || status === "taken" || status === "reserved";
  const problem = {
    idle: showErrors ? say("Enter a web address in English letters, for example aqua-uno.") : "",
    invalid: say("Use 3 to 20 small English letters, numbers or single hyphens."),
    taken: say("This address is taken. Try another one."),
    reserved: say("This address is reserved. Try another one."),
    checking: showErrors ? say("Wait a moment while the address is checked.") : "",
    error: "",
    available: "",
  }[status];
  const state = status === "checking"
    ? <span className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />{say("Checking…")}</span>
    : status === "available"
      ? <span className="flex items-center gap-1.5 font-medium text-primary"><Check className="size-4" aria-hidden="true" />{say("Available")}</span>
      : null;
  const retry = status === "error" ? (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm font-medium text-destructive">
      {say("The address could not be checked.")}
      <Button type="button" variant="link" className="h-auto p-0" onClick={address.retry}>{say("Try again")}</Button>
    </p>
  ) : null;

  if (!editing && !mustType) {
    if (!slug) return null;
    return (
      <div aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-3 text-sm">
          <span className="min-w-0 text-base wrap-anywhere">{address.host}</span>
          {state}
          <Button type="button" variant="link" className="px-1 underline" onClick={() => setEditing(true)}>{say("Change")}</Button>
        </div>
        {retry}
      </div>
    );
  }

  return (
    <div aria-live="polite">
      <TextField
        id="workspace-address"
        label={say("Web address")}
        value={slug}
        onChange={(value) => {
          setEditing(true);
          address.setTyped(value);
        }}
        maxLength={20}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        error={problem}
        hint={<span className="flex flex-wrap gap-x-3"><span className="wrap-anywhere">{address.host || say("Your team opens this address to sign in.")}</span>{state}</span>}
      />
      {retry}
    </div>
  );
}

export function BusinessTypePicker({ options, value, onChange, error }: {
  options: BusinessTypeOption[];
  value: string;
  onChange: (key: string) => void;
  error?: string;
}) {
  const say = useSay();
  // "General business" answers "none of these", so it comes last.
  const ordered = [...options].sort((a, b) => Number(a.key === "general") - Number(b.key === "general"));

  return (
    <fieldset>
      <legend className="mb-2 text-base font-medium">{say("What kind of business is it?")}</legend>
      <div className="grid grid-cols-3 gap-2.5">
        {ordered.map((option) => {
          const kind = businessKind(option.key);
          const checked = option.key === value;
          return (
            <label
              key={option.key}
              className={cn(
                "relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-background",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                checked ? "border-primary ring-2 ring-primary" : "border-border/40 hover:border-border",
              )}
            >
              <input
                type="radio"
                name="business-type"
                value={option.key}
                checked={checked}
                onChange={() => onChange(option.key)}
                data-invalid={Boolean(error)}
                className="absolute size-px opacity-0"
              />
              <span className={cn(businessPalette(kind), "flex justify-center bg-(--ground) px-3 py-2.5 text-(--ink)")}>
                <BusinessScene kind={kind} still className="w-16 sm:w-20" />
              </span>
              <span className="flex flex-1 items-center justify-center px-1.5 py-2.5 text-center text-[0.8125rem] leading-tight font-medium text-balance sm:text-sm">
                {say(option.label)}
              </span>
              {checked ? (
                <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-4" aria-hidden="true" />
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
      <FieldError>{error}</FieldError>
    </fieldset>
  );
}

export type BusinessErrors = { name?: string; type?: string; address?: boolean };

export function businessErrors(say: ReturnType<typeof useSay>, name: string, type: string): BusinessErrors {
  return {
    name: name.trim().length < 2 ? say("Enter your business name.") : undefined,
    type: type ? undefined : say("Choose the kind of business."),
  };
}

export function BusinessFields({ name, onName, type, onType, options, address, errors, showErrors }: {
  name: string;
  onName: (value: string) => void;
  type: string;
  onType: (value: string) => void;
  options: BusinessTypeOption[];
  address?: WorkspaceAddress;
  errors: BusinessErrors;
  showErrors: boolean;
}) {
  const say = useSay();

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <TextField
          id="business-name"
          label={say("Business name")}
          value={name}
          onChange={onName}
          autoComplete="organization"
          maxLength={120}
          error={showErrors ? errors.name : undefined}
        />
        {address && (address.typed || name.trim().length > 1) ? <AddressField address={address} showErrors={showErrors} /> : null}
      </div>
      <BusinessTypePicker options={options} value={type} onChange={onType} error={showErrors ? errors.type : undefined} />
    </div>
  );
}
