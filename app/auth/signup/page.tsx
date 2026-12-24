"use client";

import { useState } from "react";

import { usePublicCatalog } from "@/modules/subscription/onboarding/catalog";
import { CatalogFailed, CatalogLoading, OnboardingShell } from "@/modules/subscription/onboarding/onboarding-shell";
import { RequestForm } from "@/modules/subscription/onboarding/request-form";
import { SelfSignup } from "@/modules/subscription/onboarding/self-signup";
import { useMounted } from "@/modules/subscription/onboarding/use-mounted";
import { hasCheckoutReturn } from "@/modules/subscription/onboarding/use-signup-order";

export default function SignupPage() {
  const { catalog, failed, retry } = usePublicCatalog();
  const mounted = useMounted();
  const [returning] = useState(() => typeof window !== "undefined" && hasCheckoutReturn());

  if (mounted && catalog) {
    // Someone coming back from payment still sees their order, even if prices
    // have since moved to "on request".
    return catalog.selfService || returning
      ? <SelfSignup catalog={catalog} />
      : <RequestForm purpose="workspace" catalog={catalog} />;
  }

  return (
    <OnboardingShell businessType="" name="">
      {mounted && failed ? <CatalogFailed onRetry={retry} /> : <CatalogLoading />}
    </OnboardingShell>
  );
}
