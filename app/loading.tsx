import { headers } from "next/headers";

import { fetchTenantBoot } from "@/lib/tenant-boot";
import { BusinessPreloader } from "@/modules/tenancy/components/business-preloader";

/**
 * Root loading boundary. A workspace address shows the scene for its own kind
 * of business; the platform's own site shows the HIVE.OS shell.
 *
 * Keep this file free of `"use client"` imports: Next.js would serialize them
 * into the root <LoadingBoundary> <head> preload tags of every public page.
 */
export default async function RootLoading() {
  const boot = await fetchTenantBoot(await headers());

  if (boot) {
    return <BusinessPreloader businessType={boot.businessType} name={boot.name} slug={boot.slug} />;
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-background px-6">
      <div className="pointer-events-none absolute -left-24 top-12 h-64 w-64 rounded-full bg-primary/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-10 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />

      <div className="relative w-full max-w-3xl rounded-[2rem] border border-border/50 bg-card/70 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mb-8 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
            <span className="h-6 w-6 animate-pulse rounded-full bg-primary/40" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-[0.35em] text-primary/80">
              HIVE.OS
            </p>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-foreground">
              Preparing HIVE.OS
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Booting the application shell and synchronizing your environment.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[1.5rem] border border-border/50 bg-background/60 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="h-4 w-28 animate-pulse rounded-full bg-muted" />
                <div className="mt-3 h-8 w-52 animate-pulse rounded-xl bg-muted" />
              </div>
              <div className="h-12 w-12 animate-pulse rounded-2xl bg-muted" />
            </div>
            <div className="mt-6 space-y-3">
              <div className="h-10 w-full animate-pulse rounded-xl bg-muted" />
              <div className="h-10 w-5/6 animate-pulse rounded-xl bg-muted" />
              <div className="h-10 w-4/6 animate-pulse rounded-xl bg-muted" />
            </div>
          </div>

          <div className="rounded-[1.5rem] border border-border/50 bg-background/60 p-5">
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-primary">
              Secure Boot
            </p>
            <div className="mt-5 space-y-4">
              {["Session", "Translations", "Branding"].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-3 rounded-2xl border border-border/40 bg-card/50 p-4"
                >
                  <div className="h-10 w-10 animate-pulse rounded-xl bg-muted" />
                  <div className="flex-1">
                    <div className="h-3 w-24 animate-pulse rounded-full bg-muted" />
                    <div className="mt-2 h-3 w-40 animate-pulse rounded-full bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
