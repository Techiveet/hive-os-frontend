"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { ArrowLeft, Loader2 } from "lucide-react";

import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Button } from "@/components/ui/button";
import { getBackendApiRoot, getPublicServeUrl, getTenantHeaders, getWorkspaceScopeKey } from "@/lib/runtime-context";
import { cn } from "@/lib/utils";
import { businessKind } from "@/modules/tenancy/business-kind";
import { BusinessScene, businessPalette } from "@/modules/tenancy/components/business-preloader";
import { useSay } from "./use-say";

function BrandMark() {
  const { resolvedTheme } = useTheme();
  const { data } = useQuery({
    queryKey: ["publicBrandSettings", getWorkspaceScopeKey()],
    queryFn: async () => {
      const response = await fetch(`${getBackendApiRoot()}/settings/brand/public`, {
        headers: { Accept: "application/json", ...getTenantHeaders() },
      });
      if (!response.ok) throw new Error("Failed to fetch public brand settings");
      return response.json();
    },
    staleTime: 600_000,
    retry: 1,
  });

  // The cached brand can arrive before hydration; the server drew the default.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const brand = mounted ? data?.data : undefined;
  const name = brand?.app_title || "HIVE.OS";
  const logo = getPublicServeUrl(
    resolvedTheme === "dark" ? brand?.logo_dark || brand?.logo_light : brand?.logo_light || brand?.logo_dark,
  );

  return (
    <Link href="/" className="flex min-h-11 min-w-0 items-center font-space text-xl font-semibold tracking-tight">
      {logo
         
        ? <img src={logo} alt={name} className="h-8 w-auto max-w-44 object-contain" />
        : <span className="truncate">{name}</span>}
    </Link>
  );
}

/**
 * The form on one side and, on the other, the workspace taking shape: the
 * picture and colors of the chosen kind of business, with its name on the door.
 */
export function OnboardingShell({ businessType, name, address, children }: {
  businessType: string;
  name: string;
  address?: string;
  children: React.ReactNode;
}) {
  const say = useSay();
  const kind = businessKind(businessType);

  return (
    <div className="signup-onboarding min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(22rem,40vw)]">
      <div className="flex min-w-0 flex-col">
        <header className="flex h-18 items-center justify-between gap-3 px-5 sm:px-10">
          <BrandMark />
          <div className="flex shrink-0 items-center gap-1">
            <LanguageSwitcher />
            <Button asChild variant="ghost" className="px-3 text-base">
              <Link href="/sign-in">{say("Sign in")}</Link>
            </Button>
          </div>
        </header>

        <aside
          aria-hidden="true"
          className={cn(
            businessPalette(kind),
            "flex items-center gap-4 bg-(--ground) px-5 py-4 text-(--ink) transition-colors duration-500 motion-reduce:transition-none sm:px-10",
            "lg:fixed lg:inset-y-0 lg:right-0 lg:w-[max(22rem,40vw)] lg:flex-col lg:justify-center lg:gap-10 lg:p-12 lg:text-center",
          )}
        >
          <BusinessScene key={kind} kind={kind} className="w-24 shrink-0 lg:w-[min(24rem,80%)]" />
          <div className="min-w-0 lg:max-w-full">
            <p className={cn(
              "line-clamp-2 font-space text-xl leading-tight font-semibold tracking-tight text-balance wrap-anywhere lg:line-clamp-3 lg:text-4xl xl:text-5xl",
              !name.trim() && "opacity-60",
            )}>
              {name.trim() || say("Your business")}
            </p>
            {address ? <p className="mt-1 truncate text-sm lg:mt-4 lg:text-lg">{address}</p> : null}
          </div>
        </aside>

        <main className="mx-auto w-full max-w-xl flex-1 px-5 pt-9 pb-20 sm:px-10 lg:pt-14">{children}</main>
      </div>
    </div>
  );
}

export function StepHeading({ headingRef, title, lede, step, total, onBack }: {
  headingRef?: React.Ref<HTMLHeadingElement>;
  title: string;
  lede?: React.ReactNode;
  step?: number;
  total?: number;
  onBack?: () => void;
}) {
  const say = useSay();

  return (
    <div className="mb-8">
      {step && total ? (
        <div className="mb-5 flex min-h-11 items-center gap-4">
          {onBack ? (
            <Button type="button" variant="ghost" onClick={onBack} className="-ml-3 px-3 text-base">
              <ArrowLeft aria-hidden="true" />{say("Back")}
            </Button>
          ) : null}
          <div className="flex flex-1 items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: total }, (_, index) => (
              <span key={index} className={cn("h-1.5 flex-1 rounded-full", index < step ? "bg-primary" : "bg-border/35")} />
            ))}
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">{say("Step {n} of {total}", { n: step, total })}</p>
        </div>
      ) : null}
      <h1 ref={headingRef} tabIndex={-1} className="font-space text-3xl font-semibold tracking-tight text-balance focus:outline-none focus-visible:outline-none sm:text-4xl">
        {title}
      </h1>
      {lede ? <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">{lede}</p> : null}
    </div>
  );
}

export function MainButton({ busy, busyLabel, children, ...props }: React.ComponentProps<typeof Button> & { busy?: boolean; busyLabel?: string }) {
  return (
    <Button {...props} disabled={busy || props.disabled} className={cn("h-14 w-full rounded-xl text-base font-semibold", props.className)}>
      {busy ? <><Loader2 className="size-5 animate-spin" aria-hidden="true" />{busyLabel}</> : children}
    </Button>
  );
}

export function CatalogLoading() {
  const say = useSay();
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">{say("Loading…")}</span>
      <div className="h-10 w-3/4 animate-pulse rounded-lg bg-muted" />
      <div className="h-13 animate-pulse rounded-xl bg-muted" />
      <div className="grid grid-cols-3 gap-2.5">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-square animate-pulse rounded-xl bg-muted" />)}
      </div>
    </div>
  );
}

export function CatalogFailed({ onRetry }: { onRetry: () => void }) {
  const say = useSay();
  return (
    <div role="alert">
      <StepHeading title={say("The page could not load its options.")} lede={say("Check your internet connection, then try again.")} />
      <MainButton onClick={onRetry}>{say("Try again")}</MainButton>
    </div>
  );
}
