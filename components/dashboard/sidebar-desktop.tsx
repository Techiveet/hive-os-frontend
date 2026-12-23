"use client";

import React, { useCallback, useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Command,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Layers,
  ChevronDown,
  ChevronRight,
  FileType,
  Mail,
  Boxes,
  Warehouse,
  MessageCircle,
  LayoutTemplate,
  Bot,
  RefreshCcw,
  ListTodo,
  CheckCircle,
  Plus,
  Utensils,
  GraduationCap,
  UsersRound,
  CreditCard,
  Fingerprint,
  WalletCards,
  BadgeDollarSign,
  ChartNoAxesCombined,
  HandCoins,
  Factory,
  Compass,
  FileText,
  Sprout,
  LifeBuoy,
  ShieldCheck,
  Telescope,
  Truck,
  Building2,
  Car,
  Handshake,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useChatAccess } from "@/hooks/use-chat-access";
import {
  DASHBOARD_MODULE_IDS,
  DASHBOARD_NAV,
  DASHBOARD_SECONDARY,
  MODULE_ID_TO_SUBSCRIPTION_SLUG,
  findActiveNavItem,
  type NavItem,
} from "./nav";
import { usePermissions } from "@/hooks/use-permissions";
import { useTranslation } from "@/store/use-translation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useBusinessType } from "@/hooks/use-business-type";
import { useTenantModuleAccess } from "@/hooks/use-tenant-module-access";
import { requiredSubscriptionModules } from "@/lib/subscription-module-scope";
import { cn } from "@/lib/utils";
import {
  getAuthHeaders,
  getBackendApiRoot,
  getBackendStorageUrl,
  getTenantHeaders,
  getWorkspaceScopeKey,
  isTenantSession,
} from "@/lib/runtime-context";
import { handleAuthFailureResponse, logoutHiveSession } from "@/lib/auth-sync";
import { TOUR_EXPAND_NAV_EVENT } from "@/lib/tour-events";

import { useSidebarNavigation } from "./use-sidebar-navigation";
import { findSidebarResults, sidebarAppItems, SidebarSearchInput, SidebarSearchResults } from "./sidebar-search";

type SidebarIcon = React.ComponentType<{
  className?: string;
  "aria-hidden"?: boolean;
}>;

// ðŸš€ SECURE BRAND LOGO
const SecureSidebarLogo = ({
  path,
  fallbackTitle,
  collapsed,
}: {
  path?: string;
  fallbackTitle?: string;
  collapsed: boolean;
}) => {
  const { t } = useTranslation();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!path) {
      setBlobUrl(null);
      return;
    }
    let isMounted = true;
    const fullUrl = getBackendStorageUrl(path);

    if (!fullUrl) {
      setBlobUrl(null);
      return;
    }

    let objectUrl: string | null = null;
    const fetchLogo = async () => {
      try {
        const res = await fetch(fullUrl, { headers: getAuthHeaders() });
        if (await handleAuthFailureResponse(res)) {
          return;
        }
        if (!res.ok) throw new Error("Fetch blocked by server");

        const contentType = res.headers.get("content-type");
        if (!contentType?.startsWith("image/")) throw new Error("Not an image");

        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (isMounted) setBlobUrl(objectUrl);
      } catch {
        if (isMounted) setBlobUrl(fullUrl);
      }
    };

    fetchLogo();
    return () => {
      isMounted = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  return (
    <div
      className={cn(
        "group flex items-center gap-3 min-w-0",
        collapsed ? "justify-center" : "",
      )}
    >
      {blobUrl ? (
        <div className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden transition-transform group-hover:scale-[1.02]",
          collapsed
            ? "h-12 w-12 rounded-xl border border-border/50 bg-card/60 p-1 shadow-md"
            : "h-14 min-w-0 max-w-[168px]",
        )}>
          <img
            src={blobUrl}
            alt={`${fallbackTitle || "HIVE.OS"} logo`}
            className={cn(
              "object-contain",
              collapsed ? "h-11 w-11" : "max-h-14 w-auto max-w-[168px]",
            )}
          />
        </div>
      ) : (
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform group-hover:scale-110">
          <Command className="h-5 w-5" />
        </div>
      )}
      {!collapsed && !blobUrl && (
        <div className="leading-tight min-w-0 flex-1">
          <div className="text-base font-black tracking-tighter font-space truncate max-w-[160px]" title={fallbackTitle || "HIVE.OS"}>
            {fallbackTitle || "HIVE.OS"}
          </div>
          <div className="text-[11px] uppercase tracking-widest text-muted-foreground font-mono">
            {t("nav.control_hub", "Control Hub")}
          </div>
        </div>
      )}
    </div>
  );
};

export function DashboardSidebarDesktop({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const widthClass = collapsed ? "w-[76px]" : "w-[248px]";

  return (
    <aside
      className={cn(
        `mr-4 hidden shrink-0 lg:block transition-all duration-300 ease-out`,
        widthClass,
      )}
    >
      <div className="glass-panel hive-sidebar-panel sticky top-4 h-[calc(100vh-2rem)] rounded-[1.5rem] p-2 overflow-hidden flex flex-col">
        <React.Suspense fallback={null}><SidebarInner collapsed={collapsed} onToggle={onToggle} /></React.Suspense>
      </div>
    </aside>
  );
}


function SidebarInner({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams().toString();
  const route = searchParams ? pathname + "?" + searchParams : pathname;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme } = useTheme();
  const { hasAnyPermission } = usePermissions();
  const { hasModule, moduleAccess } = useTenantModuleAccess();
  const { hasChatWorkspace, hasMailboxModule } = useChatAccess();
  const { hasBusinessType } = useBusinessType();
  const { t } = useTranslation();

  const menu = useSidebarNavigation("desktop");
  const searchQuery = menu.query.trim();
  const [isMounted, setIsMounted] = useState(false);
  const [isTenantNode, setIsTenantNode] = useState(false);

  const isModulesOpen = menu.groups.includes("modules");
  const isInventoryOpen = menu.groups.includes("inventory");
  const isWarehouseOpen = menu.groups.includes("warehouse");
  const isHospitalityOpen = menu.groups.includes("hospitality");
  const isProjectManagementOpen = menu.groups.includes("projectmanagement");
  const isWorkflowOpen = menu.groups.includes("workflow");
  const isLmsOpen = menu.groups.includes("lms");
  const isB2BMarketplaceOpen = menu.groups.includes("b2b-marketplace");
  const isLandingTemplatesOpen = menu.groups.includes("landing-templates");
  const isHumanResourcesOpen = menu.groups.includes("humanresources");
  const isEmployeeIdManagementOpen = menu.groups.includes("identitycards");
  const isAttendanceOpen = menu.groups.includes("attendance");
  const isPayrollOpen = menu.groups.includes("payroll");
  const isFinanceOpen = menu.groups.includes("finance");
  const isPerformanceOpen = menu.groups.includes("performance");
  const isProcurementOpen = menu.groups.includes("procurement");
  const isSupplyChainOpen = menu.groups.includes("supplychain");
  const isLogisticsOpen = menu.groups.includes("logistics");
  const isSalesOpen = menu.groups.includes("sales");
  const isCrmOpen = menu.groups.includes("crm");
  const isFleetOpen = menu.groups.includes("fleet");
  const isPropertyOpen = menu.groups.includes("property");
  const isParkingOpen = menu.groups.includes("parking");
  const isServiceOpen = menu.groups.includes("service");
  const isInternalAuditOpen = menu.groups.includes("internal-audit");
  const isStrategyOpen = menu.groups.includes("strategy");
  const isDocumentsOpen = menu.groups.includes("document-management");
  const isDailyReportsOpen = menu.groups.includes("daily-reports");
  const isVantageOpen = menu.groups.includes("vantage");
  const isAgricultureOpen = menu.groups.includes("agriculture");
  const isProductionOpen = menu.groups.includes("production");
  const isSupportBotOpen = menu.groups.includes("support_bot");
  const isVideoConferencingOpen = menu.groups.includes("video-conferencing");
  const isAppsOpen = menu.groups.includes("apps");
  const canAccessConverter =
    hasAnyPermission(["use_document_converter", "manage_storage"]) &&
    (!isTenantNode || hasModule("document_converter"));
  const canAccessMail =
    hasAnyPermission([
      "view_mail",
      "manage_mail",
      "read_mail_messages",
      "view_mail_counts",
      "view_mail_folders",
      "compose_mail",
      "send_mail",
    ]) &&
    (!isTenantNode || hasMailboxModule);

  useEffect(() => {
    setIsMounted(true);
    setIsTenantNode(isTenantSession());
  }, []);



  const workspaceScope = getWorkspaceScopeKey();

  const { data: brandData } = useQuery({
    // Same key as PublicBrandSyncProvider: it is the same request, so React
    // Query fetches it once per page instead of once per consumer.
    queryKey: ["publicBrandSettings", workspaceScope],
    staleTime: 600000,
    queryFn: async () => {
      const res = await fetch(`${getBackendApiRoot()}/settings/brand/public`, {
        headers: {
          Accept: "application/json",
          ...getTenantHeaders(),
        },
      });
      if (!res.ok) {
        return null;
      }
      return res.json();
    },
    enabled: isMounted,
  });

  const brandSettings = brandData?.data;

  const handleLogout = async () => {
    // Revoke the token server-side before dropping local state. Clearing
    // storage alone left a live bearer token that kept working outside the
    // browser until it expired on its own.
    await logoutHiveSession();
    queryClient.clear();
    router.push("/sign-in");
  };

  const hasAccess = useCallback(
    (item: NavItem) => {
      if (item.audience === "central" && isTenantNode) return false;
      if (item.audience === "tenant" && !isTenantNode) return false;
      if (!isTenantNode && item.moduleId === "subscription")
        return hasAnyPermission(["manage_tenants", "provision_tenants"]);
      if (isTenantNode && item.href === "/dashboard/tenants") return false;
      if (
        item.businessTypes &&
        item.businessTypes.length > 0 &&
        !hasBusinessType(item.businessTypes)
      )
        return false;
      if (isTenantNode) {
        const rawSlug = item.subscriptionSlug ?? MODULE_ID_TO_SUBSCRIPTION_SLUG[item.moduleId];
        if (rawSlug) {
          const requiredModules = requiredSubscriptionModules(
            rawSlug,
            moduleAccess?.submodule_mode === "selected",
          );
          if (!requiredModules.some((slug) => hasModule(slug))) return false;
        }
      }
      if (!item.permissions || item.permissions.length === 0) return true;
      return hasAnyPermission(item.permissions);
    },
    [hasAnyPermission, hasBusinessType, hasModule, isTenantNode, moduleAccess?.submodule_mode],
  );

  const filteredNav = useMemo(() => isMounted ? DASHBOARD_NAV.filter(hasAccess) : [], [hasAccess, isMounted]);
  const accessibleSecondary = useMemo(() => isMounted ? DASHBOARD_SECONDARY.filter(hasAccess) : [], [hasAccess, isMounted]);

  const filteredSecondary = useMemo(
    () =>
      accessibleSecondary.filter(
        (item) => !DASHBOARD_MODULE_IDS.has(item.moduleId),
      ),
    [accessibleSecondary],
  );

  const moduleNavItems = [
    ...filteredNav.filter((item) => DASHBOARD_MODULE_IDS.has(item.moduleId)),
    ...accessibleSecondary.filter((item) =>
      DASHBOARD_MODULE_IDS.has(item.moduleId),
    ),
  ];
  const standardNavItems = filteredNav.filter(
    (item) => !DASHBOARD_MODULE_IDS.has(item.moduleId),
  );
  const inventoryModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "inventory",
  );
  const hospitalityModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "hospitality",
  );
  const warehouseModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "warehouse",
  );
  const projectManagementModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "projectmanagement",
  );
  const workflowModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "workflow",
  );
  const lmsModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "lms",
  );
  const b2bMarketplaceModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "b2b-marketplace",
  );
  const landingTemplatesModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "landing-templates",
  );
  const humanResourcesModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "humanresources",
  );
  const identityCardsModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "identitycards",
  );
  const attendanceModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "attendance",
  );
  const payrollModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "payroll",
  );
  const financeModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "finance",
  );
  const performanceModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "performance",
  );
  const procurementModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "procurement",
  );
  const supplyChainModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "supplychain",
  );
  const logisticsModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "logistics",
  );
  const salesModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "sales",
  );
  const crmModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "crm",
  );
  const fleetModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "fleet",
  );
  const propertyModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "property",
  );
  const parkingModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "parking",
  );
  const serviceModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "service",
  );
  const internalAuditModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "internal-audit",
  );
  const documentsModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "document-management",
  );
  const dailyReportsModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "daily-reports",
  );
  const strategyModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "strategy",
  );
  const vantageModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "vantage",
  );
  const agricultureModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "agriculture",
  );
  const productionModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "production",
  );
  const supportBotModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "support_bot",
  );
  const videoConferencingModuleItems = moduleNavItems.filter(
    (item) => item.moduleId === "video-conferencing",
  );
  const appItems = sidebarAppItems(canAccessConverter, canAccessMail, hasChatWorkspace);

  const menuItems = [...appItems, ...filteredNav, ...accessibleSecondary];
  const activeItem = findActiveNavItem(menuItems, route);
  const activeHref = activeItem?.href;
  const activeModule = activeItem && DASHBOARD_MODULE_IDS.has(activeItem.moduleId) ? activeItem.moduleId : undefined;
  const isAnyModuleRouteActive = Boolean(activeModule);
  const isAppActive = appItems.some((item) => item.href === activeHref);
  const searchResults = searchQuery ? findSidebarResults(menuItems, searchQuery, t) : [];
  const { ready, openGroups, search } = menu;

  useEffect(() => {
    if (!ready) return;
    if (activeModule) openGroups(["modules", activeModule]);
    if (isAppActive) openGroups(["apps"]);
  }, [route, ready, activeModule, isAppActive, openGroups]);

  React.useLayoutEffect(() => {
    if (isMounted) menu.syncMenu(route, activeHref, !collapsed);
  });

  useEffect(() => {
    const expandAll = () => {
      search("");
      openGroups(["modules", "apps", ...DASHBOARD_MODULE_IDS]);
    };
    window.addEventListener(TOUR_EXPAND_NAV_EVENT, expandAll);
    return () => window.removeEventListener(TOUR_EXPAND_NAV_EVENT, expandAll);
  }, [openGroups, search]);

  useEffect(() => {
    if (collapsed) search("");
  }, [collapsed, search]);

  const renderModuleSection = ({
    items,
    label,
    icon: Icon,
    openState,
    onToggle,
  }: {
    items: NavItem[];
    label: string;
    icon: SidebarIcon;
    openState: boolean;
    onToggle: () => void;
  }) => {
    if (items.length === 0) return null;

    const moduleId = items[0].moduleId;
    const sectionId = `desktop-module-${moduleId}`;
    const isModuleActive = activeModule === moduleId;

    return (
      <div className="flex flex-col gap-1">
        <h3>
          <button
            id={`tour-subnav-${moduleId}`}
            type="button"
            onClick={onToggle}
            aria-expanded={openState}
            aria-controls={sectionId}
            className={cn(
              "group flex min-h-11 w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
              isModuleActive
                ? "border border-primary/30 bg-primary/15 font-extrabold text-primary shadow-sm"
                : "hive-sidebar-subsection-idle",
            )}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Icon aria-hidden={true} className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </span>
            {openState ? (
              <ChevronDown
                aria-hidden={true}
                className="h-4 w-4 shrink-0 opacity-50"
              />
            ) : (
              <ChevronRight
                aria-hidden={true}
                className="h-4 w-4 shrink-0 opacity-50"
              />
            )}
          </button>
        </h3>

        {openState && (
          <div id={sectionId} className="flex flex-col gap-1 pl-4">
            {items.map((item) => {
              const active = item.href === activeHref;
              const ItemIcon = item.icon;
              const itemLabel = t(item.translationKey, item.fallbackLabel);

              return (
                <Link scroll={false}
                  key={item.href}
                  id={item.tourId}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    active
                      ? "hive-sidebar-nested-active"
                      : "hive-sidebar-nested-idle",
                  )}
                >
                  <ItemIcon
                    aria-hidden={true}
                    className="h-4 w-4 shrink-0"
                  />
                  <span className="truncate">{itemLabel}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const brand = useMemo(() => {
    const isDark = resolvedTheme === "dark";
    // Fall back to the other variant rather than rendering nothing. Most tenants
    // upload a single logo, and requiring both meant the brand disappeared
    // entirely in whichever theme they had not filled in.
    const logoUrl = isDark
      ? brandSettings?.logo_dark || brandSettings?.logo_light
      : brandSettings?.logo_light || brandSettings?.logo_dark;
    // Likewise, a collapsed sidebar with no dedicated icon falls back to the logo.
    const sidebarIconUrl = brandSettings?.sidebar_icon || logoUrl;
    const displayLogo = collapsed ? sidebarIconUrl : logoUrl;

    return (
      <div id="tour-sidebar-brand" className="mb-2 shrink-0">
        <div
          className={cn(
            "relative flex items-center gap-3 px-1 py-1",
            collapsed ? "justify-center" : "justify-between",
          )}
        >
          <Link scroll={false}
            aria-current={activeHref === "/dashboard" ? "page" : undefined} href="/dashboard"
            aria-label={`${brandSettings?.app_title || "HIVE.OS"} dashboard`}
            className={cn(
              "group flex items-center gap-3 min-w-0 flex-1",
              collapsed ? "justify-center" : "",
            )}
          >
            <SecureSidebarLogo
              path={displayLogo}
              fallbackTitle={brandSettings?.app_title}
              collapsed={collapsed}
            />
          </Link>
          {!collapsed && (
            <Button
              variant="ghost"
              onClick={onToggle}
              aria-label={t("global.collapse_sidebar", "Collapse sidebar")}
              aria-expanded={true}
              className="h-9 w-9 rounded-xl p-0 text-muted-foreground shrink-0 border border-border/40 bg-background/40 hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all"
            >
              <PanelLeftClose className="h-5 w-5" />
            </Button>
          )}
        </div>
        {collapsed && (
          <div className="mt-4 flex justify-center">
            <Button
              variant="ghost"
              onClick={onToggle}
              aria-label={t("global.expand_sidebar", "Expand sidebar")}
              aria-expanded={false}
              className="h-10 w-10 rounded-2xl p-0 border border-border/40 bg-background/60 hover:bg-primary/10 hover:text-primary hover:border-primary/30 text-muted-foreground shadow-sm transition-all"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </Button>
          </div>
        )}
      </div>
    );
  }, [collapsed, onToggle, brandSettings, resolvedTheme]);

  return (
    <div className="flex h-full flex-col">
      {brand}

      {!collapsed && (
        <SidebarSearchInput
          query={menu.query}
          onChange={menu.search}
          nav={menu.navRef}
          label={t("nav.search_menu_label", "Search menu")}
          placeholder={t("topbar.search_menu", "Search menu...")}
        />
      )}

      <nav
        ref={menu.attachNav}
        onScroll={collapsed ? undefined : menu.rememberScroll}
        id="tour-sidebar-nav"
        aria-label={t("nav.dashboard_nav", "Dashboard navigation")}
        className="mt-3 flex-1 space-y-1 overflow-y-auto min-h-0 py-1 pr-1 custom-scrollbar"
      >
        {searchQuery ? (
          <SidebarSearchResults
            results={searchResults}
            activeHref={activeHref}
            onSelect={(href) => menu.selectResult(route, href)}
            emptyLabel={t("nav.no_matches", "No matches found")}
          />
        ) : (
          <>
            {standardNavItems.map((item) => {
              const active = item.href === activeHref;
              const Icon = item.icon;
              const label = t(item.translationKey, item.fallbackLabel);

              return (
                <Link scroll={false}
                  key={item.href}
                  id={item.tourId}
                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all duration-200",
                    collapsed ? "justify-center px-0 py-2" : "",
                    active
                      ? "hive-sidebar-nav-active"
                      : "hive-sidebar-nav-idle",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-primary-foreground" : "",
                    )}
                  />
                  {!collapsed && <span className="truncate">{label}</span>}
                </Link>
              );
            })}

            {moduleNavItems.length > 0 && !collapsed && (
              <div className="mt-2 flex flex-col gap-1">
                <button
                  type="button"
                  id="tour-nav-modules"
                  onClick={() => menu.setGroup("modules", !isModulesOpen)}
                  aria-expanded={isModulesOpen}
                  aria-controls="desktop-module-sections"
                  className={cn(
                    "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isAnyModuleRouteActive
                      ? "hive-sidebar-nav-active font-extrabold"
                      : "hive-sidebar-section-idle"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Boxes aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {t("nav.modules", "Modules")}
                    </span>
                  </div>
                  {isModulesOpen ? (
                    <ChevronDown
                      aria-hidden="true"
                      className="h-4 w-4 opacity-50"
                    />
                  ) : (
                    <ChevronRight
                      aria-hidden="true"
                      className="h-4 w-4 opacity-50"
                    />
                  )}
                </button>

                {isModulesOpen && (
                  <div
                    id="desktop-module-sections"
                    className="flex flex-col gap-1 pl-4 mt-1 animate-in slide-in-from-top-2 duration-200"
                  >
                    {inventoryModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-inventory"
                          type="button"
                          aria-expanded={isInventoryOpen}
                          aria-controls="desktop-inventory-links"
                          onClick={() => menu.setGroup("inventory", !isInventoryOpen)}
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "inventory"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <Boxes className={cn("h-4 w-4 shrink-0", activeModule === "inventory" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.inventory", "Inventory")}
                            </span>
                          </div>
                          {isInventoryOpen ? (
                            <ChevronDown aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          )}
                        </button>
                        {isInventoryOpen && (
                          <div id="desktop-inventory-links"
                            className="flex flex-col gap-1 pl-4">
                            {inventoryModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {hospitalityModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-hospitality"
                          type="button"
                          aria-expanded={isHospitalityOpen}
                          aria-controls="desktop-hospitality-links"
                          onClick={() =>
                            menu.setGroup("hospitality", !isHospitalityOpen)
                          }
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "hospitality"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <Utensils className={cn("h-4 w-4 shrink-0", activeModule === "hospitality" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.hospitality", "Hospitality")}
                            </span>
                          </div>
                          {isHospitalityOpen ? (
                            <ChevronDown aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          )}
                        </button>
                        {isHospitalityOpen && (
                          <div id="desktop-hospitality-links"
                            className="flex flex-col gap-1 pl-4">
                            {hospitalityModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {warehouseModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-warehouse"
                          type="button"
                          aria-expanded={isWarehouseOpen}
                          aria-controls="desktop-warehouse-links"
                          onClick={() => menu.setGroup("warehouse", !isWarehouseOpen)}
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "warehouse"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <Warehouse className={cn("h-4 w-4 shrink-0", activeModule === "warehouse" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.warehouse", "Warehouse")}
                            </span>
                          </div>
                          {isWarehouseOpen ? (
                            <ChevronDown aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          )}
                        </button>
                        {isWarehouseOpen && (
                          <div id="desktop-warehouse-links"
                            className="flex flex-col gap-1 pl-4">
                            {warehouseModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {humanResourcesModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <h3>
                          <button
                            id="tour-subnav-human-resources"
                            type="button"
                            onClick={() =>
                              menu.setGroup("humanresources", !isHumanResourcesOpen)
                            }
                            aria-expanded={isHumanResourcesOpen}
                            aria-controls="desktop-human-resources-links"
                            className={cn(
                              "group flex min-h-11 w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-amber-800 dark:focus-visible:ring-amber-400",
                              activeModule === "humanresources"
                                ? "border border-amber-800 bg-amber-500/15 font-extrabold text-amber-800 shadow-sm dark:border-amber-400 dark:text-amber-400"
                                : "hive-sidebar-subsection-idle"
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <UsersRound
                                aria-hidden="true"
                                className={cn(
                                  "h-4 w-4 shrink-0",
                                  activeModule === "humanresources"
                                    ? "text-amber-800 dark:text-amber-400"
                                    : ""
                                )}
                              />
                              <span className="truncate">
                                {t("nav.human_resources", "Human Resources")}
                              </span>
                            </div>
                            {isHumanResourcesOpen ? (
                              <ChevronDown
                                aria-hidden="true"
                                className="h-4 w-4 opacity-50"
                              />
                            ) : (
                              <ChevronRight
                                aria-hidden="true"
                                className="h-4 w-4 opacity-50"
                              />
                            )}
                          </button>
                        </h3>
                        {isHumanResourcesOpen && (
                          <div
                            id="desktop-human-resources-links"
                            className="flex flex-col gap-1 pl-4"
                          >
                            {humanResourcesModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );
                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0"
                                  />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {renderModuleSection({
                      items: identityCardsModuleItems,
                      label: t(
                        "nav.employee_id_management",
                        "Employee ID Management",
                      ),
                      icon: CreditCard,
                      openState: isEmployeeIdManagementOpen,
                      onToggle: () =>
                        menu.setGroup("identitycards", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: attendanceModuleItems,
                      label: t("nav.attendance", "Attendance Management"),
                      icon: Fingerprint,
                      openState: isAttendanceOpen,
                      onToggle: () =>
                        menu.setGroup("attendance", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: payrollModuleItems,
                      label: t("nav.payroll", "Payroll Management"),
                      icon: WalletCards,
                      openState: isPayrollOpen,
                      onToggle: () => menu.setGroup("payroll", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: financeModuleItems,
                      label: t("nav.finance", "Financial Management"),
                      icon: BadgeDollarSign,
                      openState: isFinanceOpen,
                      onToggle: () => menu.setGroup("finance", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: procurementModuleItems,
                      label: t("nav.procurement", "Procurement Management"),
                      icon: HandCoins,
                      openState: isProcurementOpen,
                      onToggle: () => menu.setGroup("procurement", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: supplyChainModuleItems,
                      label: t("nav.supply_chain", "Supply Chain Management"),
                      icon: Truck,
                      openState: isSupplyChainOpen,
                      onToggle: () => menu.setGroup("supplychain", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: logisticsModuleItems,
                      label: t(
                        "nav.logistics",
                        "Logistics & Freight Forwarding",
                      ),
                      icon: Truck,
                      openState: isLogisticsOpen,
                      onToggle: () => menu.setGroup("logistics", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: salesModuleItems,
                      label: t("nav.sales", "Sales Management"),
                      icon: BadgeDollarSign,
                      openState: isSalesOpen,
                      onToggle: () => menu.setGroup("sales", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: crmModuleItems,
                      label: t("nav.crm", "Customer Relationships"),
                      icon: Handshake,
                      openState: isCrmOpen,
                      onToggle: () => menu.setGroup("crm", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: fleetModuleItems,
                      label: t("nav.fleet", "Fleet Management"),
                      icon: Truck,
                      openState: isFleetOpen,
                      onToggle: () => menu.setGroup("fleet", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: propertyModuleItems,
                      label: t("nav.property", "Property Management"),
                      icon: Building2,
                      openState: isPropertyOpen,
                      onToggle: () => menu.setGroup("property", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: parkingModuleItems,
                      label: t("nav.parking", "Car Parking"),
                      icon: Car,
                      openState: isParkingOpen,
                      onToggle: () => menu.setGroup("parking", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: serviceModuleItems,
                      label: t("nav.service", "Service and Maintenance"),
                      icon: LifeBuoy,
                      openState: isServiceOpen,
                      onToggle: () => menu.setGroup("service", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: internalAuditModuleItems,
                      label: t("nav.internal_audit", "Internal Audit"),
                      icon: ShieldCheck,
                      openState: isInternalAuditOpen,
                      onToggle: () => menu.setGroup("internal-audit", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: strategyModuleItems,
                      label: t("nav.strategy", "Strategic Planning"),
                      icon: Compass,
                      openState: isStrategyOpen,
                      onToggle: () => menu.setGroup("strategy", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: documentsModuleItems,
                      label: t("nav.document_management", "Documents and Letters"),
                      icon: FileText,
                      openState: isDocumentsOpen,
                      onToggle: () => menu.setGroup("document-management", (value) => !value),
                    })}
                    {renderModuleSection({
                      items: dailyReportsModuleItems,
                      label: t("nav.daily_reports", "Daily Reports"),
                      icon: FileText,
                      openState: isDailyReportsOpen,
                      onToggle: () => menu.setGroup("daily-reports", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: vantageModuleItems,
                      label: t("nav.vantage", "Vantage"),
                      icon: Telescope,
                      openState: isVantageOpen,
                      onToggle: () => menu.setGroup("vantage", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: agricultureModuleItems,
                      label: t("nav.agriculture", "Agriculture"),
                      icon: Sprout,
                      openState: isAgricultureOpen,
                      onToggle: () => menu.setGroup("agriculture", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: performanceModuleItems,
                      label: t("nav.performance", "Performance Management"),
                      icon: ChartNoAxesCombined,
                      openState: isPerformanceOpen,
                      onToggle: () => menu.setGroup("performance", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: productionModuleItems,
                      label: t("nav.production", "Production Management"),
                      icon: Factory,
                      openState: isProductionOpen,
                      onToggle: () => menu.setGroup("production", (value) => !value),
                    })}

                    {projectManagementModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-pm"
                          type="button"
                          aria-expanded={isProjectManagementOpen}
                          aria-controls="desktop-project-management-links"
                          onClick={() =>
                            menu.setGroup("projectmanagement", !isProjectManagementOpen)
                          }
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "projectmanagement"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle",
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <ListTodo className={cn("h-4 w-4 shrink-0", activeModule === "projectmanagement" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.project_management", "Project Management")}
                            </span>
                          </div>
                          {isProjectManagementOpen ? (
                            <ChevronDown aria-hidden="true" className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true" className="h-4 w-4 opacity-50" />
                          )}
                        </button>

                        {isProjectManagementOpen && (
                          <div
                            id="desktop-project-management-links"
                            className="flex flex-col gap-1 pl-4 mb-2"
                          >
                            {projectManagementModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}

                            {projectManagementModuleItems.some(
                              (item) =>
                                item.href ===
                                "/dashboard/project-management/projects",
                            ) && (
                              <div className="pt-2 pb-1 pr-2">
                                <Button
                                  size="sm"
                                  className="w-full h-8 text-[11px] font-bold rounded-xl gap-1.5 shadow-md shadow-primary/20"
                                  onClick={() => {
                                    router.push(
                                      "/dashboard/project-management/projects?create=true",
                                    );
                                  }}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {t("nav.pm_create_project", "Create Project")}
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {workflowModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-workflow"
                          type="button"
                          aria-expanded={isWorkflowOpen}
                          aria-controls="desktop-workflow-links"
                          onClick={() => menu.setGroup("workflow", !isWorkflowOpen)}
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "workflow"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <CheckCircle className={cn("h-4 w-4 shrink-0", activeModule === "workflow" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.workflow", "Workflow")}
                            </span>
                          </div>
                          {isWorkflowOpen ? (
                            <ChevronDown aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          )}
                        </button>
                        {isWorkflowOpen && (
                          <div id="desktop-workflow-links"
                            className="flex flex-col gap-1 pl-4">
                            {workflowModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {lmsModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-lms"
                          type="button"
                          aria-expanded={isLmsOpen}
                          aria-controls="desktop-lms-links"
                          onClick={() => menu.setGroup("lms", !isLmsOpen)}
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "lms"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <GraduationCap className={cn("h-4 w-4 shrink-0", activeModule === "lms" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.lms", "LMS")}
                            </span>
                          </div>
                          {isLmsOpen ? (
                            <ChevronDown aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          )}
                        </button>
                        {isLmsOpen && (
                          <div id="desktop-lms-links"
                            className="flex flex-col gap-1 pl-4">
                            {lmsModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {b2bMarketplaceModuleItems.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <button
                          id="tour-subnav-b2b"
                          type="button"
                          aria-expanded={isB2BMarketplaceOpen}
                          aria-controls="desktop-b2b-marketplace-links"
                          onClick={() =>
                            menu.setGroup("b2b-marketplace", !isB2BMarketplaceOpen)
                          }
                          className={cn(
                            "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeModule === "b2b-marketplace"
                              ? "bg-primary/15 text-primary font-extrabold border border-primary/30 shadow-sm"
                              : "hive-sidebar-subsection-idle"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <Boxes className={cn("h-4 w-4 shrink-0", activeModule === "b2b-marketplace" ? "text-primary font-bold" : "")} />
                            <span className="truncate">
                              {t("nav.b2bMarketplace", "B2B Marketplace")}
                            </span>
                          </div>
                          {isB2BMarketplaceOpen ? (
                            <ChevronDown aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          ) : (
                            <ChevronRight aria-hidden="true"
                            className="h-4 w-4 opacity-50" />
                          )}
                        </button>
                        {isB2BMarketplaceOpen && (
                          <div id="desktop-b2b-marketplace-links"
                            className="flex flex-col gap-1 pl-4">
                            {b2bMarketplaceModuleItems.map((item) => {
                              const active = item.href === activeHref;
                              const Icon = item.icon;
                              const label = t(
                                item.translationKey,
                                item.fallbackLabel,
                              );

                              return (
                                <Link scroll={false}
                                  key={item.href}
                                  id={item.tourId}
                                  href={item.href}
                                  aria-current={active ? "page" : undefined}
                                  className={cn(
                                    "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                                    active
                                      ? "hive-sidebar-nested-active"
                                      : "hive-sidebar-nested-idle",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {renderModuleSection({
                      items: landingTemplatesModuleItems,
                      label: t("nav.landing_pages", "Landing Pages"),
                      icon: LayoutTemplate,
                      openState: isLandingTemplatesOpen,
                      onToggle: () =>
                        menu.setGroup("landing-templates", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: supportBotModuleItems,
                      label: t("nav.support_bot", "AI Support Bot"),
                      icon: Bot,
                      openState: isSupportBotOpen,
                      onToggle: () => menu.setGroup("support_bot", (value) => !value),
                    })}

                    {renderModuleSection({
                      items: videoConferencingModuleItems,
                      label: t("nav.video_conferencing", "Video Conferencing"),
                      icon: Video,
                      openState: isVideoConferencingOpen,
                      onToggle: () =>
                        menu.setGroup("video-conferencing", (value) => !value),
                    })}
                  </div>
                )}
              </div>
            )}

            {moduleNavItems.length > 0 && collapsed && (
              <div className="mt-1 flex flex-col gap-1">
                <button
                  type="button"
                  id="tour-nav-modules"
                  onClick={() => menu.setGroup("modules", !isModulesOpen)}
                  title={t("nav.modules", "Modules")}
                  aria-label={t("nav.modules", "Modules")}
                  aria-expanded={isModulesOpen}
                  aria-controls="desktop-collapsed-module-links"
                  className="group flex min-h-11 items-center justify-center rounded-xl px-0 py-2.5 text-[13px] transition-all duration-200 text-muted-foreground hover:bg-muted/80 hover:text-foreground border border-transparent outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Boxes aria-hidden="true" className="h-4 w-4 shrink-0" />
                </button>

                {isModulesOpen && (
                  <div id="desktop-collapsed-module-links" className="contents">
                    {moduleNavItems.map((item) => {
                    const active = item.href === activeHref;
                    const Icon = item.icon;
                    const label = t(item.translationKey, item.fallbackLabel);

                    return (
                      <Link scroll={false}
                        key={item.href}
                        id={item.tourId}
                        href={item.href}
                        title={label}
                        aria-label={label}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex min-h-11 items-center justify-center rounded-xl px-0 py-2.5 text-[13px] transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          active
                            ? "bg-primary text-neutral-950 shadow-lg shadow-primary/25 font-bold"
                            : "text-muted-foreground font-semibold hover:bg-muted/80 hover:text-foreground border border-transparent",
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-neutral-950" : "",
                          )}
                        />
                      </Link>
                    );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ðŸš€ THE NEW APPS DROPDOWN */}
        {isMounted &&
          (canAccessConverter || canAccessMail || hasChatWorkspace) &&
          !searchQuery && (
            <div className="mt-2 flex flex-col gap-1">
              <button
                id="tour-nav-apps"
                onClick={() => menu.setGroup("apps", !isAppsOpen)}
                aria-expanded={isAppsOpen}
                aria-controls="desktop-apps-links"
                className={cn(
                  "group flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-all duration-200 outline-none",
                  isAppActive ? "hive-sidebar-nav-active" : "hive-sidebar-section-idle",
                  collapsed ? "justify-center px-0 py-2.5" : "",
                )}
                title={
                  collapsed ? t("nav.apps_tools", "Apps & Tools") : undefined
                }
              >
                <div className="flex items-center gap-3">
                  <Layers className="h-4 w-4 shrink-0" />
                  {!collapsed && (
                    <span className="truncate">
                      {t("nav.apps_tools", "Apps & Tools")}
                    </span>
                  )}
                </div>
                {!collapsed &&
                  (isAppsOpen ? (
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  ) : (
                    <ChevronRight className="h-4 w-4 opacity-50" />
                  ))}
              </button>

              {/* Sub-menu (Open state for Desktop) */}
              {!collapsed && isAppsOpen && (
                <div id="desktop-apps-links" className="flex flex-col gap-1 pl-4 mt-1 animate-in slide-in-from-top-2 duration-200">
                  {canAccessConverter && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/tools/converters" ? "page" : undefined} href="/dashboard/tools/converters"
                      id="tour-nav-converters-hub"
                      className={cn(
                        "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                        pathname.startsWith("/dashboard/tools/converters")
                          ? "hive-sidebar-nested-active"
                          : "hive-sidebar-nested-idle",
                      )}
                    >
                      <RefreshCcw className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {t("nav.tools_converters", "Converters")}
                      </span>
                    </Link>
                  )}
                  {canAccessConverter && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/tools/converter" ? "page" : undefined} href="/dashboard/tools/converter"
                      id="tour-nav-converter"
                      className={cn(
                        "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                        pathname === "/dashboard/tools/converter"
                          ? "hive-sidebar-nested-active"
                          : "hive-sidebar-nested-idle",
                      )}
                    >
                      <FileType className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {t("nav.tools_converter", "HTML to PDF")}
                      </span>
                    </Link>
                  )}

                  {canAccessMail && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/mail" ? "page" : undefined} href="/dashboard/mail"
                      id="tour-nav-mail"
                      className={cn(
                        "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                        pathname.includes("/dashboard/mail")
                          ? "hive-sidebar-nested-active"
                          : "hive-sidebar-nested-idle",
                      )}
                    >
                      <Mail className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {t("nav.mail", "Internal Mail")}
                      </span>
                    </Link>
                  )}

                  {hasChatWorkspace && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/chat" ? "page" : undefined} href="/dashboard/chat"
                      id="tour-nav-chat"
                      className={cn(
                        "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
                        pathname.includes("/dashboard/chat")
                          ? "hive-sidebar-nested-active"
                          : "hive-sidebar-nested-idle",
                      )}
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {t("nav.chat", "Real-time Chat")}
                      </span>
                    </Link>
                  )}
                </div>
              )}

              {/* Sub-menu (Collapsed mode shortcut) */}
              {collapsed && (
                <>
                  {canAccessConverter && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/tools/converters" ? "page" : undefined} href="/dashboard/tools/converters"
                      title={t("nav.tools_converters_hub", "Converters Hub")}
                      className={cn(
                        "group flex items-center justify-center rounded-xl px-0 py-2.5 text-[13px] transition-all duration-200 mt-1",
                        pathname.startsWith("/dashboard/tools/converters")
                          ? "bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25"
                          : "text-muted-foreground hover:bg-muted/80 hover:text-foreground font-semibold",
                      )}
                    >
                      <RefreshCcw className="h-4 w-4 shrink-0" />
                    </Link>
                  )}
                  {canAccessConverter && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/tools/converter" ? "page" : undefined} href="/dashboard/tools/converter"
                      title="HTML to PDF"
                      className={cn(
                        "group flex items-center justify-center rounded-xl px-0 py-2.5 text-[13px] transition-all duration-200 mt-1",
                        pathname === "/dashboard/tools/converter"
                          ? "bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25"
                          : "text-muted-foreground hover:bg-muted/80 hover:text-foreground font-semibold",
                      )}
                    >
                      <FileType className="h-4 w-4 shrink-0" />
                    </Link>
                  )}
                  {canAccessMail && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/mail" ? "page" : undefined} href="/dashboard/mail"
                      title="Internal Mail"
                      className={cn(
                        "group flex items-center justify-center rounded-xl px-0 py-2.5 text-[13px] transition-all duration-200 mt-1",
                        pathname.includes("/dashboard/mail")
                          ? "bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25"
                          : "text-muted-foreground hover:bg-muted/80 hover:text-foreground font-semibold",
                      )}
                    >
                      <Mail className="h-4 w-4 shrink-0" />
                    </Link>
                  )}
                  {hasChatWorkspace && (
                    <Link scroll={false}
                      aria-current={activeHref === "/dashboard/chat" ? "page" : undefined} href="/dashboard/chat"
                      title="Real-time Chat"
                      className={cn(
                        "group flex items-center justify-center rounded-xl px-0 py-2.5 text-[13px] transition-all duration-200 mt-1",
                        pathname.includes("/dashboard/chat")
                          ? "bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25"
                          : "text-muted-foreground hover:bg-muted/80 hover:text-foreground font-semibold",
                      )}
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                    </Link>
                  )}
                </>
              )}
            </div>
          )}


      </nav>

      {isMounted && (
        <div
          id="tour-sidebar-secondary"
          hidden={Boolean(searchQuery)}
          className="mt-3 shrink-0 space-y-2 border-t border-border/40 pt-4"
        >
          {filteredSecondary.map((item) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            const label = t(item.translationKey, item.fallbackLabel);

            return (
              <Link scroll={false}
                key={item.href}
                id={item.tourId}
                href={item.href}
                                  aria-current={active ? "page" : undefined}
                title={collapsed ? label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all duration-200",
                  collapsed ? "justify-center px-0 py-2" : "",
                  active ? "hive-sidebar-nav-active" : "hive-sidebar-nav-idle",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}

          <button
            onClick={handleLogout}
            className={cn(
              "w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-bold text-destructive transition-colors hover:bg-destructive/15",
              collapsed ? "justify-center px-0 py-2" : "",
            )}
            title={
              collapsed ? t("nav.disconnect", "Disconnect Node") : undefined
            }
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <span className="truncate">
                {t("nav.disconnect", "Disconnect Node")}
              </span>
            )}
          </button>

          <div
            className={cn(
              "flex items-center rounded-xl border border-border/40 bg-background/50 px-2.5 py-1.5 mt-2",
              collapsed ? "justify-center flex-col gap-2" : "justify-between",
            )}
          >
            {!collapsed && (
              <div className="text-xs text-muted-foreground font-bold uppercase tracking-wider">
                {t("nav.theme", "Theme")}
              </div>
            )}
            <ThemeToggle />
          </div>
        </div>
      )}
    </div>
  );
}
