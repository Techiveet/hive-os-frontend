import { headers } from "next/headers";

import { AuthPagePlaceholder } from "@/components/ui/loading-states";
import { fetchTenantBoot } from "@/lib/tenant-boot";
import { BusinessPreloader } from "@/modules/tenancy/components/business-preloader";

export default async function AuthLoading() {
  const boot = await fetchTenantBoot(await headers());

  return boot ? (
    <BusinessPreloader businessType={boot.businessType} name={boot.name} slug={boot.slug} />
  ) : (
    <AuthPagePlaceholder />
  );
}
