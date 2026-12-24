"use client";

import { CatalogFailed, CatalogLoading, OnboardingShell } from "@/modules/subscription/onboarding/onboarding-shell";
import { RequestForm } from "@/modules/subscription/onboarding/request-form";
import { usePublicCatalog } from "@/modules/subscription/onboarding/catalog";
import { useMounted } from "@/modules/subscription/onboarding/use-mounted";

export default function RequestDemoPage() {
  const { catalog, failed, retry } = usePublicCatalog();
  const mounted = useMounted();

  if (mounted && catalog) return <RequestForm purpose="demo" catalog={catalog} />;

  return (
    <OnboardingShell businessType="" name="">
      {mounted && failed ? <CatalogFailed onRetry={retry} /> : <CatalogLoading />}
    </OnboardingShell>
  );
}
