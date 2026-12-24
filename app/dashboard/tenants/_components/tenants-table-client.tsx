"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import type { Step } from "react-joyride";
import { useTour } from "@/components/providers/tour-provider";
import { HelpCircle, Server, PlusCircle, Pencil, Trash2, Loader2, Calendar, Globe, AlertCircle, Power, UserX, UserPlus, Mail, Eye, UserCheck, Layers, LayoutTemplate, Filter, RotateCcw } from "lucide-react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, type CompanySettingsInfo, type BrandingSettingsInfo } from "@/components/datatable/data-table";
import { useOfflineMutation } from "@/hooks/use-offline-mutation";
import { isOfflineMutationQueuedResult } from "@/lib/offline/mutation-queue";
import { logFrontendAction } from "@/modules/core/api";
import {
    createTenantOfflineMutationDefinition,
    deleteTenantOfflineMutationDefinition,
    toggleTenantAdminOfflineMutationDefinition,
    toggleTenantStatusOfflineMutationDefinition,
    type TenantCreateOfflinePayload,
    type TenantUpdateOfflinePayload,
    updateTenantOfflineMutationDefinition,
} from "@/modules/shared/offline-mutations";
import { fetchSubscriptionCatalog } from "@/modules/subscription/api";
import { ModuleSubscriptionSummary } from "@/modules/subscription/components/module-subscription-summary";
import type { TenantCustomModuleInput, TenantSelectedModule } from "@/modules/subscription/types";
import { type VirtualFile } from "@/components/ui/code-editor";
import { api, fetchTenants } from "@/modules/tenancy/api";
import { TenantDomainManager } from "@/modules/tenancy/components/tenant-domain-manager";
import { TenantPlatformOverview, TenantActivityPanel } from "@/modules/tenancy/components/tenant-activity-dashboard";
import { fetchTenant } from "@/modules/tenancy/api";
import { TenantLandingTemplateEditor } from "@/modules/tenancy/components/tenant-landing-template-editor";
import { TemplatePickerDialog } from "@/modules/landing-templates/components/template-picker-dialog";
import { TemplatePreviewDialog } from "@/modules/landing-templates/components/template-preview-dialog";
import type { TemplateLibraryCard } from "@/modules/landing-templates/lib/api";
import {
    applyLandingTemplateMeta,
    buildTenantLandingPreviewHtml,
    FALLBACK_TENANT_BUSINESS_TYPES,
    FALLBACK_TENANT_LANDING_TEMPLATE,
    formatLandingTemplateJson,
    parseLandingTemplateJson,
    resolveBusinessTypeCatalog,
    resolveLandingTemplate,
    resolveTemplateVariant,
    type TenantLandingPreviewBranding,
    type TenantLandingTemplate,
} from "@/modules/tenancy/landing-template";
import { getErrorMessage } from "@/lib/errors";
import { getBackendApiRoot, getWorkspaceScopeKey } from "@/lib/runtime-context";
import { isReservedTenantId, isValidTenantSlug } from "@/lib/tenant-availability";
import { cn } from "@/lib/utils";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { usePermissions } from "@/hooks/use-permissions";
import { useTranslation } from "@/store/use-translation"; // 🚀 Added Translation Hook

type Props = {
    companySettings?: CompanySettingsInfo | null;
    brandingSettings?: BrandingSettingsInfo | null;
};

type BusinessTypeCatalogEntry = {
    key: string;
    label?: string;
    default_template_key?: string;
    default_template?: unknown;
};

type TenantRecord = {
    id: string;
    name?: string;
    plan?: string;
    domain?: string;
    business_type?: string;
    business_type_meta?: { label?: string };
    subscribed_modules_count?: number;
    subscribed_modules?: TenantSelectedModule[];
    subscription?: {
        status?: string;
        needs_renewal?: boolean;
        expires_at?: string | null;
    };
    is_active?: boolean;
    admin_active?: boolean;
    admin_email?: string;
    admin_name?: string;
    admin_exists?: boolean;
    workspace_available?: boolean;
    provisioning_status?: string;
    created_at?: string;
    landing_page_template?: unknown;
    landing_enabled?: boolean;
    module_subscriptions?: {
        enabled_modules?: string[];
        custom_modules?: TenantCustomModuleInput[];
    };
};

type TableQuery = {
    page?: number;
    pageSize?: number;
    search?: string;
    sortCol?: string | null;
    sortDir?: string | null;
};

const globalActionLock: Record<string, number> = {};
const EMPTY_PLAN_DEFAULTS: Record<string, string[]> = {};
const EMPTY_STRING_LIST: string[] = [];
const DEFAULT_TENANT_ROOT_DOMAIN = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost").trim();
const DEFAULT_TENANT_SERVER_IP = (process.env.NEXT_PUBLIC_SERVER_IP || "").trim();
const LANDING_TEMPLATE_FILE = "landing-template.json";

const createTemplateFiles = (content: string): VirtualFile[] => [
    {
        name: LANDING_TEMPLATE_FILE,
        language: "json",
        content,
    },
];

const sanitizeCustomModules = (modules: TenantCustomModuleInput[]): TenantCustomModuleInput[] =>
    modules
        .map((module) => ({
            slug: module.slug?.trim() || undefined,
            name: module.name.trim(),
            category: module.category?.trim() || "Custom",
            description: module.description?.trim() || "",
        }))
        .filter((module) => module.name.length > 0);

const areStringListsEqual = (left: string[], right: string[]): boolean =>
    left.length === right.length && left.every((value, index) => value === right[index]);

const sortStringList = (values: string[]): string[] =>
    [...values].sort((left, right) => left.localeCompare(right));

const normalizeCustomModulesForCompare = (modules: TenantCustomModuleInput[]) =>
    sanitizeCustomModules(modules)
        .map((module) => ({
            slug: module.slug ?? "",
            name: module.name,
            category: module.category ?? "Custom",
            description: module.description ?? "",
        }))
        .sort((left, right) =>
            `${left.slug}:${left.name}:${left.category}`.localeCompare(`${right.slug}:${right.name}:${right.category}`)
        );

export function TenantsTableClient({ companySettings, brandingSettings }: Props) {
    const queryClient = useQueryClient();
    const { resolvedTheme } = useTheme();
    const { hasAnyPermission } = usePermissions();
    const { t, locale } = useTranslation(); // 🚀 Grab translator AND locale
    const workspaceScope = getWorkspaceScopeKey();

    const canCreate = hasAnyPermission(["manage_tenants", "provision_tenants"]);
    const canEdit = hasAnyPermission(["manage_tenants", "edit_tenants"]);
    const canDelete = hasAnyPermission(["manage_tenants", "delete_tenants"]);
    const canSuspend = hasAnyPermission(["manage_tenants", "suspend_tenants", "toggle_tenant_status"]);
    const canToggleAdmin = hasAnyPermission(["manage_tenants", "suspend_tenants", "toggle_tenant_admin_access"]);
    const canExport = hasAnyPermission(["manage_tenants", "export_tenants"]);

    const [page, setPage] = React.useState(1);
    const [pageSize, setPageSize] = useLocalStorage<number>("tenants_table_page_size", 10);
    const [search, setSearch] = React.useState("");
    const [sortCol, setSortCol] = React.useState<string>("created_at");
    const [sortDir, setSortDir] = React.useState<string>("desc");
    const [filterPlan, setFilterPlan] = React.useState<string>("all");
    const [filterStatus, setFilterStatus] = React.useState<string>("all");
    const [filterBusinessType, setFilterBusinessType] = React.useState<string>("all");
    const [tableKey, setTableKey] = React.useState(0);

    const hasActiveFilters = filterPlan !== "all" || filterStatus !== "all" || filterBusinessType !== "all" || Boolean(search);

    const [dialogOpen, setDialogOpen] = React.useState(false);
    const [editingTenant, setEditingTenant] = React.useState<TenantRecord | null>(null);
    const isEdit = !!editingTenant;
    const [viewDialogOpen, setViewDialogOpen] = React.useState(false);
    const [viewTenant, setViewTenant] = React.useState<TenantRecord | null>(null);
    const [formError, setFormError] = React.useState("");
    const [formErrors, setFormErrors] = React.useState<Record<string, string[]>>({});
    const formErrorRef = React.useRef<HTMLParagraphElement>(null);
    const actionTrigger = React.useRef<HTMLElement | null>(null);
    const overviewHeading = React.useRef<HTMLHeadingElement>(null);

    const restoreActionFocus = (event: Event) => {
        event.preventDefault();
        requestAnimationFrame(() => {
            const previous = actionTrigger.current;
            const label = previous?.getAttribute("aria-label");
            // Table rows can be replaced while a dialog is open after a refetch.
            const target = previous?.isConnected ? previous : Array.from(document.querySelectorAll<HTMLButtonElement>("button[aria-label]"))
                .find(button => button.getAttribute("aria-label") === label);
            target?.focus({ preventScroll: true });
        });
    };

    const reportFormError = (error: unknown) => {
        const message = getErrorMessage(error, "Tenant settings could not be saved.");
        setFormErrors((error as { response?: { data?: { errors?: Record<string, string[]> } } })?.response?.data?.errors ?? {});
        setFormError(message);
        toast.error(message);
        requestAnimationFrame(() => formErrorRef.current?.focus());
    };

    const [formId, setFormId] = React.useState("");
    const [formName, setFormName] = React.useState("");
    const [formPlan, setFormPlan] = React.useState("business");
    const [formDomain, setFormDomain] = React.useState("");
    const [formAdminName, setFormAdminName] = React.useState("");
    const [formAdminEmail, setFormAdminEmail] = React.useState("");
    const [formAdminPassword, setFormAdminPassword] = React.useState("");
    const [formSelectedModules, setFormSelectedModules] = React.useState<string[]>([]);
    const [formCustomModules, setFormCustomModules] = React.useState<TenantCustomModuleInput[]>([]);
    const [formBusinessType, setFormBusinessType] = React.useState("general");
    const [landingTemplateFiles, setLandingTemplateFiles] = React.useState<VirtualFile[]>(
        createTemplateFiles(formatLandingTemplateJson(FALLBACK_TENANT_LANDING_TEMPLATE))
    );
    const [formLandingEnabled, setFormLandingEnabled] = React.useState(false);
    const [landingTemplateRevision, setLandingTemplateRevision] = React.useState(0);
    const [showLandingPreview, setShowLandingPreview] = React.useState(true);
    const [libraryPickerOpen, setLibraryPickerOpen] = React.useState(false);
    const [selectedLibraryTemplate, setSelectedLibraryTemplate] = React.useState<TemplateLibraryCard | null>(null);
    const [previewDialogTarget, setPreviewDialogTarget] = React.useState<TemplateLibraryCard | null>(null);

    const triggerAudit = React.useCallback(async (action: string, description: string) => {
        if (typeof window === "undefined") return;
        const now = Date.now();
        const payloadKey = `${action}_${description}`;
        if (globalActionLock[payloadKey] && now - globalActionLock[payloadKey] < 500) return;
        globalActionLock[payloadKey] = now;
        try { await logFrontendAction({ module: 'Tenant Management', action, description }); } catch (e) { }
    }, []);

    const { data: tenantsData, isLoading, isFetching } = useQuery({
        queryKey: ["tenants", page, pageSize, search, sortCol, sortDir, filterPlan, filterStatus, filterBusinessType],
        queryFn: async () => {
            const res = await fetchTenants({
                page,
                pageSize,
                search: search.trim(),
                sort_by: sortCol,
                sort_direction: sortDir,
                plan: filterPlan !== "all" ? filterPlan : undefined,
                status: filterStatus !== "all" ? filterStatus : undefined,
                business_type: filterBusinessType !== "all" ? filterBusinessType : undefined,
            });
            return { rows: res?.data || [], total: res?.meta?.total || 0 };
        },
        placeholderData: (prev) => prev,
        refetchInterval: (query) => query.state.data?.rows.some((tenant: TenantRecord) => ['queued', 'provisioning'].includes(tenant.provisioning_status ?? '')) ? 5000 : false,
    });

    const { data: subscriptionCatalogData } = useQuery({
        queryKey: ["tenant-subscription-catalog"],
        queryFn: fetchSubscriptionCatalog,
        enabled: canCreate || canEdit,
        staleTime: 300_000,
    });

    // Fetch business types from settings API (custom business types)
    const { data: settingsBusinessTypes } = useQuery({
        queryKey: ["settings", "landing-templates", workspaceScope],
        queryFn: async () => {
            // Use the shared API client so the request carries the auth and
            // tenant headers. A bare fetch() was unauthenticated, always got a
            // 302 to sign-in, and silently fell back — so custom business types
            // configured in settings never reached the create/edit dropdown.
            const res = await api.get("/settings/landing-templates");
            return res?.data?.data?.business_types ?? [];
        },
        enabled: canCreate || canEdit,
        staleTime: 60_000, // 1 minute cache
    });

    // Merge business types: custom from settings take priority, then fallback to subscription catalog
    const businessTypes = React.useMemo(() => {
        const customTypes = settingsBusinessTypes ?? [];
        const catalogTypes = subscriptionCatalogData?.data?.business_types ?? [];
        // Combine, removing duplicates (custom types override catalog ones)
        const combined = [...customTypes];
        catalogTypes.forEach((bt: BusinessTypeCatalogEntry) => {
            if (!combined.find((c: BusinessTypeCatalogEntry) => c.key === bt.key)) {
                combined.push(bt);
            }
        });
        return resolveBusinessTypeCatalog(combined.length > 0 ? combined : FALLBACK_TENANT_BUSINESS_TYPES);
    }, [settingsBusinessTypes, subscriptionCatalogData]);
    const businessTypeMap = React.useMemo(
        () => Object.fromEntries(businessTypes.map((option) => [option.key, option])),
        [businessTypes]
    );
    const activeBusinessTypeDefinition = businessTypeMap[formBusinessType] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];

    // Also keep plan defaults for module defaults
    const subscriptionPlanDefaults = React.useMemo(
        () => subscriptionCatalogData?.data?.plan_defaults ?? EMPTY_PLAN_DEFAULTS,
        [subscriptionCatalogData]
    );
    const planOptions = (subscriptionCatalogData?.data?.plan_pricing ?? { business: { name: "Business" }, enterprise: { name: "Enterprise" } }) as Record<string, { name?: string }>;
    const templateVariants = activeBusinessTypeDefinition.templates ?? [];
    const landingTemplateContent = landingTemplateFiles[0]?.content ?? formatLandingTemplateJson(activeBusinessTypeDefinition.default_template);
    const parsedLandingTemplateState = React.useMemo(() => {
        try {
            return {
                template: parseLandingTemplateJson(landingTemplateContent, activeBusinessTypeDefinition.default_template),
                error: null as string | null,
            };
        } catch (error) {
            return {
                template: resolveLandingTemplate(activeBusinessTypeDefinition.default_template),
                error: error instanceof Error ? error.message : "Invalid JSON",
            };
        }
    }, [activeBusinessTypeDefinition.default_template, landingTemplateContent]);
    const selectedTemplateVariant = React.useMemo(
        () => resolveTemplateVariant(
            activeBusinessTypeDefinition,
            parsedLandingTemplateState.template.meta?.template_key
        ),
        [activeBusinessTypeDefinition, parsedLandingTemplateState.template.meta?.template_key]
    );
    const selectedTemplateKey = parsedLandingTemplateState.template.meta?.template_key
        ?? activeBusinessTypeDefinition.default_template_key
        ?? selectedTemplateVariant.key;
    const isCustomTemplate = React.useMemo(
        () => formatLandingTemplateJson(parsedLandingTemplateState.template) !== formatLandingTemplateJson(selectedTemplateVariant.template),
        [parsedLandingTemplateState.template, selectedTemplateVariant.template]
    );
    const previewColorMode = resolvedTheme === "light" ? "light" : "dark";
    const previewBranding = React.useMemo<TenantLandingPreviewBranding>(() => ({
        app_title: formName || brandingSettings?.app_title || "Tenant Brand",
        footer_text: brandingSettings?.footer_text,
        primary_color: typeof brandingSettings?.primary_color === "string" ? brandingSettings.primary_color : undefined,
        font_family: typeof brandingSettings?.font_family === "string" ? brandingSettings.font_family : undefined,
    }), [brandingSettings, formName]);
    const landingPreviewHtml = React.useMemo(
        () => buildTenantLandingPreviewHtml(
            parsedLandingTemplateState.template,
            previewBranding.app_title || "Tenant Brand",
            activeBusinessTypeDefinition.label,
            {
                colorMode: previewColorMode,
                branding: previewBranding,
            }
        ),
        [activeBusinessTypeDefinition.label, parsedLandingTemplateState.template, previewBranding, previewColorMode]
    );
    const viewLandingTemplate = React.useMemo(() => {
        if (!viewTenant) return null;
        const definition = businessTypeMap[viewTenant.business_type ?? ""] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        return resolveLandingTemplate(viewTenant.landing_page_template, definition.default_template);
    }, [businessTypeMap, businessTypes, viewTenant]);
    const viewLandingPreviewHtml = React.useMemo(() => {
        if (!viewLandingTemplate || !viewTenant) return "";
        const definition = businessTypeMap[viewTenant.business_type ?? ""] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        return buildTenantLandingPreviewHtml(
            viewLandingTemplate,
            viewTenant.name || "Tenant Brand",
            definition.label,
            {
                colorMode: previewColorMode,
                branding: {
                    ...previewBranding,
                    app_title: viewTenant.name || "Tenant Brand",
                },
            }
        );
    }, [businessTypeMap, businessTypes, previewBranding, previewColorMode, viewLandingTemplate, viewTenant]);
    const initialEditSnapshot = React.useMemo(() => {
        if (!editingTenant) {
            return null;
        }

        const originalBusinessType =
            businessTypeMap[editingTenant.business_type ?? ""] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        const originalTemplate = resolveLandingTemplate(
            editingTenant.landing_page_template,
            originalBusinessType.default_template
        );
        const originalVariant = resolveTemplateVariant(
            originalBusinessType,
            originalTemplate.meta?.template_key
        );

        return {
            name: String(editingTenant.name ?? ""),
            plan: String(editingTenant.plan ?? "business"),
            business_type: originalBusinessType.key,
            landing_enabled: Boolean(editingTenant.landing_enabled),
            landing_template: formatLandingTemplateJson(
                applyLandingTemplateMeta(originalTemplate, {
                    business_type: originalBusinessType.key,
                    business_label: originalBusinessType.label,
                    template_key: originalTemplate.meta?.template_key ?? originalVariant.key,
                    template_label: originalTemplate.meta?.template_label ?? originalVariant.label,
                    template_description: originalTemplate.meta?.template_description ?? originalVariant.description,
                    is_custom: originalTemplate.meta?.is_custom
                        ?? (formatLandingTemplateJson(originalTemplate) !== formatLandingTemplateJson(originalVariant.template)),
                })
            ),
            admin_name: String(editingTenant.admin_name ?? ""),
            admin_email: String(editingTenant.admin_email ?? ""),
            admin_password: "",
            enabled_modules: sortStringList(editingTenant.module_subscriptions?.enabled_modules || []),
            custom_modules: normalizeCustomModulesForCompare(editingTenant.module_subscriptions?.custom_modules || []),
        };
    }, [businessTypeMap, businessTypes, editingTenant]);
    const currentEditSnapshot = React.useMemo(() => {
        if (!editingTenant) {
            return null;
        }

        return {
            name: formName,
            plan: formPlan,
            business_type: formBusinessType,
            landing_enabled: formLandingEnabled,
            landing_template: formatLandingTemplateJson(parsedLandingTemplateState.template),
            admin_name: formAdminName,
            admin_email: formAdminEmail,
            admin_password: formAdminPassword,
            enabled_modules: sortStringList(formSelectedModules),
            custom_modules: normalizeCustomModulesForCompare(formCustomModules),
        };
    }, [
        editingTenant,
        formAdminEmail,
        formAdminName,
        formAdminPassword,
        formBusinessType,
        formCustomModules,
        formLandingEnabled,
        formName,
        formPlan,
        formSelectedModules,
        parsedLandingTemplateState.template,
    ]);
    const isEditDirty = React.useMemo(() => {
        if (!isEdit || !initialEditSnapshot || !currentEditSnapshot) {
            return false;
        }

        return JSON.stringify(initialEditSnapshot) !== JSON.stringify(currentEditSnapshot);
    }, [currentEditSnapshot, initialEditSnapshot, isEdit]);

    const buildPresetTemplate = React.useCallback((definition: typeof activeBusinessTypeDefinition, templateKey?: string | null) => {
        const variant = resolveTemplateVariant(definition, templateKey);

        return applyLandingTemplateMeta(variant.template, {
            business_type: definition.key,
            business_label: definition.label,
            template_key: variant.key,
            template_label: variant.label,
            template_description: variant.description,
            is_custom: false,
        });
    }, []);

    const writeLandingTemplate = React.useCallback((template: unknown, fallback?: typeof FALLBACK_TENANT_LANDING_TEMPLATE) => {
        setLandingTemplateFiles(
            createTemplateFiles(
                formatLandingTemplateJson(resolveLandingTemplate(template, fallback ?? FALLBACK_TENANT_LANDING_TEMPLATE))
            )
        );
        setLandingTemplateRevision((revision) => revision + 1);
    }, []);

    const handlePlanChange = React.useCallback((nextPlan: string) => {
        setFormPlan(nextPlan);

        if (isEdit) {
            return;
        }

        const nextDefaults = subscriptionPlanDefaults[nextPlan] ?? EMPTY_STRING_LIST;
        setFormSelectedModules((previous) =>
            areStringListsEqual(previous, nextDefaults) ? previous : [...nextDefaults]
        );
        setFormCustomModules([]);
    }, [isEdit, subscriptionPlanDefaults]);

    const handleBusinessTypeChange = React.useCallback((nextType: string) => {
        const definition = businessTypeMap[nextType] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        setSelectedLibraryTemplate(null);
        setFormBusinessType(definition.key);
        writeLandingTemplate(
            buildPresetTemplate(definition, definition.default_template_key),
            definition.default_template
        );
    }, [buildPresetTemplate, businessTypeMap, businessTypes, writeLandingTemplate]);

    const handleTemplateVariantChange = React.useCallback((nextTemplateKey: string) => {
        const definition = businessTypeMap[formBusinessType] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        setSelectedLibraryTemplate(null);
        writeLandingTemplate(buildPresetTemplate(definition, nextTemplateKey), definition.default_template);
    }, [buildPresetTemplate, businessTypeMap, businessTypes, formBusinessType, writeLandingTemplate]);

    const handleSelectLibraryTemplate = React.useCallback((tpl: TemplateLibraryCard) => {
        setSelectedLibraryTemplate(tpl);
        const matchingBusinessType = businessTypes.find((bt: BusinessTypeCatalogEntry) => tpl.business_types?.includes(bt.key)) ?? activeBusinessTypeDefinition;
        if (matchingBusinessType.key !== formBusinessType) {
            setFormBusinessType(matchingBusinessType.key);
            setFormLandingEnabled(true);
        }
        const rawTemplate = (tpl.preview ?? matchingBusinessType.default_template) as TenantLandingTemplate;
        const hydrated = applyLandingTemplateMeta(rawTemplate, {
            business_type: matchingBusinessType.key,
            business_label: matchingBusinessType.label,
            template_key: tpl.slug,
            template_label: tpl.name,
            template_description: tpl.description || matchingBusinessType.description,
            is_custom: false,
        });
        writeLandingTemplate(hydrated, matchingBusinessType.default_template);
        setShowLandingPreview(true);
        toast.success(t('tenants.template_selected', `Applied template: ${tpl.name}`, { name: tpl.name }));
    }, [activeBusinessTypeDefinition, businessTypes, formBusinessType, t, writeLandingTemplate]);

    const handleResetTemplate = React.useCallback(() => {
        setSelectedLibraryTemplate(null);
        writeLandingTemplate(
            buildPresetTemplate(activeBusinessTypeDefinition, selectedTemplateVariant.key),
            activeBusinessTypeDefinition.default_template
        );
    }, [activeBusinessTypeDefinition, buildPresetTemplate, selectedTemplateVariant.key, writeLandingTemplate]);

    React.useEffect(() => {
        if (!businessTypeMap[formBusinessType]) {
            const definition = businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
            setFormBusinessType(definition.key);
            writeLandingTemplate(
                buildPresetTemplate(definition, definition.default_template_key),
                definition.default_template
            );
        }
    }, [buildPresetTemplate, businessTypeMap, businessTypes, formBusinessType, writeLandingTemplate]);

    const createTenantMut = useOfflineMutation<unknown, Error, TenantCreateOfflinePayload>({
        definition: createTenantOfflineMutationDefinition,
        queueWhenOffline: false,
        onSuccess: (result, variables) => {
            queryClient.invalidateQueries({ queryKey: ["tenants"] });
            toast.success((result as { message?: string })?.message ?? "Provisioning started. The tenant list will update when the workspace is ready.");
            triggerAudit('created', `Operator initialized new infrastructure provisioning sequence for Node ID: ${variables.id}`);
            setDialogOpen(false);
        },
        onQueued: (variables) => {
            toast.info(`Offline: node ${variables.id} has been queued and will provision automatically once you're back online.`);
            setDialogOpen(false);
        },
        onError: reportFormError,
    });

    const updateTenantMut = useOfflineMutation<unknown, Error, TenantUpdateOfflinePayload>({
        definition: updateTenantOfflineMutationDefinition,
        queueWhenOffline: false,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["tenants"] });
            toast.success(t('tenants.updated', "Node updated."));
            if (editingTenant?.id) {
                triggerAudit('updated', `Operator submitted reconfiguration parameters for Node ID: ${editingTenant.id}`);
            }
            setDialogOpen(false);
        },
        onQueued: () => {
            if (editingTenant?.id) {
                toast.info(`Offline: changes for node ${editingTenant.id} were queued and will sync automatically when the connection returns.`);
            } else {
                toast.info("Offline: tenant changes were queued and will sync automatically when the connection returns.");
            }
            setDialogOpen(false);
        },
        onError: reportFormError,
    });

    const deleteMut = useOfflineMutation<unknown, Error, string>({
        definition: deleteTenantOfflineMutationDefinition,
        queueWhenOffline: false,
        onSuccess: (_, id) => {
            queryClient.invalidateQueries({ queryKey: ["tenants"] });
            triggerAudit('deleted', `Operator executed fatal purge command on Node ID: ${id}`);
        },
        onError: (err: unknown) => toast.error(getErrorMessage(err, t('global.operation_failed', "Operation failed."))),
    });

    const toggleStatusMut = useOfflineMutation<unknown, Error, string>({
        definition: toggleTenantStatusOfflineMutationDefinition,
        queueWhenOffline: false,
        onSuccess: (data: unknown, id) => {
            queryClient.invalidateQueries({ queryKey: ["tenants"] });
            const message = (data as { message?: string })?.message;
            toast.success(message ?? t('global.operation_success', "Operation completed."));
            triggerAudit('updated', `Operator toggled network status lock for Node ID: ${id}`);
        },
        onQueued: (id) => {
            toast.info(`Offline: node ${id} status change has been queued for sync.`);
        },
        onError: (err: unknown) => toast.error(getErrorMessage(err, t('global.operation_failed', "Operation failed."))),
    });

    const toggleAdminMut = useOfflineMutation<unknown, Error, string>({
        definition: toggleTenantAdminOfflineMutationDefinition,
        queueWhenOffline: false,
        onSuccess: (data: unknown, id) => {
            queryClient.invalidateQueries({ queryKey: ["tenants"] });
            const message = (data as { message?: string })?.message;
            toast.success(message ?? t('global.operation_success', "Operation completed."));
            triggerAudit('updated', `Operator modified Super Admin clearance state for Node ID: ${id}`);
        },
        onQueued: (id) => {
            toast.info(`Offline: Super Admin clearance changes for node ${id} were queued for sync.`);
        },
        onError: (err: unknown) => toast.error(getErrorMessage(err, t('global.operation_failed', "Operation failed."))),
    });

    const isSaving = createTenantMut.isPending || updateTenantMut.isPending;

    const handleQueryChange = React.useCallback((q: TableQuery) => {
        if (q.page !== undefined) setPage(q.page);
        if (q.pageSize !== undefined) setPageSize(q.pageSize);
        if (q.search !== undefined) {
            setSearch(prev => {
                const nextSearch = q.search ?? "";
                if (prev !== nextSearch) {
                    setPage(1);
                    if (nextSearch.length > 2) triggerAudit('filtered', `Executed matrix text search for parameter: "${nextSearch}"`);
                }
                return nextSearch;
            });
        }
        if (q.sortCol) setSortCol(q.sortCol);
        if (q.sortDir) setSortDir(q.sortDir);
    }, [setPageSize, triggerAudit]);

    const handleRefresh = React.useCallback(() => {
        triggerAudit('viewed', 'Operator manually refreshed Node Matrix datatable');
        queryClient.invalidateQueries({ queryKey: ["tenants"] });
    }, [queryClient, triggerAudit]);

    const handleFilterPlanChange = (val: string) => {
        setFilterPlan(val);
        setPage(1);
        triggerAudit('filtered', `Filtered tenants by capacity plan: ${val}`);
    };

    const handleFilterStatusChange = (val: string) => {
        setFilterStatus(val);
        setPage(1);
        triggerAudit('filtered', `Filtered tenants by network status: ${val}`);
    };

    const handleFilterBusinessTypeChange = (val: string) => {
        setFilterBusinessType(val);
        setPage(1);
        triggerAudit('filtered', `Filtered tenants by business type: ${val}`);
    };

    const resetFilters = React.useCallback(() => {
        setSearch("");
        setSortCol("created_at");
        setSortDir("desc");
        setPage(1);
        setFilterPlan("all");
        setFilterStatus("all");
        setFilterBusinessType("all");
        setTableKey(prev => prev + 1);
        triggerAudit('filtered', 'Operator reset all Node Matrix active filters');
    }, [triggerAudit]);

    const handleDeleteRows = React.useCallback(async (rows: TenantRecord[]) => {
        try {
            const results = await Promise.all(rows.map((r) => deleteMut.mutateAsync(r.id)));
            const queuedCount = results.filter(isOfflineMutationQueuedResult).length;
            if (queuedCount === rows.length) {
                toast.info(`${rows.length} node deletion${rows.length === 1 ? "" : "s"} queued for sync.`);
            } else if (queuedCount === 0) {
                toast.success(`${rows.length} ${t('tenants.nodes_purged', 'nodes purged.')}`);
            } else {
                toast.info(`${queuedCount} node deletion${queuedCount === 1 ? "" : "s"} queued. The rest were processed immediately.`);
            }
            triggerAudit('deleted', `Operator executed destructive bulk purge sequence on ${rows.length} nodes`);
        } catch {
            // deleteMut.onError already surfaces a toast for non-offline failures.
        }
    }, [deleteMut, triggerAudit, t]);

    const openView = (tenant: TenantRecord, trigger?: HTMLElement) => {
        actionTrigger.current = trigger ?? document.activeElement as HTMLElement;
        setViewTenant(tenant); setViewDialogOpen(true);
        triggerAudit('viewed', `Operator performed deep metric inspection on Node ID: ${tenant.id}`);
    };

    const openCreate = (trigger?: HTMLElement) => {
        actionTrigger.current = trigger ?? document.activeElement as HTMLElement;
        setFormError("");
        setFormErrors({});
        setSelectedLibraryTemplate(null);
        setShowLandingPreview(true);
        const defaultBusinessType = businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        setEditingTenant(null); setFormId(""); setFormName(""); setFormPlan("business"); setFormDomain("");
        setFormBusinessType(defaultBusinessType.key);
        setFormLandingEnabled(false);
        writeLandingTemplate(
            buildPresetTemplate(defaultBusinessType, defaultBusinessType.default_template_key),
            defaultBusinessType.default_template
        );
        setFormAdminName(""); setFormAdminEmail(""); setFormAdminPassword("");
        setFormSelectedModules([...(subscriptionPlanDefaults.business ?? EMPTY_STRING_LIST)]);
        setFormCustomModules([]);
        setDialogOpen(true);
        triggerAudit('viewed', 'Operator accessed the Provisioning UI panel');
    };

    const openEdit = (tenant: TenantRecord, trigger?: HTMLElement) => {
        actionTrigger.current = trigger ?? actionTrigger.current ?? document.activeElement as HTMLElement;
        setFormError("");
        setFormErrors({});
        const selectedBusinessType = businessTypeMap[tenant.business_type ?? ""] ?? businessTypes[0] ?? FALLBACK_TENANT_BUSINESS_TYPES[0];
        const existingTemplate = resolveLandingTemplate(
            tenant.landing_page_template,
            selectedBusinessType.default_template
        );
        const sourceVariant = resolveTemplateVariant(
            selectedBusinessType,
            existingTemplate.meta?.template_key
        );
        const hydratedTemplate = applyLandingTemplateMeta(existingTemplate, {
            business_type: selectedBusinessType.key,
            business_label: selectedBusinessType.label,
            template_key: existingTemplate.meta?.template_key ?? sourceVariant.key,
            template_label: existingTemplate.meta?.template_label ?? sourceVariant.label,
            template_description: existingTemplate.meta?.template_description ?? sourceVariant.description,
            is_custom: existingTemplate.meta?.is_custom
                ?? (formatLandingTemplateJson(existingTemplate) !== formatLandingTemplateJson(sourceVariant.template)),
        });
        setSelectedLibraryTemplate(null);
        setShowLandingPreview(true);
        setEditingTenant(tenant); setFormId(tenant.id); setFormName(tenant.name ?? ""); setFormPlan(tenant.plan ?? "business"); setFormDomain(tenant.domain ?? "");
        setFormBusinessType(selectedBusinessType.key);
        setFormLandingEnabled(Boolean(tenant.landing_enabled));
        writeLandingTemplate(hydratedTemplate, selectedBusinessType.default_template);
        setFormAdminEmail(tenant.admin_email || ""); setFormAdminName(tenant.admin_name || ""); setFormAdminPassword("");
        setFormSelectedModules(tenant.module_subscriptions?.enabled_modules || []);
        setFormCustomModules(tenant.module_subscriptions?.custom_modules || []);
        setDialogOpen(true);
        triggerAudit('viewed', `Operator accessed Reconfiguration UI panel for Node ID: ${tenant.id}`);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving) return;
        setFormError("");
        setFormErrors({});
        if (parsedLandingTemplateState.error) {
            toast.error("Fix the landing template JSON before saving.");
            return;
        }

        if (isEdit && editingTenant) {
            if (!isEditDirty) {
                toast.info("No changes to update yet.");
                return;
            }

            const payload: TenantUpdateOfflinePayload = {
                id: editingTenant.id,
                data: {
                    name: formName,
                    plan: formPlan,
                    business_type: formBusinessType,
                    landing_page_template: parsedLandingTemplateState.template,
                    // Only a change is a decision; saving another field must not settle it.
                    ...(formLandingEnabled !== Boolean(editingTenant.landing_enabled) ? { landing_enabled: formLandingEnabled } : {}),
                    admin_name: formAdminName,
                    admin_email: formAdminEmail,
                    admin_password: formAdminPassword,
                    module_subscriptions: {
                        enabled_modules: formSelectedModules,
                        custom_modules: sanitizeCustomModules(formCustomModules),
                    },
                },
            };
            updateTenantMut.mutate(payload);
            return;
        }

        const normalizedId = formId.trim().toLowerCase();
        if (!isValidTenantSlug(normalizedId)) {
            const msg = "The workspace ID must be 3 to 20 lowercase letters or numbers, with single hyphens only between characters.";
            setFormError(msg);
            setFormErrors({ id: [msg] });
            requestAnimationFrame(() => formErrorRef.current?.focus());
            return;
        }
        if (isReservedTenantId(normalizedId)) {
            const msg = "This workspace ID is reserved for platform use.";
            setFormError(msg);
            setFormErrors({ id: [msg] });
            requestAnimationFrame(() => formErrorRef.current?.focus());
            return;
        }

        const payload: TenantCreateOfflinePayload = {
            id: normalizedId,
            name: formName,
            plan: formPlan,
            business_type: formBusinessType,
            landing_page_template: parsedLandingTemplateState.template,
            landing_enabled: formLandingEnabled,
            domain: formDomain,
            admin_name: formAdminName,
            admin_email: formAdminEmail,
            admin_password: formAdminPassword,
            module_subscriptions: {
                enabled_modules: formSelectedModules,
                custom_modules: sanitizeCustomModules(formCustomModules),
            },
        };
        createTenantMut.mutate(payload);
    };

    const handleIdChange = (val: string) => {
        const sanitized = val.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 20);
        setFormId(sanitized);
        const cleanDomainSlug = sanitized.replace(/^-+|-+$/g, '');
        if (!isEdit) setFormDomain(cleanDomainSlug ? `${cleanDomainSlug}.${DEFAULT_TENANT_ROOT_DOMAIN}` : "");
    };

    const getPlanBadge = (plan?: string) => {
        const displayPlan = plan || "business";
        const p = displayPlan.toLowerCase();
        const colorClass = p === 'startup' ? "text-primary border-emerald-200" : p === 'business' ? "text-primary border-blue-200" : "text-primary border-indigo-200";
        return <Badge variant="outline" className={cn("uppercase text-[11px]", colorClass)}>{displayPlan}</Badge>;
    };

    const columns = React.useMemo<ColumnDef<TenantRecord>[]>(() => [
        {
            id: "id", accessorKey: "id", header: t('tenants.col_id', "Node ID"),
            cell: ({ row }) => <div className="flex items-center gap-2 font-mono text-sm font-bold text-foreground"><Server className="h-4 w-4 text-primary" />{row.original.id}</div>,
        },
        {
            id: "name", accessorFn: (row) => row.name || row.id, header: t('tenants.col_org', "Organization Name"),
            cell: ({ row }) => <span className="font-semibold">{row.original.name || row.original.id}</span>
        },
        {
            id: "plan", accessorFn: (row) => row.plan, header: t('tenants.col_plan', "Capacity Plan"),
            cell: ({ row }) => getPlanBadge(row.original.plan)
        },
        {
            id: "business_type",
            accessorFn: (row) => row.business_type_meta?.label || row.business_type || "General Business",
            header: t('tenants.business_type', "Business Type"),
            cell: ({ row }) => (
                <Badge variant="outline" className="border-primary/20 bg-primary/5 text-[11px] uppercase tracking-wider text-primary">
                    {row.original.business_type_meta?.label || row.original.business_type || "General Business"}
                </Badge>
            ),
        },
        {
            id: "modules",
            enableSorting: false,
            accessorFn: (row) => row.subscribed_modules_count,
            header: t('nav.subscriptions', "Module Subscriptions"),
            cell: ({ row }) => (
                <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Layers className="h-3.5 w-3.5 text-primary" />
                        {row.original.subscribed_modules_count || 0} active
                    </div>
                    <ModuleSubscriptionSummary
                        modules={row.original.subscribed_modules}
                        maxVisible={2}
                        emptyLabel="No modules"
                    />
                </div>
            ),
        },
        {
            id: "domain", accessorFn: (row) => row.domain, header: t('tenants.col_domain', "Routing Address"),
            cell: ({ row }) => <div className="flex items-center gap-1.5 text-muted-foreground font-mono text-xs"><Globe className="h-3.5 w-3.5" />{row.original.domain}</div>,
        },
        {
            id: "is_active",
            // 🚀 THE FIX: Translate the accessor string for frontend Copy/Print
            accessorFn: (row) => ['queued', 'provisioning'].includes(row.provisioning_status ?? '') ? "Preparing workspace" : row.provisioning_status === 'failed' ? "Setup failed" : row.is_active ? t('global.online', "Online") : t('global.suspended', "Suspended"),
            header: t('tenants.col_status', "Node Status"),
            cell: ({ row }) => <Badge variant="outline" className={cn("uppercase text-[11px]", row.original.is_active ? "text-primary border-emerald-200 bg-primary/10" : "text-destructive border-destructive/30 bg-destructive/10")}>{['queued', 'provisioning'].includes(row.original.provisioning_status ?? '') ? "Preparing workspace" : row.original.provisioning_status === 'failed' ? "Setup failed" : row.original.is_active ? t('global.online', "Online") : t('global.suspended', "Suspended")}</Badge>
        },
        {
            id: "created_at", accessorKey: "created_at", header: t('tenants.col_provisioned', "Provisioned"),
            cell: ({ row }) => <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-mono"><Calendar className="h-3.5 w-3.5" />{row.original.created_at ? new Date(row.original.created_at).toLocaleDateString() : "N/A"}</div>,
        },
        {
            id: "actions", header: t('tenants.col_actions', "Actions"), enableSorting: false, size: 180,
            cell: ({ row }) => {
                const tr = row.original;
                const preparing = ['queued', 'provisioning'].includes(tr.provisioning_status ?? '');
                return (
                    <div className="flex items-center justify-end gap-1">
                        <Button id={row.index === 0 ? "tour-action-view" : undefined} variant="outline" size="sm" className="min-h-11" onClick={event => openView(tr, event.currentTarget)} aria-label={`Activity and details: ${tr.name}`} title="Activity and details">
                            <Eye className="h-4 w-4" />
                            Activity
                        </Button>
                        <div className="w-px h-4 bg-border mx-1" />
                        {canSuspend && (
                            <>
                                <Button id={row.index === 0 ? "tour-action-status" : undefined} variant="ghost" size="icon" disabled={toggleStatusMut.isPending || preparing} className="size-11" aria-label={`${tr.is_active ? t('tenants.suspend_node', 'Suspend node') : t('tenants.activate_node', 'Activate node')}: ${tr.name}`} onClick={() => toggleStatusMut.mutate(tr.id)}>
                                    <Power className={cn("h-4 w-4", tr.is_active ? "text-primary" : "text-destructive")} />
                                </Button>
                            </>
                        )}
                        {canToggleAdmin && (
                            <>
                                <Button id={row.index === 0 ? "tour-action-admin" : undefined} variant="ghost" size="icon" disabled={toggleAdminMut.isPending || tr.admin_exists === false} className="size-11" title={tr.admin_exists === false ? "Set administrator credentials in Edit tenant first" : undefined} aria-label={`${tr.admin_active === false ? t('tenants.enable_admin', 'Enable admin access') : t('tenants.disable_admin', 'Disable admin access')}: ${tr.name}`} onClick={() => toggleAdminMut.mutate(tr.id)}>
                                    {tr.admin_active === false ? <UserX className="h-4 w-4 text-destructive" /> : <UserCheck className="h-4 w-4 text-primary" />}
                                </Button>
                            </>
                        )}
                        <div className="w-px h-4 bg-border mx-1" />
                        {canEdit && (
                            <Button id={row.index === 0 ? "tour-action-edit" : undefined} variant="ghost" size="icon" disabled={preparing} className="size-11 text-muted-foreground hover:text-primary" aria-label={`${t('tenants.edit_node', 'Edit node')}: ${tr.name}`} onClick={event => openEdit(tr, event.currentTarget)}>
                                <Pencil className="h-4 w-4" />
                            </Button>
                        )}
                        {canDelete && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button id={row.index === 0 ? "tour-action-purge" : undefined} variant="ghost" size="icon" disabled={preparing} className="size-11 text-muted-foreground hover:text-destructive" aria-label={`${t('tenants.purge_node', 'Purge node')}: ${tr.name}`}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-[2rem] bg-background/95 backdrop-blur-xl">
                                    <AlertDialogHeader><AlertDialogTitle className="text-destructive flex items-center gap-2"><AlertCircle className="h-5 w-5" /> {t('tenants.purge_title', "Purge Node?")}</AlertDialogTitle><AlertDialogDescription>{t('tenants.purge_desc', "This will permanently delete")} <strong>{tr.name}</strong> {t('tenants.purge_desc2', "and all data.")}</AlertDialogDescription></AlertDialogHeader>
                                    <AlertDialogFooter><AlertDialogCancel className="rounded-xl">{t('global.cancel', "Cancel")}</AlertDialogCancel><AlertDialogAction className="rounded-xl bg-destructive" onClick={() => { void deleteMut.mutateAsync(tr.id).then((result) => { if (isOfflineMutationQueuedResult(result)) { toast.info(`Offline: node ${tr.id} deletion has been queued for sync.`); return; } toast.success(t('tenants.node_purged', "Node purged.")); }).catch(() => { }); }}>{t('tenants.purge_confirm', "Confirm Purge")}</AlertDialogAction></AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                    </div>
                );
            }
        }
    ], [canEdit, canDelete, canSuspend, canToggleAdmin, toggleStatusMut.isPending, toggleAdminMut.isPending, openView, openEdit, t]);

    const { startTour } = useTour();

    const handleStartTour = React.useCallback(() => {
        const steps: Step[] = [
            {
                target: '#tour-tenant-provision',
                title: t('tenants.provision_title', 'Provision Tenant Account'),
                content: t('tenants.provision_tour_desc', 'Launch a new isolated tenant database node, configure its domain, administrator, and capacity plan.'),
                placement: 'bottom',
                skipBeacon: true,
            },
            {
                target: '#tour-tenant-table',
                title: t('tenants.table_title', 'Tenant Registry'),
                content: t('tenants.table_tour_desc', 'Monitor active workspaces, domain mappings, subscription tiers, and health status.'),
                placement: 'top',
                skipBeacon: true,
            },
            {
                target: '#tour-datatable-search',
                title: t('tour.search_title', 'Matrix Search'),
                content: t('tenants.search_tour_desc', 'Search across tenant identifiers, organization names, or primary domains.'),
                placement: 'bottom',
                skipBeacon: true,
            },
            {
                target: '#tour-datatable-export',
                title: t('tour.export_title', 'Export Ledger'),
                content: t('tenants.export_tour_desc', 'Export the full tenant accounts registry to Excel, CSV, or PDF format.'),
                placement: 'bottom',
                skipBeacon: true,
            },
            {
                target: '#tour-action-view',
                title: t('tenants.view_title', 'Inspect Node Telemetry'),
                content: t('tenants.view_tour_desc', 'View connection credentials, domain bindings, and real-time database health.'),
                placement: 'top',
                skipBeacon: true,
            },
            {
                target: '#tour-action-status',
                title: t('tenants.status_title', 'Suspend / Resume Node'),
                content: t('tenants.status_tour_desc', 'Immediately activate or suspend tenant workspace access with full isolation.'),
                placement: 'top',
                skipBeacon: true,
            },
            {
                target: '#tour-action-admin',
                title: t('tenants.admin_access_title', 'Admin Credentials Access'),
                content: t('tenants.admin_access_tour_desc', 'Enable or disable Super Admin access to the tenant portal.'),
                placement: 'top',
                skipBeacon: true,
            },
            {
                target: '#tour-action-edit',
                title: t('tenants.edit_title', 'Reconfigure Node'),
                content: t('tenants.edit_tour_desc', 'Update capacity plans, custom domains, and organizational details.'),
                placement: 'top',
                skipBeacon: true,
            },
            {
                target: '#tour-action-purge',
                title: t('tenants.purge_title', 'Purge Database'),
                content: t('tenants.purge_tour_desc', 'Permanently drop the isolated database and purge all node assets from the cluster.'),
                placement: 'top-end',
                skipBeacon: true,
            }
        ];

        startTour(steps);
    }, [startTour, t]);

    const exportUrl = `${getBackendApiRoot()}/tenants/export?search=${encodeURIComponent(search || "")}&sortCol=${sortCol}&sortDir=${sortDir}&locale=${locale}${filterPlan !== 'all' ? `&plan=${encodeURIComponent(filterPlan)}` : ''}${filterStatus !== 'all' ? `&status=${encodeURIComponent(filterStatus)}` : ''}${filterBusinessType !== 'all' ? `&business_type=${encodeURIComponent(filterBusinessType)}` : ''}`;

    return (
        <div className="tenant-operations flex flex-col gap-6">
            <TenantPlatformOverview onTenant={(id, trigger) => {
                void fetchTenant(id).then(result => openView(result.data, trigger)).catch(error => toast.error(getErrorMessage(error, "Could not load tenant.")));
            }} />
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-card/40 p-6 rounded-[2rem] border border-border/50 backdrop-blur-md shadow-sm gap-4 mt-2">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                        <Server className="h-5 w-5" />
                    </div>
                    <div>
                        <h2 className="text-xl font-space font-black tracking-tight">Tenant directory</h2>
                        <p className="text-xs text-muted-foreground">Manage access, inspect activity, and configure each workspace.</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {canCreate && (
                        <div id="tour-tenant-provision">
                            <Button onClick={event => openCreate(event.currentTarget)} className="rounded-xl shadow-lg shadow-primary/20 h-10 px-6 font-bold tracking-wide"><PlusCircle className="mr-2 h-4 w-4" /> {t('tenants.provision_btn', 'Create Tenant Account')}</Button>
                        </div>
                    )}
                </div>
            </div>

            {/* FILTER TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-card/40 p-4 rounded-2xl border border-border/50 backdrop-blur-md shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        <Filter className="h-3.5 w-3.5 text-primary" />
                        <span>Filter:</span>
                    </div>

                    {/* Capacity Plan Filter */}
                    <div className="w-44">
                        <Select value={filterPlan} onValueChange={handleFilterPlanChange}>
                            <SelectTrigger aria-label="Filter by Capacity Plan" className="h-9 text-xs rounded-xl bg-background/60">
                                <SelectValue placeholder="All Plans" />
                            </SelectTrigger>
                            <SelectContent className="tenant-operations rounded-xl">
                                <SelectItem value="all">All Plans</SelectItem>
                                {Object.entries(planOptions).map(([key, plan]) => (
                                    <SelectItem key={key} value={key}>{plan.name || key}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Node Status Filter */}
                    <div className="w-40">
                        <Select value={filterStatus} onValueChange={handleFilterStatusChange}>
                            <SelectTrigger aria-label="Filter by Node Status" className="h-9 text-xs rounded-xl bg-background/60">
                                <SelectValue placeholder="All Statuses" />
                            </SelectTrigger>
                            <SelectContent className="tenant-operations rounded-xl">
                                <SelectItem value="all">All Statuses</SelectItem>
                                <SelectItem value="active">Online</SelectItem>
                                <SelectItem value="suspended">Suspended</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Business Type Filter */}
                    <div className="w-52">
                        <Select value={filterBusinessType} onValueChange={handleFilterBusinessTypeChange}>
                            <SelectTrigger aria-label="Filter by Business Type" className="h-9 text-xs rounded-xl bg-background/60">
                                <SelectValue placeholder="All Business Types" />
                            </SelectTrigger>
                            <SelectContent className="tenant-operations rounded-xl">
                                <SelectItem value="all">All Business Types</SelectItem>
                                {businessTypes.map((bt) => (
                                    <SelectItem key={bt.key} value={bt.key}>{bt.label || bt.key}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {hasActiveFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={resetFilters}
                        className="h-9 text-xs text-muted-foreground hover:text-foreground rounded-xl gap-1.5"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Filters
                    </Button>
                )}
            </div>

            <div id="tour-tenant-table">
                <DataTable
                    key={tableKey} columns={columns} data={tenantsData?.rows || []} totalEntries={tenantsData?.total || 0}
                    loading={isLoading || isFetching} exportEndpoint={canExport ? exportUrl : undefined} canExport={canExport} resourceName="tenants" enableRowSelection={true}
                    pageIndex={page} pageSize={pageSize} onQueryChange={handleQueryChange} onRefresh={handleRefresh}
                    onResetFilters={resetFilters} onDeleteRows={canDelete ? handleDeleteRows : undefined}
                    searchPlaceholder={t('tenants.search_placeholder', "Filter nodes by ID or name...")} syncWithUrl={true}

                    onCopy={() => triggerAudit('copied', 'Copied Node Matrix view to clipboard')}
                    onPrint={() => triggerAudit('printed', 'Sent current Node Matrix view to PDF/Print processor')}
                    onExport={(format) => triggerAudit('exported', `Triggered automated Node list export in ${format} format`)}

                    companySettings={companySettings ?? undefined} brandingSettings={brandingSettings ?? undefined}
                />
            </div>

            {/* CREATE / EDIT DIALOG */}
            <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) triggerAudit('viewed', 'Closed Provisioning/Reconfiguration Matrix'); }}>
                <DialogContent onCloseAutoFocus={restoreActionFocus} onPointerDownOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()} className="tenant-operations sm:max-w-[1180px] p-0 overflow-hidden rounded-[2rem] border-border/60 bg-background/95 backdrop-blur-xl max-h-[92vh] flex flex-col">
                    <div className="px-6 py-5 border-b border-border/40 bg-muted/20 shrink-0"><DialogHeader><DialogTitle className="text-xl font-space font-black">{isEdit ? t('tenants.reconfigure', "Reconfigure Node") : t('tenants.provision_new', "Provision New Node")}</DialogTitle></DialogHeader></div>
                    <DialogDescription className="sr-only">Configure this tenant workspace and its primary administrator. Leave the password blank to keep the existing password.</DialogDescription>
                    <div className="overflow-y-auto p-6 scrollbar-thin">
                        {formError && <p ref={formErrorRef} tabIndex={-1} id="tenant-form-error" className="mb-4 rounded-xl border border-destructive p-3 text-sm text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring">{formError}</p>}
                        <form id="tenant-form" onSubmit={handleSubmit} className="space-y-6">
                            <div className="grid grid-cols-2 gap-5">
                                <div className="col-span-2 space-y-4">
                                    <h3 className="text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-1.5 border-b border-border/40 pb-2"><Server className="h-3.5 w-3.5" /> {t('tenants.infra', "Node Infrastructure")}</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1.5 col-span-2"><Label htmlFor="tenant-name" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.org_name', "Organization Name")}</Label><Input id="tenant-name" aria-invalid={!!formErrors.name} aria-describedby={formErrors.name ? "tenant-form-error" : undefined} required value={formName} onChange={e => setFormName(e.target.value)} placeholder="Acme Corp" className="h-11 bg-muted/30" /></div>
                                        <div className="space-y-1.5 col-span-2 sm:col-span-1"><Label htmlFor="tenant-id" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.node_id', "Node ID")}</Label><Input id="tenant-id" aria-invalid={!!formErrors.id} aria-describedby={formErrors.id ? "tenant-form-error" : undefined} maxLength={20} required disabled={isEdit} value={formId} onChange={e => handleIdChange(e.target.value)} placeholder="acme" className="h-11 font-mono bg-muted/30" /></div>
                                        <div className="space-y-1.5 col-span-2 sm:col-span-1">
                                            <Label htmlFor="tenant-plan" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.plan', "Capacity Plan")}</Label>
                                            <Select value={formPlan} onValueChange={handlePlanChange}>
                                                <SelectTrigger id="tenant-plan" className="h-11 bg-muted/30"><SelectValue /></SelectTrigger>
                                                <SelectContent className="tenant-operations rounded-xl border-border/50 shadow-xl"><SelectGroup>{Object.entries(planOptions).map(([key, plan]) => <SelectItem key={key} value={key}>{plan.name || key}</SelectItem>)}</SelectGroup></SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1.5 col-span-2"><Label htmlFor="tenant-domain" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.domain', "Routing Address")}</Label><div className="relative"><Globe aria-hidden="true" className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input id="tenant-domain" aria-invalid={!!formErrors.domain} aria-describedby={formErrors.domain ? "tenant-form-error" : undefined} required disabled={isEdit} value={formDomain} onChange={e => setFormDomain(e.target.value)} placeholder={`acme.${DEFAULT_TENANT_ROOT_DOMAIN}`} className="h-11 pl-9 font-mono bg-muted/30" /></div></div>
                                        <div className="col-span-2 rounded-[1rem] border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                                            Generated tenant subdomains follow <span className="font-mono text-foreground">*.{DEFAULT_TENANT_ROOT_DOMAIN}</span>. {DEFAULT_TENANT_SERVER_IP ? <>Point that wildcard record to <span className="font-mono text-foreground">{DEFAULT_TENANT_SERVER_IP}</span>.</> : <>Point that wildcard record to your VPS public IP.</>} If the root domain or VPS changes later, update the production env and redeploy; generated fallback tenant domains will sync automatically.
                                        </div>
                                    </div>
                                    <div className="rounded-[1.25rem] border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                                        Module subscriptions are managed in the dedicated subscriptions workspace. New tenants will still inherit the defaults for the selected plan.
                                    </div>
                                </div>
                                <div className="col-span-2 space-y-4">
                                    <h3 className="text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-1.5 border-b border-border/40 pb-2"><LayoutTemplate className="h-3.5 w-3.5" /> {t('tenants.business_landing', "Business Landing")}</h3>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="tenant-business-type" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.business_type', 'Business Type')}</Label>
                                        <Select value={formBusinessType} onValueChange={handleBusinessTypeChange}>
                                            <SelectTrigger id="tenant-business-type" className="h-11 bg-muted/30">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="tenant-operations rounded-xl border-border/50 shadow-xl"><SelectGroup>
                                                {businessTypes.map((option) => (
                                                    <SelectItem key={option.key} value={option.key}>
                                                        {option.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectGroup></SelectContent>
                                        </Select>
                                        <p className="text-xs text-muted-foreground">
                                            {activeBusinessTypeDefinition.description}
                                        </p>
                                    </div>
                                    <div className="flex items-start justify-between gap-4 rounded-[1rem] border border-border/50 bg-muted/20 px-4 py-3">
                                        <div>
                                            <Label htmlFor="tenant-landing-enabled" className="text-sm font-semibold">{t('tenants.landing_enabled', 'Show a landing page')}</Label>
                                            <p id="tenant-landing-enabled-hint" className="mt-1 text-xs text-muted-foreground">
                                                {t('tenants.landing_enabled_hint', 'Off: the workspace address opens the sign-in page. Turn it on when the business asks for a landing page.')}
                                            </p>
                                        </div>
                                        <Switch id="tenant-landing-enabled" aria-describedby="tenant-landing-enabled-hint" checked={formLandingEnabled} onCheckedChange={setFormLandingEnabled} />
                                    </div>
                                    {parsedLandingTemplateState.error ? (
                                        <div className="rounded-[1rem] border border-destructive/20 bg-destructive/5 px-4 py-3 text-xs text-destructive">
                                            Preview is using the last valid preset because the JSON is invalid. Fix the editor content before saving.
                                        </div>
                                    ) : null}
                                    <TenantLandingTemplateEditor
                                        key={`tenant-template-editor-${landingTemplateRevision}`}
                                        businessTypeLabel={activeBusinessTypeDefinition.label}
                                        businessTypeDescription={activeBusinessTypeDefinition.description}
                                        templateVariants={templateVariants}
                                        selectedTemplateKey={selectedTemplateKey}
                                        onTemplateVariantChange={handleTemplateVariantChange}
                                        onResetTemplate={handleResetTemplate}
                                        isCustomTemplate={isCustomTemplate}
                                        files={landingTemplateFiles}
                                        setFiles={(files) => setLandingTemplateFiles(files.slice(0, 1))}
                                        showPreview={showLandingPreview}
                                        setShowPreview={setShowLandingPreview}
                                        previewHtml={landingPreviewHtml}
                                        selectedLibraryTemplate={selectedLibraryTemplate}
                                        selectedTemplateName={parsedLandingTemplateState.template.meta?.template_label}
                                        selectedTemplateDescription={parsedLandingTemplateState.template.meta?.template_description}
                                        onOpenLibraryPicker={() => setLibraryPickerOpen(true)}
                                        onLivePreview={() => {
                                            if (selectedLibraryTemplate) {
                                                setPreviewDialogTarget(selectedLibraryTemplate);
                                            } else {
                                                setPreviewDialogTarget({
                                                    id: 0,
                                                    name: selectedTemplateVariant.label,
                                                    slug: selectedTemplateVariant.key,
                                                    description: selectedTemplateVariant.description,
                                                    business_types: [activeBusinessTypeDefinition.key],
                                                    categories: [activeBusinessTypeDefinition.label],
                                                    tags: [activeBusinessTypeDefinition.label],
                                                    thumbnail: null,
                                                    screenshots: [],
                                                    source_framework: "nextjs",
                                                    runtime_framework: "nextjs",
                                                    import_status: "approved",
                                                    conversion_status: "converted",
                                                    compatibility_status: "compatible",
                                                    compatibility_score: 100,
                                                    current_version: "1.0.0",
                                                    is_premium: false,
                                                    is_published: true,
                                                    is_archived: false,
                                                    assignments: [],
                                                    preview: parsedLandingTemplateState.template,
                                                    created_at: new Date().toISOString(),
                                                    updated_at: new Date().toISOString(),
                                                });
                                            }
                                        }}
                                    />
                                </div>
                                <div className="col-span-2 space-y-4 pt-2">
                                    <h3 className="text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-1.5 border-b border-border/40 pb-2"><UserPlus className="h-3.5 w-3.5" /> {t('tenants.super_admin', "Super Admin Settings")}</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1.5 col-span-2"><Label htmlFor="tenant-admin-name" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.operator_name', "Operator Name")}</Label><Input id="tenant-admin-name" aria-invalid={!!formErrors.admin_name} aria-describedby={formErrors.admin_name ? "tenant-form-error" : undefined} autoComplete="name" required={!isEdit || editingTenant?.admin_exists === false} value={formAdminName} onChange={e => setFormAdminName(e.target.value)} placeholder="Operator Name" className="h-11 bg-muted/30" /></div>
                                        <div className="space-y-1.5 col-span-2 sm:col-span-1"><Label htmlFor="tenant-admin-email" className="text-xs uppercase tracking-widest text-muted-foreground">{t('tenants.email', "Email")}</Label><Input id="tenant-admin-email" aria-invalid={!!formErrors.admin_email} aria-describedby={formErrors.admin_email ? "tenant-form-error" : undefined} autoComplete="username" type="email" required value={formAdminEmail} onChange={e => setFormAdminEmail(e.target.value)} placeholder="admin@acme.com" className="h-11 bg-muted/30" /></div>
                                        <div className="space-y-1.5 col-span-2 sm:col-span-1"><Label htmlFor="tenant-admin-password" className="text-xs uppercase tracking-widest text-muted-foreground">Administrator password</Label><Input id="tenant-admin-password" aria-invalid={!!formErrors.admin_password} autoComplete="new-password" minLength={8} aria-describedby={formErrors.admin_password ? "tenant-password-hint tenant-form-error" : "tenant-password-hint"} type="password" required={!isEdit || editingTenant?.admin_exists === false} value={formAdminPassword} onChange={e => setFormAdminPassword(e.target.value)} placeholder={isEdit ? "Leave blank to keep current password" : "At least 8 characters"} className="h-11 bg-muted/30" /><p id="tenant-password-hint" className="text-xs text-muted-foreground">{isEdit ? "Leave blank to keep the current password. If the administrator is missing, enter a new password." : "Use at least 8 characters. These credentials open the tenant workspace."}</p></div>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </div>
                    <div className="px-6 py-4 border-t border-border/40 bg-muted/20 flex flex-col gap-3 shrink-0 sm:flex-row sm:items-center">
                        <div className="text-xs text-muted-foreground sm:mr-auto">
                            {isSaving ? (isEdit ? "Saving tenant settings…" : "Creating the workspace and preparing its database. This can take a few minutes; keep this dialog open.") : parsedLandingTemplateState.error
                                ? "Fix the landing template JSON before saving."
                                : isEdit
                                    ? (isEditDirty ? "Unsaved changes are ready to publish." : "No changes detected yet.")
                                    : "The landing preview updates live while you edit."}
                        </div>
                        <div className="flex justify-end gap-3">
                            <Button variant="ghost" type="button" onClick={() => setDialogOpen(false)}>{t('global.cancel', 'Cancel')}</Button>
                            <Button
                                type="submit"
                                form="tenant-form"
                                disabled={isSaving || !!parsedLandingTemplateState.error || (isEdit && !isEditDirty)}
                                className="rounded-xl px-8 font-bold"
                            >
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {isEdit ? t('global.update', "Update") : t('global.provision', "Provision")}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* TEMPLATE PICKER DIALOG FROM LANDING LIBRARY */}
            <TemplatePickerDialog
                open={libraryPickerOpen}
                onOpenChange={setLibraryPickerOpen}
                selectedTemplateSlug={selectedLibraryTemplate?.slug || selectedTemplateKey}
                selectedTemplateKey={selectedTemplateKey}
                businessType={formBusinessType}
                onSelectTemplate={handleSelectLibraryTemplate}
            />

            {/* LIVE TEMPLATE PREVIEW DIALOG */}
            {previewDialogTarget && (
                <TemplatePreviewDialog
                    template={previewDialogTarget}
                    businessLabel={activeBusinessTypeDefinition.label}
                    busy={false}
                    onOpenChange={(isOpen) => {
                        if (!isOpen) setPreviewDialogTarget(null);
                    }}
                    onChoose={handleSelectLibraryTemplate}
                />
            )}

            {/* VIEW MODAL */}
            <Dialog open={viewDialogOpen} onOpenChange={(open) => { setViewDialogOpen(open); if (!open) triggerAudit('viewed', 'Closed Deep Metric Inspection view'); }}>
                <DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); overviewHeading.current?.focus(); }} onCloseAutoFocus={restoreActionFocus} className="tenant-operations sm:max-w-[1060px] p-0 overflow-hidden rounded-[2rem] border-border/60 bg-background/95 backdrop-blur-xl max-h-[90vh] flex flex-col">
                    <div className="px-6 py-6 border-b border-border/40 bg-muted/20 flex items-center gap-4 shrink-0"><div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 shadow-inner shrink-0"><Server aria-hidden="true" className="h-7 w-7 text-primary" /></div><div><DialogTitle ref={overviewHeading} tabIndex={-1} className="text-2xl font-black font-space tracking-tight outline-none">{viewTenant?.name}</DialogTitle><DialogDescription className="font-mono text-[11px] uppercase tracking-widest mt-1">{t('tenants.view_identity', "Node Identity")}: <span className="font-bold">{viewTenant?.id}</span></DialogDescription></div></div>
                    <div className="px-6 py-6 space-y-6 overflow-y-auto scrollbar-thin">
                        <Tabs defaultValue="activity">
                        <TabsList aria-label="Tenant overview" className="mb-5 h-auto w-full"><TabsTrigger className="min-h-11 whitespace-normal" value="activity">Activity & users</TabsTrigger><TabsTrigger className="min-h-11 whitespace-normal" value="configuration">Configuration & domains</TabsTrigger></TabsList>
                        <TabsContent value="activity">
                        {viewTenant && <TenantActivityPanel key={viewTenant.id} tenantId={viewTenant.id} domain={viewTenant.domain} onEdit={canEdit ? () => { setViewDialogOpen(false); openEdit(viewTenant); } : undefined} />}
                        </TabsContent>
                        <TabsContent value="configuration">
                        <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                            <div>
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">{t('tenants.view_status', "Network Status")}</p>
                                <Badge variant="outline" className={cn("uppercase text-[11px]", viewTenant?.is_active ? "text-primary bg-primary/10" : "text-destructive bg-destructive/10")}>{viewTenant?.is_active ? t('global.online', "Online") : t('global.suspended', "Suspended")}</Badge>
                            </div>
                            <div>
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">{t('tenants.view_plan', "Capacity Plan")}</p>
                                {viewTenant?.plan && getPlanBadge(viewTenant.plan)}
                            </div>
                            <div>
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">{t('tenants.business_type', 'Business Type')}</p>
                                <Badge variant="outline" className="border-primary/20 bg-primary/5 text-[11px] uppercase tracking-wider text-primary">
                                    {viewTenant?.business_type_meta?.label || viewTenant?.business_type || "General Business"}
                                </Badge>
                            </div>
                            <div>
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">{t('tenants.subscription', 'Subscription')}</p>
                                <Badge variant="outline" className={cn("uppercase text-[11px]", viewTenant?.subscription?.status === "expired" ? "text-destructive bg-destructive/10" : viewTenant?.subscription?.needs_renewal ? "text-amber-600 bg-amber-500/10" : "text-primary bg-emerald-500/10")}>
                                    {String(viewTenant?.subscription?.status || "active").replaceAll("_", " ")}
                                </Badge>
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {viewTenant?.subscription?.expires_at ? `Expires ${new Date(viewTenant.subscription.expires_at).toLocaleDateString()}` : t('tenants.no_expiry', "No expiry date available")}
                                </p>
                            </div>
                            <div className="col-span-2">
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">{t('tenants.view_contact', "Super Admin Contact")}</p>
                                <div className="flex items-center gap-2 font-mono text-sm bg-muted/30 p-3 rounded-xl border border-border/50"><Mail className="h-4 w-4 text-muted-foreground" />{viewTenant?.admin_email || t('tenants.no_email', "No email registered")}{viewTenant?.admin_email && <Badge variant="outline" className={cn("ml-auto text-[11px] uppercase border-0", viewTenant?.admin_active === false ? "text-destructive bg-destructive/10" : "text-primary bg-emerald-500/10")}>{viewTenant?.admin_active === false ? t('global.suspended', "Suspended") : t('global.active', "Active")}</Badge>}</div>
                            </div>
                            <div className="col-span-2">
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">{t('nav.subscriptions', "Module Subscriptions")}</p>
                                <div className="space-y-3 rounded-xl border border-border/50 bg-muted/30 p-3">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                                        <Layers className="h-4 w-4 text-primary" />
                                        {viewTenant?.subscribed_modules_count || 0} {t('tenants.modules_subscribed', "active modules")}
                                    </div>
                                    <ModuleSubscriptionSummary
                                        modules={viewTenant?.subscribed_modules}
                                        maxVisible={8}
                                        emptyLabel="No modules enabled for this tenant."
                                    />
                                </div>
                            </div>
                            <div className="col-span-2">
                                <p className="text-[11px] uppercase tracking-widest text-muted-foreground font-semibold mb-1.5">Registered Landing Template</p>
                                <div className="overflow-hidden rounded-2xl border border-border/60 bg-muted/20">
                                    <div className="flex flex-col gap-2 border-b border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <p className="text-sm font-semibold text-foreground">
                                                {viewLandingTemplate?.meta?.template_label || "Default business template"}
                                            </p>
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                {viewLandingTemplate?.meta?.template_description || "This is the landing design currently saved for the tenant."}
                                            </p>
                                        </div>
                                        <Badge variant="outline" className="w-fit border-primary/30 bg-primary/5 text-primary">
                                            {viewLandingTemplate?.meta?.template_key || "default"}
                                        </Badge>
                                    </div>
                                    {viewLandingPreviewHtml ? (
                                        <iframe
                                            title={`${viewTenant?.name || "Tenant"} registered landing template preview`}
                                            srcDoc={viewLandingPreviewHtml}
                                            sandbox="allow-scripts"
                                            className="h-[28rem] w-full border-0 bg-white"
                                        />
                                    ) : (
                                        <div className="px-4 py-8 text-center text-sm text-muted-foreground">No landing template is registered.</div>
                                    )}
                                </div>
                            </div>
                            <div className="col-span-2">
                                {viewTenant?.id ? (
                                    <TenantDomainManager tenantId={viewTenant.id} onTenantUpdated={setViewTenant} />
                                ) : null}
                            </div>
                        </div>
                        </TabsContent>
                        </Tabs>
                    </div>
                    <div className="px-6 py-4 border-t border-border/40 bg-muted/20 flex justify-end shrink-0"><Button variant="outline" onClick={() => setViewDialogOpen(false)} className="rounded-xl px-8 shadow-sm">{t('tenants.close_view', "Close Overview")}</Button></div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
