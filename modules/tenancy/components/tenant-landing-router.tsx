"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import { useTranslation } from "@/store/use-translation";
import { resolveLandingTemplate } from "@/modules/tenancy/landing-template";

const TenantTemplateLoadingShell = () => (
  <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 text-white" role="status" aria-live="polite">
    <div className="flex flex-col items-center gap-3">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <p className="font-mono text-xs uppercase tracking-widest text-slate-400">Loading workspace...</p>
    </div>
  </div>
);

const TenantBusinessLanding = dynamic(
  () =>
    import("@/modules/tenancy/components/tenant-business-landing").then(
      (m) => m.TenantBusinessLanding,
    ),
  { ssr: false, loading: TenantTemplateLoadingShell },
);
const RestaurantLandingTemplate = dynamic(
  () =>
    import("@/modules/tenancy/components/restaurant-landing-template").then(
      (m) => m.RestaurantLandingTemplate,
    ),
  { ssr: false, loading: TenantTemplateLoadingShell },
);
const B2BLandingTemplate = dynamic(
  () => import("@/modules/tenancy/components/b2b-landing-template"),
  { ssr: false, loading: TenantTemplateLoadingShell },
);
const LmsLandingTemplate = dynamic(
  () => import("@/modules/tenancy/components/lms-landing-template"),
  { ssr: false, loading: TenantTemplateLoadingShell },
);
const MarketplacePreloader = dynamic(
  () =>
    import("@/modules/b2b-marketplace/components/MarketplacePreloader").then(
      (m) => m.MarketplacePreloader,
    ),
  { ssr: false, loading: TenantTemplateLoadingShell },
);
const LmsPreloader = dynamic(
  () => import("@/modules/Lms/components/lms-preloader").then((m) => m.LmsPreloader),
  { ssr: false, loading: TenantTemplateLoadingShell },
);

type TenantLandingFamily = "b2b" | "lms" | "hospitality" | "generic";

const HOSPITALITY_TEMPLATE_KEYS = new Set([
  "savory-lounge-nightclub",
  "savory-lounge",
  "restaurant-modern",
  "hotel-hospitality",
  "restaurant",
]);
const B2B_TEMPLATE_KEYS = new Set(["b2b-marketplace", "b2b"]);
const LMS_TEMPLATE_KEYS = new Set(["lms-academy", "lms"]);
const HOSPITALITY_BUSINESS_TYPES = new Set([
  "restaurant",
  "hotel",
  "nightclub",
  "lounge",
  "hospitality",
  "bistro",
]);
const B2B_BUSINESS_TYPES = new Set(["b2b", "wholesale", "trade"]);
const LMS_BUSINESS_TYPES = new Set(["lms", "education"]);

function familyFromTemplateKey(key: string): TenantLandingFamily | null {
  if (B2B_TEMPLATE_KEYS.has(key)) return "b2b";
  if (LMS_TEMPLATE_KEYS.has(key)) return "lms";
  if (HOSPITALITY_TEMPLATE_KEYS.has(key)) return "hospitality";
  return null;
}

function familyFromBusinessType(type: string | null | undefined): TenantLandingFamily | null {
  const value = String(type ?? "");
  if (!value || value === "general" || value === "signature") return null;
  if (B2B_BUSINESS_TYPES.has(value)) return "b2b";
  if (LMS_BUSINESS_TYPES.has(value)) return "lms";
  if (HOSPITALITY_BUSINESS_TYPES.has(value)) return "hospitality";
  return null;
}

/** Slug is only a default for tenants that have not committed a template yet. */
function familyFromSlug(slug: string | null | undefined): TenantLandingFamily | null {
  if (!slug) return null;
  if (slug === "global-b2b") return "b2b";
  if (slug === "lms-demo" || slug.includes("lms")) return "lms";
  if (slug === "savory-lounge" || slug === "lanouveil") return "hospitality";
  return null;
}

function resolveTenantLandingFamily(input: {
  templateKey?: string | null;
  templateBusinessType?: string | null;
  businessType?: string | null;
  slug?: string | null;
}): TenantLandingFamily {
  const templateKey = input.templateKey ?? "";
  const fromKey = familyFromTemplateKey(templateKey);
  if (fromKey) return fromKey;

  // A committed preset we do not have a dedicated React page for (water,
  // technology, a custom HTML package) must win over the host slug.
  // lanouveil would otherwise keep rendering the restaurant page.
  if (templateKey) {
    return familyFromBusinessType(input.templateBusinessType) ?? "generic";
  }

  return (
    familyFromBusinessType(input.templateBusinessType) ??
    familyFromBusinessType(input.businessType) ??
    familyFromSlug(input.slug) ??
    "generic"
  );
}

function RedirectToSignIn() {
  useEffect(() => {
    window.location.replace("/sign-in");
  }, []);

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-slate-950 text-white">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-slate-400 font-medium">Redirecting to login...</p>
      </div>
    </div>
  );
}

export interface TenantLandingRouterProps {
  isLoadingTenantLanding: boolean;
  tenantLandingPayload: any;
  brandSettings: any;
  detectedTenantSlug: string;
}

export function TenantLandingRouter({
  isLoadingTenantLanding,
  tenantLandingPayload,
  brandSettings,
  detectedTenantSlug,
}: TenantLandingRouterProps) {
  const { t } = useTranslation();

  const businessType = tenantLandingPayload?.business_type;
  const resolvedTemplate = resolveLandingTemplate(tenantLandingPayload?.landing_page_template);
  const selectedTemplateKey = resolvedTemplate.meta?.template_key ?? "";
  const hasCommittedTemplate = Boolean(tenantLandingPayload?.landing_page_template);
  const landingFamily = resolveTenantLandingFamily({
    templateKey: hasCommittedTemplate ? selectedTemplateKey : "",
    templateBusinessType: hasCommittedTemplate ? resolvedTemplate.meta?.business_type : null,
    businessType,
    slug: detectedTenantSlug,
  });
  const isHospitalityTemplate = landingFamily === "hospitality";
  const isLmsTemplate = landingFamily === "lms";
  const isB2BTemplate = landingFamily === "b2b";
  const hasCustomCode =
    (resolvedTemplate.rendering.mode === "custom_code" ||
      resolvedTemplate.rendering.mode === "raw_package") &&
    Boolean(resolvedTemplate.rendering.html?.trim());

  if (isLoadingTenantLanding) {
    const name = brandSettings?.app_title || detectedTenantSlug;
    if (isLmsTemplate) return <LmsPreloader brandName={name} />;
    if (isHospitalityTemplate) return <TenantTemplateLoadingShell />;
    return <MarketplacePreloader brandName={name} />;
  }

  const hasAssignedTemplate = Boolean(
    (tenantLandingPayload?.has_template && tenantLandingPayload?.landing_page_template) ||
      isHospitalityTemplate ||
      isLmsTemplate ||
      isB2BTemplate ||
      hasCustomCode ||
      [
        "lms-academy",
        "savory-lounge-nightclub",
        "b2b-marketplace",
        "restaurant-modern",
        "hotel-hospitality",
        "water-beverage",
        "technology-company",
        "lms",
        "savory-lounge",
        "b2b",
        "restaurant",
        "water-bottling",
        "software-development",
      ].includes(selectedTemplateKey) ||
      [
        "lanouveil",
        "global-b2b",
        "savory-lounge",
        "aquauno",
        "aquavivo",
        "techive",
        "lms-demo",
      ].includes(detectedTenantSlug),
  );

  if (!hasAssignedTemplate) {
    return <RedirectToSignIn />;
  }

  if (isLmsTemplate) {
    return (
      <LmsLandingTemplate
        brandSettings={brandSettings}
        template={resolvedTemplate}
        tenantName={
          tenantLandingPayload?.tenant?.name ||
          brandSettings?.app_title ||
          detectedTenantSlug ||
          t("landing.common.tenant_workspace", "Tenant Workspace")
        }
      />
    );
  }

  if (isB2BTemplate) {
    return (
      <B2BLandingTemplate
        brandSettings={brandSettings}
        template={resolvedTemplate}
        tenantName={
          tenantLandingPayload?.tenant?.name ||
          brandSettings?.app_title ||
          detectedTenantSlug ||
          t("landing.common.tenant_workspace", "Tenant Workspace")
        }
      />
    );
  }

  if (isHospitalityTemplate) {
    return (
      <RestaurantLandingTemplate
        brandSettings={brandSettings}
        template={resolvedTemplate}
        tenantName={
          tenantLandingPayload?.tenant?.name ||
          brandSettings?.app_title ||
          detectedTenantSlug ||
          t("landing.common.tenant_workspace", "Tenant Workspace")
        }
      />
    );
  }

  return (
    <TenantBusinessLanding
      brandSettings={brandSettings}
      businessLabel={
        tenantLandingPayload?.business_type_meta?.label ||
        tenantLandingPayload?.business_type ||
        t("landing.common.general_business", "General Business")
      }
      template={resolvedTemplate}
      tenantName={
        tenantLandingPayload?.tenant?.name ||
        brandSettings?.app_title ||
        detectedTenantSlug ||
        t("landing.common.tenant_workspace", "Tenant Workspace")
      }
      tenantData={tenantLandingPayload?.tenant_data || tenantLandingPayload?.tenant}
      collections={tenantLandingPayload?.collections}
    />
  );
}
