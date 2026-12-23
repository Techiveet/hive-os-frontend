// components/dashboard/mobile-sidebar.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Boxes,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Command,
  FileType,
  Layers,
  LayoutTemplate,
  Bot,
  ListTodo,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Plus,
  RefreshCcw,
  Utensils,
  Warehouse,
  X,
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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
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

import { useSidebarNavigation } from "./use-sidebar-navigation";
import { findSidebarResults, sidebarAppItems, SidebarSearchInput, SidebarSearchResults } from "./sidebar-search";

type SidebarIcon = React.ComponentType<{
  className?: string;
  "aria-hidden"?: boolean;
}>;

const APP_PATH_PREFIXES = [
  "/dashboard/tools/converters",
  "/dashboard/tools/converter",
  "/dashboard/mail",
  "/dashboard/chat",
];

const isAppPath = (href: string) =>
  APP_PATH_PREFIXES.some(
    (prefix) => href === prefix || href.startsWith(`${prefix}/`),
  );

const SecureMobileLogo = ({
  path,
  fallbackTitle,
}: {
  path?: string;
  fallbackTitle?: string;
}) => {
  const { t } = useTranslation();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!path) {
      setBlobUrl(null);
      return;
    }

    let isMounted = true;
    let objectUrl: string | null = null;
    const fullUrl = getBackendStorageUrl(path);

    if (!fullUrl) {
      setBlobUrl(null);
      return;
    }

    const fetchLogo = async () => {
      try {
        const res = await fetch(fullUrl, { headers: getAuthHeaders() });

        if (await handleAuthFailureResponse(res)) {
          return;
        }

        if (!res.ok) {
          throw new Error("Fetch blocked by server");
        }

        const contentType = res.headers.get("content-type");
        if (!contentType?.startsWith("image/")) {
          throw new Error("Not an image");
        }

        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);

        if (isMounted) {
          setBlobUrl(objectUrl);
        }
      } catch {
        if (isMounted) {
          setBlobUrl(fullUrl);
        }
      }
    };

    fetchLogo();

    return () => {
      isMounted = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [path]);

  return (
    <div className="group flex min-w-0 items-center gap-3">
      {blobUrl ? (
        <div className="relative flex h-12 min-w-0 max-w-[190px] shrink items-center justify-start overflow-hidden transition-transform group-hover:scale-[1.02]">
          <img
            src={blobUrl}
            alt={`${fallbackTitle || "HIVE.OS"} logo`}
            className="max-h-12 w-auto max-w-[190px] object-contain"
          />
        </div>
      ) : (
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform group-hover:scale-110">
          <Command className="h-5 w-5" />
        </div>
      )}
      {!blobUrl && <div className="min-w-0 leading-tight">
        <div className="max-w-[170px] truncate font-space text-base font-black tracking-tighter" title={fallbackTitle || "HIVE.OS"}>
          {fallbackTitle || "HIVE.OS"}
        </div>
        <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          {t("nav.control_hub", "Control Hub")}
        </div>
      </div>}
    </div>
  );
};

export function MobileSidebar() {
  return <React.Suspense fallback={null}><MobileSidebarContent /></React.Suspense>;
}

function MobileSidebarContent() {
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

  const [open, setOpen] = useState(false);
  const menu = useSidebarNavigation("mobile");
  const searchQuery = menu.query.trim();
  const [isMounted, setIsMounted] = useState(false);
  const [isTenantNode, setIsTenantNode] = useState(false);

  // Desktop-matched defaults: all groups start closed, then route detection opens the active path.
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
  // Falls back to the other variant so a tenant that uploaded only one logo
  // still shows it in both themes instead of rendering nothing.
  const logoPath =
    resolvedTheme === "dark"
      ? brandSettings?.logo_dark || brandSettings?.logo_light
      : brandSettings?.logo_light || brandSettings?.logo_dark;

  const handleLogout = async () => {
    // Revoke the token server-side before dropping local state; clearing
    // storage alone leaves the bearer token usable outside the browser.
    await logoutHiveSession();
    queryClient.clear();
    setOpen(false);
    router.push("/sign-in");
  };

  const closeSheet = () => setOpen(false);

  const hasAccess = useCallback(
    (item: NavItem) => {
      if (item.audience === "central" && isTenantNode) return false;
      if (item.audience === "tenant" && !isTenantNode) return false;
      if (!isTenantNode && item.moduleId === "subscription") {
        return hasAnyPermission(["manage_tenants", "provision_tenants"]);
      }

      if (isTenantNode && item.href === "/dashboard/tenants") {
        return false;
      }

      if (
        item.businessTypes &&
        item.businessTypes.length > 0 &&
        !hasBusinessType(item.businessTypes)
      ) {
        return false;
      }

      if (isTenantNode) {
        const rawSlug = item.subscriptionSlug ?? MODULE_ID_TO_SUBSCRIPTION_SLUG[item.moduleId];
        if (rawSlug) {
          const requiredModules = requiredSubscriptionModules(
            rawSlug,
            moduleAccess?.submodule_mode === "selected",
          );

          if (!requiredModules.some((slug) => hasModule(slug))) {
            return false;
          }
        }
      }

      if (!item.permissions || item.permissions.length === 0) {
        return true;
      }

      return hasAnyPermission(item.permissions);
    },
    [hasAnyPermission, hasBusinessType, hasModule, isTenantNode, moduleAccess?.submodule_mode],
  );

  const filteredNav = useMemo(() => isMounted ? DASHBOARD_NAV.filter(hasAccess) : [], [hasAccess, isMounted]);
  const accessibleSecondary = useMemo(() => isMounted ? DASHBOARD_SECONDARY.filter(hasAccess) : [], [hasAccess, isMounted]);

  const filteredSecondary = useMemo(
    () =>
      accessibleSecondary.filter(
        (item) =>
          !DASHBOARD_MODULE_IDS.has(item.moduleId) && !isAppPath(item.href),
      ),
    [accessibleSecondary],
  );

  const moduleNavItems = useMemo(
    () => [
      ...filteredNav.filter((item) =>
        DASHBOARD_MODULE_IDS.has(item.moduleId),
      ),
      ...accessibleSecondary.filter((item) =>
        DASHBOARD_MODULE_IDS.has(item.moduleId),
      ),
    ],
    [accessibleSecondary, filteredNav],
  );

  const standardNavItems = useMemo(
    () =>
      filteredNav.filter(
        (item) =>
          !DASHBOARD_MODULE_IDS.has(item.moduleId) && !isAppPath(item.href),
      ),
    [filteredNav],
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
  const { ready, openGroups } = menu;

  useEffect(() => {
    if (!ready) return;
    if (activeModule) openGroups(["modules", activeModule]);
    if (isAppActive) openGroups(["apps"]);
  }, [route, ready, activeModule, isAppActive, openGroups]);

  React.useLayoutEffect(() => {
    if (isMounted) menu.syncMenu(route, activeHref, open);
  });

  const isActive = (href: string) => activeHref === href;

  const mainItemClass = (active: boolean) =>
    cn(
      "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all duration-200",
      active
        ? "bg-primary text-neutral-950 shadow-lg shadow-primary/25 font-bold"
        : "border border-transparent text-muted-foreground font-semibold hover:bg-muted/80 hover:text-foreground",
    );

  const nestedItemClass = (active: boolean) =>
    cn(
      "group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-200",
      active
        ? "bg-primary/10 text-primary font-bold"
        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground font-semibold",
    );

  const dropdownTriggerClass = (openState: boolean, isActiveSection?: boolean) =>
    cn(
      "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
      isActiveSection
        ? "bg-primary text-neutral-950 font-bold shadow-md shadow-primary/20"
        : openState
        ? "bg-muted/40 text-foreground"
        : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
    );

  const nestedTriggerClass = (openState: boolean, isActiveModule?: boolean) =>
    cn(
      "group flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary",
      isActiveModule
        ? "border border-primary/30 bg-primary/15 font-extrabold text-primary shadow-sm"
        : openState
        ? "bg-muted/30 text-foreground"
        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
    );

  const renderMainItem = (item: NavItem) => {
    const Icon = item.icon as SidebarIcon;
    const active = isActive(item.href);
    const label = t(item.translationKey, item.fallbackLabel);

    return (
      <SheetClose asChild key={item.href}>
        <Link scroll={false}
          id={item.tourId}
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={mainItemClass(active)}
        >
          <Icon
            aria-hidden={true}
            className={cn(
              "h-4 w-4 shrink-0",
              active ? "text-neutral-950" : "",
            )}
          />
          <span className="truncate">{label}</span>
        </Link>
      </SheetClose>
    );
  };

  const renderNestedItem = (item: NavItem) => {
    const Icon = item.icon as SidebarIcon;
    const active = item.href === activeHref;
    const label = t(item.translationKey, item.fallbackLabel);

    return (
      <SheetClose asChild key={item.href}>
        <Link scroll={false}
          id={item.tourId}
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={nestedItemClass(active)}
        >
          <Icon aria-hidden={true} className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </Link>
      </SheetClose>
    );
  };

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
    const sectionId = `mobile-module-${items[0]?.moduleId ?? "section"}`;
    const isAnyItemActive = activeModule === items[0].moduleId;

    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={openState}
          aria-controls={sectionId}
          className={nestedTriggerClass(openState, isAnyItemActive)}
        >
          <div className="flex items-center gap-3">
            <Icon aria-hidden={true} className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </div>
          {openState ? (
            <ChevronDown aria-hidden="true" className="h-4 w-4 opacity-50" />
          ) : (
            <ChevronRight aria-hidden="true" className="h-4 w-4 opacity-50" />
          )}
        </button>

        {openState && (
          <div
            id={sectionId}
            className="flex flex-col gap-1 pl-4 animate-in slide-in-from-top-1 duration-200"
          >
            {items.map((item) => renderNestedItem(item))}
          </div>
        )}
      </div>
    );
  };

  const renderProjectManagementSection = () => {
    if (projectManagementModuleItems.length === 0) return null;

    return (
      <div className="flex flex-col gap-1">
        <div
          className={cn(
            "group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] font-semibold transition-all duration-200",
            isProjectManagementOpen
              ? "bg-muted/30 text-foreground"
              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          )}
        >
          <SheetClose asChild>
            <Link scroll={false}
              aria-current={activeHref === "/dashboard/project-management" ? "page" : undefined} href="/dashboard/project-management"
              className="flex flex-1 items-center gap-3 overflow-hidden"
            >
              <ListTodo className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate font-bold text-foreground">
                {t("nav.project_management", "Project Management")}
              </span>
            </Link>
          </SheetClose>
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              menu.setGroup("projectmanagement", (value) => !value);
            }}
            className="rounded-md p-1 text-primary transition-colors hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--primary-readable))]"
            aria-expanded={isProjectManagementOpen}
            aria-controls="mobile-project-management-links"
            aria-label={t(
              "nav.toggle_project_management",
              "Toggle project management menu",
            )}
          >
            {isProjectManagementOpen ? (
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>

        {isProjectManagementOpen && (
          <div
            id="mobile-project-management-links"
            className="mb-2 flex flex-col gap-1 pl-4 animate-in slide-in-from-top-1 duration-200"
          >
            {projectManagementModuleItems.map((item) =>
              renderNestedItem(item),
            )}

            {projectManagementModuleItems.some(
              (item) =>
                item.href === "/dashboard/project-management/projects",
            ) && (
              <div className="pb-1 pr-2 pt-2">
                <Button
                  size="sm"
                  className="h-8 w-full gap-1.5 rounded-lg text-[11px] font-bold shadow-sm shadow-primary/20"
                  onClick={() => {
                    closeSheet();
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
    );
  };

  const renderAppLink = (
    href: string,
    label: string,
    Icon: SidebarIcon,
    active: boolean,
    id?: string,
  ) => (
    <SheetClose asChild key={href}>
      <Link scroll={false} id={id} aria-current={href === activeHref ? "page" : undefined} href={href} className={nestedItemClass(active)}>
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </Link>
    </SheetClose>
  );

  return (
    <Sheet open={open} onOpenChange={(next) => {
      if (!next) menu.rememberScroll();
      setOpen(next);
    }}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          className="h-10 w-10 rounded-2xl border border-border/50 bg-card/40 p-0 shadow-sm backdrop-blur-xl hover:bg-muted/80 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="left"
        className="z-[100] h-dvh w-[300px] max-w-[86vw] border-0 bg-transparent p-0 shadow-none outline-none [&>button]:hidden"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>
            {t("nav.dashboard_nav", "Dashboard navigation")}
          </SheetTitle>
        </SheetHeader>

        <div className="m-3 flex h-[calc(100dvh-1.5rem)] min-h-0 flex-col overflow-hidden rounded-[1.25rem] border border-border/50 bg-card/40 p-2 shadow-2xl backdrop-blur-xl glass-panel custom-scrollbar">
          <div id="tour-sidebar-brand" className="mb-2 shrink-0">
            <div className="relative flex items-center justify-between gap-3 px-1 py-1">
              <SheetClose asChild>
                <Link scroll={false}
                  aria-current={activeHref === "/dashboard" ? "page" : undefined} href="/dashboard"
                  aria-label={`${brandSettings?.app_title || "HIVE.OS"} dashboard`}
                  className="group flex min-w-0 flex-1 items-center gap-3"
                >
                  <SecureMobileLogo
                    path={logoPath}
                    fallbackTitle={brandSettings?.app_title}
                  />
                </Link>
              </SheetClose>

              <SheetClose asChild>
                <Button
                  variant="ghost"
                  className="h-9 w-9 shrink-0 rounded-xl p-0 text-muted-foreground hover:bg-foreground/5"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </Button>
              </SheetClose>
            </div>
          </div>

          <SidebarSearchInput
            query={menu.query}
            onChange={menu.search}
            nav={menu.navRef}
            label={t("nav.search_menu_label", "Search menu")}
            placeholder={t("topbar.search_menu", "Search menu...")}
          />

          <nav
            ref={menu.attachNav}
            onScroll={menu.rememberScroll}
            id="tour-sidebar-nav"
            aria-label={t("nav.dashboard_nav", "Dashboard navigation")}
            className="hive-mobile-sidebar-scroll mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto py-1 pr-2"
          >
            {searchQuery ? (
              <SidebarSearchResults
                results={searchResults}
                activeHref={activeHref}
                onSelect={(href) => { menu.selectResult(route, href); setOpen(false); }}
                emptyLabel={t("nav.no_matches", "No matches found")}
              />
            ) : (
              <>
                {standardNavItems.map(renderMainItem)}

                {moduleNavItems.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1">
                    <button
                      type="button"
                      id="tour-nav-modules"
                      onClick={() => menu.setGroup("modules", (value) => !value)}
                      aria-expanded={isModulesOpen}
                      aria-controls="mobile-module-sections"
                      className={dropdownTriggerClass(
                        isModulesOpen,
                        isAnyModuleRouteActive,
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Boxes
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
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
                        id="mobile-module-sections"
                        className="mt-1 flex flex-col gap-1 pl-4 animate-in slide-in-from-top-2 duration-200"
                      >
                        {renderModuleSection({
                          items: inventoryModuleItems,
                          label: t("nav.inventory", "Inventory"),
                          icon: Boxes,
                          openState: isInventoryOpen,
                          onToggle: () => menu.setGroup("inventory", (value) => !value),
                        })}

                        {renderModuleSection({
                          items: hospitalityModuleItems,
                          label: t("nav.hospitality", "Hospitality"),
                          icon: Utensils,
                          openState: isHospitalityOpen,
                          onToggle: () =>
                            menu.setGroup("hospitality", (value) => !value),
                        })}

                        {renderModuleSection({
                          items: warehouseModuleItems,
                          label: t("nav.warehouse", "Warehouse"),
                          icon: Warehouse,
                          openState: isWarehouseOpen,
                          onToggle: () => menu.setGroup("warehouse", (value) => !value),
                        })}

                        {renderModuleSection({
                          items: humanResourcesModuleItems,
                          label: t("nav.human_resources", "Human Resources"),
                          icon: UsersRound,
                          openState: isHumanResourcesOpen,
                          onToggle: () =>
                            menu.setGroup("humanresources", (value) => !value),
                        })}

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
                          onToggle: () => menu.setGroup("attendance", (value) => !value),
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
                          onToggle: () =>
                            menu.setGroup("logistics", (value) => !value),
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
                          onToggle: () =>
                            menu.setGroup("production", (value) => !value),
                        })}

                        {renderProjectManagementSection()}

                        {renderModuleSection({
                          items: workflowModuleItems,
                          label: t("nav.workflow", "Workflow"),
                          icon: CheckCircle,
                          openState: isWorkflowOpen,
                          onToggle: () => menu.setGroup("workflow", (value) => !value),
                        })}

                        {renderModuleSection({
                          items: lmsModuleItems,
                          label: t("nav.lms", "LMS"),
                          icon: GraduationCap,
                          openState: isLmsOpen,
                          onToggle: () => menu.setGroup("lms", (value) => !value),
                        })}

                        {renderModuleSection({
                          items: b2bMarketplaceModuleItems,
                          label: t("nav.b2bMarketplace", "B2B Marketplace"),
                          icon: Boxes,
                          openState: isB2BMarketplaceOpen,
                          onToggle: () =>
                            menu.setGroup("b2b-marketplace", (value) => !value),
                        })}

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

                {isMounted &&
                  (canAccessConverter || canAccessMail || hasChatWorkspace) && (
                    <div className="mt-2 flex flex-col gap-1">
                      <button
                        type="button"
                        id="tour-nav-apps"
                        onClick={() => menu.setGroup("apps", (value) => !value)}
                        aria-expanded={isAppsOpen}
                        aria-controls="mobile-apps-tools-links"
                        className={dropdownTriggerClass(isAppsOpen, isAppActive)}
                      >
                        <div className="flex items-center gap-3">
                          <Layers aria-hidden="true" className="h-4 w-4 shrink-0" />
                          <span className="truncate">
                            {t("nav.apps_tools", "Apps & Tools")}
                          </span>
                        </div>
                        {isAppsOpen ? (
                          <ChevronDown aria-hidden="true" className="h-4 w-4 opacity-50" />
                        ) : (
                          <ChevronRight aria-hidden="true" className="h-4 w-4 opacity-50" />
                        )}
                      </button>

                      {isAppsOpen && (
                        <div
                          id="mobile-apps-tools-links"
                          className="mt-1 flex flex-col gap-1 pl-4 animate-in slide-in-from-top-2 duration-200"
                        >
                          {canAccessConverter &&
                            renderAppLink(
                              "/dashboard/tools/converters",
                              "Converters",
                              RefreshCcw,
                              pathname.startsWith(
                                "/dashboard/tools/converters",
                              ),
                              "tour-nav-converters-hub",
                            )}

                          {canAccessConverter &&
                            renderAppLink(
                              "/dashboard/tools/converter",
                              t("nav.tools_converter", "HTML to PDF"),
                              FileType,
                              pathname === "/dashboard/tools/converter",
                              "tour-nav-converter",
                            )}

                          {canAccessMail &&
                            renderAppLink(
                              "/dashboard/mail",
                              t("nav.mail", "Internal Mail"),
                              Mail,
                              pathname.includes("/dashboard/mail"),
                              "tour-nav-mail",
                            )}

                          {hasChatWorkspace &&
                            renderAppLink(
                              "/dashboard/chat",
                              t("nav.chat", "Real-time Chat"),
                              MessageCircle,
                              pathname.includes("/dashboard/chat"),
                              "tour-nav-chat",
                            )}
                        </div>
                      )}
                    </div>
                  )}

                {isMounted && (
                  <div
                    id="tour-sidebar-secondary"
                    className="mt-3 shrink-0 space-y-2 border-t border-border/40 pt-4"
                  >
                    {filteredSecondary.map((item) => {
                      const Icon = item.icon as SidebarIcon;
                      const active = isActive(item.href);
                      const label = t(item.translationKey, item.fallbackLabel);

                      return (
                        <SheetClose asChild key={item.href}>
                          <Link scroll={false}
                            aria-current={item.href === activeHref ? "page" : undefined} href={item.href}
                            className={mainItemClass(active)}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{label}</span>
                          </Link>
                        </SheetClose>
                      );
                    })}

                    <SheetClose asChild>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-bold text-destructive transition-colors hover:bg-destructive/15"
                      >
                        <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          {t("nav.disconnect", "Disconnect Node")}
                        </span>
                      </button>
                    </SheetClose>

                    <div className="mt-2 flex items-center justify-between rounded-xl border border-border/40 bg-background/50 px-2.5 py-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        {t("nav.theme", "Theme")}
                      </span>
                      <ThemeToggle />
                    </div>
                  </div>
                )}
              </>
            )}
          </nav>
        </div>
      </SheetContent>
    </Sheet>
  );
}
