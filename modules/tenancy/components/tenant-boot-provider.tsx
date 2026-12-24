"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { TenantBoot } from "@/lib/tenant-boot";
import { BusinessPreloader } from "@/modules/tenancy/components/business-preloader";

const TenantBootContext = createContext<TenantBoot | null>(null);

export function TenantBootProvider({ boot, children }: { boot: TenantBoot | null; children: ReactNode }) {
  return <TenantBootContext.Provider value={boot}>{children}</TenantBootContext.Provider>;
}

/** The workspace this address belongs to; null on the platform's own site. */
export const useTenantBoot = () => useContext(TenantBootContext);

/** For client loading states, which know nothing but the address they are on. */
export function WorkspacePreloader({ name, businessType }: { name?: string | null; businessType?: string | null }) {
  const boot = useTenantBoot();

  return (
    <BusinessPreloader
      businessType={businessType || boot?.businessType}
      name={name || boot?.name}
      slug={boot?.slug}
    />
  );
}
