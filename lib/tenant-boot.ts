import { requestHost, tenantIdFromHost, type HeaderReader } from "@/lib/tenant-host";

/** What is known about a workspace before any of its pages are drawn. */
export type TenantBoot = {
  slug: string;
  name: string | null;
  businessType: string | null;
  /** null when the backend could not say; callers must then not redirect. */
  hasLanding: boolean | null;
};

const FRESH_MS = 60_000;
const RETRY_MS = 10_000;
const TIMEOUT_MS = 1_500;
const MAX_ENTRIES = 500;

const remembered = new Map<string, { until: number; boot: Promise<TenantBoot> }>();

async function requestBoot(slug: string): Promise<TenantBoot> {
  const unknown: TenantBoot = { slug, name: null, businessType: null, hasLanding: null };
  const base = (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  if (!base) return unknown;

  try {
    const response = await fetch(`${base}/tenant/public/boot`, {
      headers: { Accept: "application/json", "X-Tenant": slug },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return unknown;

    const data = (await response.json())?.data;
    return {
      slug,
      name: typeof data?.name === "string" ? data.name : null,
      businessType: typeof data?.business_type === "string" ? data.business_type : null,
      hasLanding: typeof data?.has_landing === "boolean" ? data.has_landing : null,
    };
  } catch {
    return unknown;
  }
}

/** Null on the platform's own hosts. Remembered for a minute per workspace. */
export async function fetchTenantBoot(requestHeaders: HeaderReader): Promise<TenantBoot | null> {
  const slug = tenantIdFromHost(requestHost(requestHeaders));
  if (!slug) return null;

  const known = remembered.get(slug);
  if (known && known.until > Date.now()) return known.boot;

  // The host is caller-supplied, so the memory must not grow with it.
  if (remembered.size >= MAX_ENTRIES) remembered.clear();

  const boot = requestBoot(slug);
  const entry = { until: Date.now() + FRESH_MS, boot };
  remembered.set(slug, entry);
  void boot.then((result) => {
    if (result.hasLanding === null) entry.until = Date.now() + RETRY_MS;
  });

  return boot;
}
