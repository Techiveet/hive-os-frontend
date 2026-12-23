import type { ModuleNavItem } from "@/modules";

export {
  DASHBOARD_MODULE_IDS,
  DASHBOARD_NAV,
  DASHBOARD_SECONDARY,
  MODULE_ID_TO_SUBSCRIPTION_SLUG,
} from "@/modules";
export type { ModuleNavItem as NavItem } from "@/modules";
export type SidebarNavItem = ModuleNavItem & { sidebarApp?: boolean };

function matchScore(href: string, route: string): number {
  const [path, query] = href.split("?");
  const [currentPath, currentQuery] = route.split("?");
  const target = path.replace(/\/$/, "");
  const current = currentPath.replace(/\/$/, "");
  if (current !== target && (target === "/dashboard" || !current.startsWith(target + "/"))) return -1;
  const params = new URLSearchParams(currentQuery);
  const required = [...new URLSearchParams(query)];
  if (!required.every(([key, value]) => params.getAll(key).includes(value))) return -1;
  return target.length + required.length / 100;
}

export function findActiveNavItem(items: ModuleNavItem[], route: string): ModuleNavItem | undefined {
  let active: ModuleNavItem | undefined;
  let best = -1;
  for (const item of items) {
    const score = matchScore(item.href, route);
    if (score > best) {
      active = item;
      best = score;
    }
  }
  return active;
}
