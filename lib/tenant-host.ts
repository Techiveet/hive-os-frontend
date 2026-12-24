/**
 * Which workspace a request is for, from its Host header.
 *
 * Kept free of "server-only" and React so proxy.ts can use the same rules as
 * the server components.
 */

export type HeaderReader = {
  get(name: string): string | null;
};

const normalizeHost = (value: string | null | undefined): string | null => {
  if (!value) return null;

  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.+$/, "") || null;
};

const extractConfiguredHost = (value: string | null | undefined): string | null => {
  const normalized = normalizeHost(value);
  if (!normalized) return null;

  try {
    return normalizeHost(new URL(value as string).hostname);
  } catch {
    return normalized;
  }
};

const centralHosts = (): string[] => {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "gulfingot.com";
  const configuredHosts = [
    rootDomain,
    `hive.${rootDomain}`,
    `hive-backend.${rootDomain}`,
    `hive-queue.${rootDomain}`,
    extractConfiguredHost(process.env.NEXT_PUBLIC_APP_URL),
    extractConfiguredHost(process.env.NEXT_PUBLIC_API_URL),
    ...(process.env.NEXT_PUBLIC_CENTRAL_DOMAINS?.split(",") ?? []).map((value) => normalizeHost(value)),
  ].filter((value): value is string => Boolean(value));

  return Array.from(new Set(["localhost", "127.0.0.1", "10.0.2.2", ...configuredHosts]));
};

export const tenantIdFromHost = (host: string | null): string | null => {
  const normalized = normalizeHost(host);
  if (
    !normalized ||
    centralHosts().includes(normalized) ||
    /^(\d{1,3}\.){3}\d{1,3}$/.test(normalized)
  ) return null;

  if (normalized.endsWith(".localhost")) {
    return normalized.split(".")[0] || null;
  }

  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "gulfingot.com";
  if (normalized.endsWith(`.${rootDomain}`)) {
    return normalized.replace(`.${rootDomain}`, "");
  }

  return normalized;
};

export const requestHost = (requestHeaders?: HeaderReader): string | null =>
  normalizeHost(requestHeaders?.get("x-forwarded-host") || requestHeaders?.get("host") || null);
