import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { fetchPublicSubscriptionCatalog } from "@/modules/subscription/api";
import { PUBLIC_CATALOG_QUERY_KEY, PUBLIC_CATALOG_STALE_TIME_MS } from "@/modules/subscription/public-catalog-query";
import type { SubscriptionBillingPolicy } from "@/modules/subscription/types";
import { FALLBACK_TENANT_BUSINESS_TYPES } from "@/modules/tenancy/landing-template";
import type { BankAccount, BusinessTypeOption, CatalogPlan, SignupCatalogModule, SignupLandingTemplate } from "./types";

export type PublicCatalog = {
  modules: SignupCatalogModule[];
  templates: SignupLandingTemplate[];
  businessTypes: BusinessTypeOption[];
  planPricing: Record<string, CatalogPlan>;
  planDefaults: Record<string, string[]>;
  policy?: SubscriptionBillingPolicy;
  provider: { code: string; label: string; configured: boolean; needsPhone: boolean; methods: { code: string; label: string }[] };
  directTransfer: { enabled: boolean; instructions?: string | null; accounts: BankAccount[] };
  /** Whether visitors choose a plan and pay here, or ask for a price first. */
  selfService: boolean;
};

export function usePublicCatalog() {
  const query = useQuery({
    queryKey: PUBLIC_CATALOG_QUERY_KEY,
    queryFn: fetchPublicSubscriptionCatalog,
    staleTime: PUBLIC_CATALOG_STALE_TIME_MS,
    // Checkout must confirm current pricing, so always revalidate on mount.
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const data = query.data?.data;

  const catalog = useMemo<PublicCatalog | undefined>(() => {
    if (!data) return undefined;

    const provider = data.payment_provider;
    const transfer = data.direct_transfer;
    const methods = provider?.payment_methods?.length ? provider.payment_methods : data.payment_methods ?? [];

    return {
      modules: data.catalog ?? [],
      templates: data.landing_templates ?? [],
      businessTypes: data.business_types?.length ? data.business_types : FALLBACK_TENANT_BUSINESS_TYPES,
      planPricing: data.plan_pricing ?? {},
      planDefaults: data.plan_defaults ?? {},
      policy: data.billing_policy,
      provider: {
        code: provider?.code ?? "",
        label: provider?.label ?? "",
        configured: provider?.configured ?? true,
        needsPhone: provider?.requires_billing_phone ?? true,
        // ArifPay asks for the bank or wallet on its own page.
        methods: provider?.code === "arifpay" || provider?.supports_payment_methods === false ? [] : methods,
      },
      directTransfer: {
        enabled: Boolean(transfer?.enabled && transfer?.configured && transfer?.bank_accounts?.length),
        instructions: transfer?.instructions,
        accounts: transfer?.bank_accounts ?? [],
      },
      selfService: data.billing_policy?.public_catalog_mode === "self_service"
        && Boolean(data.billing_policy?.public_show_subscription_types),
    };
  }, [data]);

  return { catalog, failed: query.isError && !catalog, retry: () => void query.refetch() };
}

/** The kind of business handed over in the link, when it is one we offer. */
export function businessTypeFromLink(options: BusinessTypeOption[]): string {
  const wanted = new URLSearchParams(window.location.search).get("business_type")?.trim().toLowerCase();
  if (wanted && options.some((option) => option.key === wanted)) return wanted;
  return options.length === 1 ? options[0].key : "";
}

export function createRequestId(): string {
  if (typeof window.crypto?.randomUUID === "function") return window.crypto.randomUUID();

  // randomUUID is missing on plain http addresses.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}
