"use client";

import { useEffect } from "react";
import { useTranslation } from "@/store/use-translation";
import { FullScreenPlaceholder } from "@/components/ui/loading-states";
import { useTenantBoot, WorkspacePreloader } from "@/modules/tenancy/components/tenant-boot-provider";

export function TranslationProvider({ children }: { children: React.ReactNode }) {
  const tenantBoot = useTenantBoot();
  const { initLocale, isReady, locale } = useTranslation();

  useEffect(() => {
    initLocale();
  }, [initLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Prevent UI flashing by showing a subtle loader while the dictionary fetches
  if (!isReady) {
    if (tenantBoot) return <WorkspacePreloader />;

    return (
      <FullScreenPlaceholder
        label="Loading language matrix"
        detail="Preparing localized content and dashboard labels for this workspace."
      />
    );
  }

  return <>{children}</>;
}
