import { isTenantSession } from "@/lib/runtime-context";
import { requiredSubscriptionModules } from "@/lib/subscription-module-scope";

export const PROFILE_ROUTE_PERMISSIONS = [
  "view_profile",
  "edit_profile",
] as const;
export const SECURITY_ROUTE_PERMISSIONS = [
  "view_users",
  "manage_users",
  "create_users",
  "edit_users",
  "delete_users",
  "toggle_user_status",
  "export_users",
  "impersonate_users",
  "reset_user_passwords",
  "view_roles",
  "manage_roles",
  "create_roles",
  "edit_roles",
  "delete_roles",
  "export_roles",
  "view_permissions",
  "manage_permissions",
  "export_permissions",
  "seed_permissions",
] as const;
export const TENANTS_ROUTE_PERMISSIONS = [
  "view_tenants",
  "manage_tenants",
  "provision_tenants",
  "edit_tenants",
  "suspend_tenants",
  "delete_tenants",
  "export_tenants",
  "toggle_tenant_status",
  "toggle_tenant_admin_access",
] as const;
export const LANDING_TEMPLATES_ROUTE_PERMISSIONS = [
  "view_landing_templates",
  "manage_landing_templates",
  "create_landing_templates",
  "edit_landing_templates",
  "delete_landing_templates",
  "import_landing_templates",
  "assign_landing_templates",
  "publish_landing_templates",
  "manage_tenants",
  "provision_tenants",
] as const;
export const SUBSCRIPTIONS_ROUTE_PERMISSIONS = [
  "view_module_subscriptions",
  "manage_module_subscriptions",
] as const;
export const TRASH_ROUTE_PERMISSIONS = [
  "view_trash",
  "manage_trash",
  "restore_trash",
] as const;

export const STORAGE_ROUTE_PERMISSIONS = [
  "view_storage",
  "manage_storage",
] as const;
export const CHAT_ROUTE_PERMISSIONS = [
  "view_chat",
  "manage_chat",
  "view_chat_conversations",
  "view_chat_messages",
  "view_chat_groups",
  "view_chat_presence",
  "view_chat_shared_items",
  "download_chat_attachments",
  "send_chat_messages",
  "create_chat_conversations",
  "create_chat_groups",
] as const;
// The lists below mirror Modules/Chat/app/Support/ChatPermissions.php - change both together.
export const CHAT_SEND_PERMISSIONS = [
  "manage_chat",
  "send_chat_messages",
  "reply_chat_messages",
] as const;
export const CHAT_START_CONVERSATION_PERMISSIONS = [
  "manage_chat",
  "create_chat_conversations",
] as const;
export const CHAT_CREATE_GROUP_PERMISSIONS = [
  "manage_chat",
  "create_chat_groups",
  "manage_chat_groups",
] as const;
export const CHAT_LEAVE_PERMISSIONS = [
  "manage_chat",
  "delete_chat_conversations",
] as const;
export const CHAT_CLEAR_PERMISSIONS = [
  "manage_chat",
  "clear_chat_conversations",
  "delete_chat_messages",
  "manage_chat_messages",
] as const;
export const CHAT_ATTACH_PERMISSIONS = [
  "manage_chat",
  "attach_chat_files",
  "browse_chat_attachments",
] as const;
export const CHAT_HOST_PERMISSIONS = [
  "manage_chat",
  "send_chat_messages",
  "create_chat_conversations",
  "create_chat_groups",
] as const;
export const VIDEO_CONFERENCING_ROUTE_PERMISSIONS = [
  ...CHAT_ROUTE_PERMISSIONS,
] as const;
export const SUPPORT_BOT_ROUTE_PERMISSIONS = [
  "view_support_bots",
  "manage_support_bots",
  "live_chat_agent",
] as const;
export const SETTINGS_ROUTE_PERMISSIONS = [
  "manage_brand_settings",
  "manage_general_settings",
  "manage_localization",
  "manage_payment_settings",
  "manage_tenants",
  "provision_tenants",
  "view_backups",
  "manage_backups",
  "view_hr_settings",
  "manage_hr_settings",
] as const;
export const ALERTS_ROUTE_PERMISSIONS = ["view_alerts"] as const;
export const AUDIT_LOG_ROUTE_PERMISSIONS = [
  "view_logs",
  "view_audit_log",
  "view_audit_entries",
  "view_compliance_reports",
] as const;
export const API_DOCS_ROUTE_PERMISSIONS = ["view_api_docs"] as const;
export const DOCUMENT_CONVERTER_ROUTE_PERMISSIONS = [
  "use_document_converter",
  "manage_storage",
] as const;
export const DIRECT_TRANSFER_REVIEW_ROUTE_PERMISSIONS = [
  "manage_tenants",
  "manage_payment_settings",
  "manage_general_settings",
] as const;
export const HOSPITALITY_KDS_PERMISSIONS = [
  "view_hospitality_kds",
  "manage_hospitality_kds",
] as const;

export const HOSPITALITY_ROUTE_PERMISSIONS = [
  "view_hospitality",
  "manage_hospitality",
  "view_hospitality_dashboard",
  "view_hospitality_tables",
  "view_hospitality_reservations",
  "view_hospitality_service_orders",
  "view_hospitality_lodging",
  "manage_hospitality_rooms",
  "manage_hospitality_stays",
  "view_hospitality_housekeeping",
  "manage_hospitality_housekeeping",
  "view_hospitality_inventory_controls",
  "view_hospitality_end_of_day",
] as const;
export const B2B_MARKETPLACE_ROUTE_PERMISSIONS = [
  "view_b2b_marketplace",
  "view_b2b_dashboard",
  "manage_b2b_products",
  "manage_b2b_inquiries",
  "manage_b2b_quotes",
  "manage_b2b_marketplace",
] as const;
export const INVENTORY_ROUTE_PERMISSIONS = [
  "view_inventory",
  "manage_inventory",
] as const;
export const LOGISTICS_ROUTE_PERMISSIONS = [
  "view_logistics_dashboard",
  "view_logistics_jobs",
  "manage_logistics",
] as const;
export const LOGISTICS_CREATE_ROUTE_PERMISSIONS = [
  "create_logistics_jobs",
  "manage_logistics",
] as const;
export const WORKFLOW_ROUTE_PERMISSIONS = [
  "view_workflow_automation",
  "manage_workflow_automation",
  "create_workflow_requests",
  "assign_workflow_approvers",
  "approve_workflow_requests",
  "reject_workflow_requests",
] as const;
export const WORKFLOW_RULE_ROUTE_PERMISSIONS = [
  "manage_workflow_automation",
] as const;
export const WORKFLOW_ROLE_ROUTE_PERMISSIONS = [
  "view_workflow_automation",
  "assign_workflow_approvers",
  "manage_workflow_roles",
  "manage_workflow_automation",
] as const;
export const PROJECT_MANAGEMENT_ROUTE_PERMISSIONS = [
  "view_project_management",
  "manage_project_management",
  "view_projects",
  "manage_projects",
] as const;
export const PROJECT_MANAGEMENT_PROJECT_ROUTE_PERMISSIONS = [
  "view_projects",
  "manage_projects",
] as const;
export const PROJECT_MANAGEMENT_TASK_ROUTE_PERMISSIONS = [
  "view_tasks",
  "manage_tasks",
] as const;
export const PROJECT_MANAGEMENT_TEAM_ROUTE_PERMISSIONS = [
  "view_project_team",
  "manage_project_team",
] as const;
export const PROJECT_MANAGEMENT_REPORT_ROUTE_PERMISSIONS = [
  "view_project_reports",
  "manage_project_reports",
] as const;
export const EMPLOYEE_SELF_SERVICE_ROUTE_PERMISSIONS = [
  "view_employees",
  "manage_employees",
  "view_employee_profile",
  "manage_employee_profile",
  "edit_own_profile",
  "edit_profile",
] as const;
export const HUMAN_RESOURCES_ROUTE_PERMISSIONS = [
  "view_hr_policies",
  "manage_hr_policies",
  "view_hr_settings",
  "manage_hr_settings",
  "view_employees",
  "manage_employees",
  "view_employee_profile",
  "manage_employee_profile",
  "edit_own_profile",
  "view_employee_transfers",
  "manage_employee_transfers",
  "view_employee_relations",
  "manage_employee_relations",
  "view_hr_forms",
  "generate_hr_forms",
  "manage_hr_forms",
  "view_organigram",
  "manage_organigram",
  "view_hr_organization",
  "manage_hr_organization",
  "view_hr_positions",
  "manage_hr_positions",
  "view_hr_compliance",
  "manage_hr_compliance",
  "review_hr_compliance_policies",
  "activate_hr_compliance_policies",
  "request_leave",
  "view_own_leave",
  "view_team_leave",
  "view_leave_requests",
  "manage_leave_requests",
  "approve_leave_requests",
  "view_leave_balances",
  "view_leave_plans",
  "manage_leave_plans",
  "view_recruitment",
  "manage_recruitment",
  "view_appraisals",
  "manage_appraisals",
  "view_hr_assets",
  "manage_hr_assets",
  "view_hr_expenses",
  "manage_hr_expenses",
  "view_workforce_reports",
  "export_workforce_reports",
] as const;
export const ATTENDANCE_ROUTE_PERMISSIONS = [
  "view_attendance",
  "manage_attendance",
  "record_attendance",
  "view_own_time",
  "view_own_schedule",
  "view_own_attendance",
  "record_own_attendance",
  "view_team_time",
  "view_team_attendance",
  "record_team_attendance",
  "manage_work_schedules",
  "view_time_configuration",
  "manage_time_codes",
  "manage_attendance_policies",
  "manage_shifts",
  "manage_schedule_templates",
  "manage_holiday_calendars",
  "view_attendance_devices",
  "manage_attendance_devices",
] as const;
export const PAYROLL_ROUTE_PERMISSIONS = [
  "view_payroll",
  "manage_payroll",
  "view_payroll_attendance",
  "manage_payroll_attendance",
] as const;
export const PERFORMANCE_ROUTE_PERMISSIONS = [
  "view_own_performance",
  "view_team_performance",
  "view_all_performance",
  "manage_own_goals",
  "manage_team_goals",
  "submit_self_reviews",
  "acknowledge_performance_reviews",
  "conduct_performance_reviews",
  "calibrate_performance",
  "request_performance_feedback",
  "provide_performance_feedback",
  "manage_performance_checkins",
  "manage_improvement_plans",
  "view_performance_reports",
  "export_performance_reports",
  "manage_performance_cycles",
  "manage_competencies",
  "manage_performance",
] as const;
export const PROCUREMENT_ROUTE_PERMISSIONS = [
  "view_procurement",
  "manage_procurement",
  "create_procurement_requisitions",
  "approve_procurement_requisitions",
  "manage_procurement_sourcing",
  "evaluate_procurement_bids",
  "manage_procurement_suppliers",
  "create_procurement_orders",
  "approve_procurement_orders",
  "receive_procurement_goods",
  "inspect_procurement_goods",
  "manage_supplier_invoices",
  "approve_supplier_invoices",
  "override_procurement_controls",
  "manage_procurement_agreements",
  "view_procurement_reports",
  "export_procurement_reports",
  "manage_procurement_settings",
] as const;
export const CAR_PARKING_ROUTE_PERMISSIONS = [
  "view_car_parking",
  "manage_car_parking",
  "create_car_parking_tickets",
  "checkout_car_parking_tickets",
  "manage_car_parking_tariffs",
  "manage_car_parking_passes",
  "manage_car_parking_reservations",
  "manage_car_parking_violations",
  "view_car_parking_reports",
] as const;

export const PROPERTY_ROUTE_PERMISSIONS = [
  "view_properties", "manage_properties", "view_units", "manage_units", "view_leases", "manage_leases",
  "view_property_owners", "manage_property_owners", "view_property_tenants", "manage_property_tenants",
  "view_utilities", "manage_utilities", "view_property_reports", "view_owner_statements", "view_viewings",
  "manage_viewings", "view_reservations", "manage_reservations", "view_access_credentials",
  "manage_access_credentials", "view_vehicles", "manage_vehicles", "view_parking", "manage_parking",
  "view_visitors", "manage_visitors", "view_mall_sales", "verify_mall_sales", "view_mall_footfall",
  "manage_mall_footfall", "view_mall_promotions", "manage_mall_promotions", "view_advertising_spaces",
  "manage_advertising_spaces", "manage_mall_operations",
] as const;

export const FLEET_ROUTE_PERMISSIONS = [
  "view_fleet",
  "manage_fleet",
  "manage_fleet_vehicles",
  "manage_fleet_drivers",
  "assign_fleet_vehicles",
  "manage_fleet_trips",
  "record_fleet_fuel",
  "manage_fleet_maintenance",
  "manage_fleet_documents",
  "view_fleet_reports",
] as const;

export const SERVICE_ROUTE_PERMISSIONS = [
  "view_service",
  "manage_service",
  "manage_service_requests",
  "manage_service_contracts",
  "manage_service_assets",
  "manage_service_technicians",
  "manage_service_work_orders",
  "manage_service_plans",
  "complete_service_work",
  "close_service_requests",
  "view_service_reports",
  "export_service_reports",
] as const;

export const INTERNAL_AUDIT_ROUTE_PERMISSIONS = [
  "view_internal_audit",
  "manage_internal_audit",
  "manage_audit_universe",
  "manage_audit_engagements",
  "manage_audit_procedures",
  "manage_audit_findings",
  "manage_audit_actions",
  "manage_audit_risks",
  "verify_audit_actions",
  "view_internal_audit_reports",
  "export_internal_audit_reports",
] as const;

export const STRATEGY_ROUTE_PERMISSIONS = [
  "view_strategy",
  "manage_strategy",
  "manage_strategy_plans",
  "manage_strategy_objectives",
  "manage_strategy_kpis",
  "manage_strategy_initiatives",
  "manage_strategy_reviews",
  "record_strategy_readings",
  "view_strategy_reports",
  "export_strategy_reports",
] as const;

export const VANTAGE_ROUTE_PERMISSIONS = [
  "view_vantage",
  "manage_vantage",
  "manage_vantage_dashboards",
  "manage_vantage_metrics",
  "manage_vantage_alerts",
  "export_vantage_reports",
] as const;

export const AGRICULTURE_ROUTE_PERMISSIONS = [
  "view_agriculture",
  "manage_agriculture",
  "manage_farm_setup",
  "manage_plantings",
  "record_field_activities",
  "record_harvests",
  "manage_livestock",
  "view_agriculture_reports",
  "export_agriculture_reports",
] as const;

export const CRM_ROUTE_PERMISSIONS = [
  "view_crm",
  "manage_crm",
  "manage_crm_leads",
  "manage_crm_accounts",
  "manage_crm_contacts",
  "manage_crm_opportunities",
  "manage_crm_pipelines",
  "manage_crm_campaigns",
  "log_crm_activities",
  "reopen_crm_opportunities",
  "convert_crm_to_sales",
  "view_crm_reports",
] as const;

export const SALES_ROUTE_PERMISSIONS = [
  "view_sales",
  "manage_sales",
  "manage_sales_customers",
  "manage_sales_pricing",
  "manage_sales_quotations",
  "manage_sales_orders",
  "approve_sales_orders",
  "record_sales_deliveries",
  "invoice_sales_orders",
  "manage_sales_targets",
  "manage_sales_commissions",
  "approve_sales_commissions",
  "view_sales_reports",
] as const;

export const SUPPLY_CHAIN_ROUTE_PERMISSIONS = [
  "view_supply_chain",
  "manage_supply_chain",
  "view_demand_planning",
  "manage_demand_planning",
  "view_replenishment",
  "run_replenishment",
  "view_shipments",
  "manage_shipments",
  "record_deliveries",
  "view_stock_transfers",
  "manage_stock_transfers",
  "view_customer_returns",
  "manage_customer_returns",
  "inspect_customer_returns",
  "view_landed_costs",
  "manage_landed_costs",
  "view_delivery_routes",
  "manage_delivery_routes",
  "view_supply_chain_reports",
] as const;
export const LEARNING_MANAGEMENT_ROUTE_PERMISSIONS = [
  "view_learning_management",
  "manage_learning_management",
  "view_lms_courses",
  "manage_lms_courses",
] as const;
export const LEARNING_MANAGEMENT_COURSE_ROUTE_PERMISSIONS = [
  "view_lms_courses",
  "manage_lms_courses",
] as const;
export const LEARNING_MANAGEMENT_LEARNER_ROUTE_PERMISSIONS = [
  "view_lms_learners",
  "manage_lms_enrollments",
] as const;
export const LEARNING_MANAGEMENT_REPORT_ROUTE_PERMISSIONS = [
  "view_lms_reports",
  "manage_lms_reports",
] as const;

export type RoutePermissionAccess = {
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasModule?: (slug: string) => boolean;
  canBypassModuleSubscriptions?: boolean;
  exactModuleScope?: boolean;
};

const normalizePath = (path: string): string => {
  try {
    return new URL(path, "http://hive.local").pathname;
  } catch {
    return path.split("?")[0]?.split("#")[0] || path;
  }
};

const matchesPrefix = (path: string, prefix: string): boolean => {
  return path === prefix || path.startsWith(`${prefix}/`);
};

const hasSubscribedModule = (
  access: RoutePermissionAccess,
  module: string | string[],
): boolean => {
  if (
    access.canBypassModuleSubscriptions ||
    !isTenantSession() ||
    !access.hasModule
  ) {
    return true;
  }

  const modules = requiredSubscriptionModules(module, Boolean(access.exactModuleScope));

  return modules.some((slug) => access.hasModule?.(slug));
};

/**
 * `fallback` decides routes no rule below covers (see lib/module-route-access:
 * the module manifests). Returning null keeps the historical default of
 * allowing them.
 */
export function canAccessDashboardRoute(
  rawPath: string,
  access: RoutePermissionAccess,
  fallback?: (path: string) => boolean | null,
): boolean {
  const path = normalizePath(rawPath);

  if (path === "/" || path === "/dashboard") {
    return access.hasPermission("view_system_dashboard");
  }

  if (matchesPrefix(path, "/dashboard/profile")) {
    return access.hasAnyPermission([...PROFILE_ROUTE_PERMISSIONS]);
  }

  if (matchesPrefix(path, "/dashboard/security")) {
    return (
      access.hasAnyPermission([...SECURITY_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "security_management")
    );
  }

  if (matchesPrefix(path, "/dashboard/tenants")) {
    return access.hasAnyPermission([...TENANTS_ROUTE_PERMISSIONS]);
  }

  if (matchesPrefix(path, "/dashboard/landing-templates")) {
    return (
      !isTenantSession() &&
      access.hasAnyPermission([...LANDING_TEMPLATES_ROUTE_PERMISSIONS])
    );
  }

  // Central master-template engine (admin library + import/version admin).
  if (matchesPrefix(path, "/dashboard/landing-library")) {
    return (
      !isTenantSession() &&
      access.hasAnyPermission([...LANDING_TEMPLATES_ROUTE_PERMISSIONS])
    );
  }

  // Tenant-facing template marketplace (requires landing + brand clearance).
  if (matchesPrefix(path, "/dashboard/landing-pages")) {
    return (
      isTenantSession() &&
      access.hasAnyPermission([
        "manage_brand_settings",
        "view_landing_templates",
        "manage_landing_templates",
        "assign_landing_templates",
      ]) &&
      hasSubscribedModule(access, "premium_landing_templates")
    );
  }

  if (matchesPrefix(path, "/dashboard/subscriptions")) {
    return isTenantSession()
      ? access.hasAnyPermission([...SUBSCRIPTIONS_ROUTE_PERMISSIONS])
      : access.hasAnyPermission(["manage_tenants", "provision_tenants"]);
  }

  if (matchesPrefix(path, "/dashboard/audit-logs")) {
    return (
      access.hasAnyPermission([...AUDIT_LOG_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "audit_logs")
    );
  }

  if (matchesPrefix(path, "/dashboard/alerts")) {
    return (
      access.hasAnyPermission([...ALERTS_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "alerts_center")
    );
  }

  if (matchesPrefix(path, "/dashboard/trash")) {
    return access.hasAnyPermission([...TRASH_ROUTE_PERMISSIONS]);
  }

  if (matchesPrefix(path, "/dashboard/storage")) {
    return (
      access.hasAnyPermission([...STORAGE_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, [
        "file_manager",
        "media_library",
        "video_player",
        "audio_player",
      ])
    );
  }

  if (matchesPrefix(path, "/dashboard/video-conferencing")) {
    return (
      access.hasAnyPermission([...VIDEO_CONFERENCING_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "video_conferencing")
    );
  }

  if (matchesPrefix(path, "/dashboard/mail")) {
    return (
      access.hasAnyPermission([
        "view_mail",
        "manage_mail",
        "read_mail_messages",
        "view_mail_counts",
        "view_mail_folders",
        "compose_mail",
        "send_mail",
      ]) && hasSubscribedModule(access, "mailbox")
    );
  }

  if (matchesPrefix(path, "/dashboard/chat")) {
    return (
      access.hasAnyPermission([...CHAT_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "chat")
    );
  }

  if (matchesPrefix(path, "/dashboard/settings")) {
    const canAccessCoreSettings = access.hasAnyPermission([
      "manage_brand_settings",
      "manage_general_settings",
      "manage_localization",
      "manage_payment_settings",
      "view_hr_settings",
      "manage_hr_settings",
    ]);
    const canAccessCentralSettings =
      !isTenantSession() &&
      access.hasAnyPermission([
        "manage_tenants",
        "provision_tenants",
        "view_backups",
        "manage_backups",
      ]);

    return canAccessCoreSettings || canAccessCentralSettings;
  }

  if (matchesPrefix(path, "/dashboard/direct-transfer-reviews")) {
    return access.hasAnyPermission([
      ...DIRECT_TRANSFER_REVIEW_ROUTE_PERMISSIONS,
    ]);
  }

  if (matchesPrefix(path, "/dashboard/api-docs")) {
    return (
      access.hasAnyPermission([...API_DOCS_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "api_docs")
    );
  }

  if (matchesPrefix(path, "/dashboard/hospitality/kds")) {
    return (
      hasSubscribedModule(access, "hospitality") &&
      access.hasAnyPermission([...HOSPITALITY_KDS_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/hospitality")) {
    return (
      access.hasAnyPermission([...HOSPITALITY_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "hospitality")
    );
  }

  if (matchesPrefix(path, "/dashboard/b2b-marketplace")) {
    return (
      access.hasAnyPermission([...B2B_MARKETPLACE_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "b2b_marketplace")
    );
  }

  if (matchesPrefix(path, "/dashboard/inventory/procurement")) {
    return (
      hasSubscribedModule(access, "procurement_management") &&
      access.hasAnyPermission([...PROCUREMENT_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/document-management")) {
    return hasSubscribedModule(access, "document_management") &&
      access.hasAnyPermission(["view_document_register", "manage_document_register", "review_document_register"]);
  }

  if (matchesPrefix(path, "/dashboard/inventory")) {
    return hasSubscribedModule(access, "inventory_control");
  }

  if (matchesPrefix(path, "/dashboard/logistics")) {
    if (!hasSubscribedModule(access, "logistics_freight_forwarding")) {
      return false;
    }

    if (matchesPrefix(path, "/dashboard/logistics/jobs/create")) {
      return access.hasAnyPermission([
        ...LOGISTICS_ROUTE_PERMISSIONS,
        ...LOGISTICS_CREATE_ROUTE_PERMISSIONS,
      ]);
    }

    return access.hasAnyPermission([...LOGISTICS_ROUTE_PERMISSIONS]);
  }

  if (matchesPrefix(path, "/dashboard/warehouse")) {
    return hasSubscribedModule(access, "warehouse_management");
  }

  if (matchesPrefix(path, "/dashboard/production")) {
    return hasSubscribedModule(access, "production_management");
  }

  if (matchesPrefix(path, "/dashboard/workflow")) {
    if (!hasSubscribedModule(access, "workflow_automation")) {
      return false;
    }

    if (matchesPrefix(path, "/dashboard/workflow/rules")) {
      return access.hasAnyPermission([...WORKFLOW_RULE_ROUTE_PERMISSIONS]);
    }

    if (matchesPrefix(path, "/dashboard/workflow/roles")) {
      return access.hasAnyPermission([...WORKFLOW_ROLE_ROUTE_PERMISSIONS]);
    }

    return access.hasAnyPermission([...WORKFLOW_ROUTE_PERMISSIONS]);
  }

  if (matchesPrefix(path, "/dashboard/project-management")) {
    if (!hasSubscribedModule(access, "project_management")) {
      return false;
    }

    if (matchesPrefix(path, "/dashboard/project-management/my-tasks")) {
      return access.hasAnyPermission([
        ...PROJECT_MANAGEMENT_TASK_ROUTE_PERMISSIONS,
      ]);
    }

    if (matchesPrefix(path, "/dashboard/project-management/team")) {
      return access.hasAnyPermission([
        ...PROJECT_MANAGEMENT_TEAM_ROUTE_PERMISSIONS,
      ]);
    }

    if (matchesPrefix(path, "/dashboard/project-management/reports")) {
      return access.hasAnyPermission([
        ...PROJECT_MANAGEMENT_REPORT_ROUTE_PERMISSIONS,
      ]);
    }

    if (matchesPrefix(path, "/dashboard/project-management/projects")) {
      return access.hasAnyPermission([
        ...PROJECT_MANAGEMENT_PROJECT_ROUTE_PERMISSIONS,
        ...PROJECT_MANAGEMENT_TASK_ROUTE_PERMISSIONS,
        "view_project_boards",
        "manage_project_boards",
      ]);
    }

    return access.hasAnyPermission([...PROJECT_MANAGEMENT_ROUTE_PERMISSIONS]);
  }

  if (matchesPrefix(path, "/dashboard/attendance")) {
    if (matchesPrefix(path, "/dashboard/attendance/user-linking")) {
      return (
        hasSubscribedModule(access, [
          "attendance_management",
          "human_resources",
        ]) && access.hasAnyPermission(["manage_attendance", "manage_employees"])
      );
    }

    if (matchesPrefix(path, "/dashboard/attendance/reports")) {
      return (
        hasSubscribedModule(access, [
          "attendance_management",
          "human_resources",
        ]) &&
        access.hasAnyPermission([
          "view_workforce_reports",
          "export_workforce_reports",
          "view_attendance",
          "manage_attendance",
        ])
      );
    }

    return (
      hasSubscribedModule(access, [
        "attendance_management",
        "human_resources",
      ]) && access.hasAnyPermission([...ATTENDANCE_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/payroll")) {
    if (matchesPrefix(path, "/dashboard/payroll/reports")) {
      return (
        hasSubscribedModule(access, [
          "payroll_management",
          "human_resources",
        ]) &&
        access.hasAnyPermission([
          "view_workforce_reports",
          "export_workforce_reports",
          "view_payroll",
          "manage_payroll",
          "view_payroll_attendance",
        ])
      );
    }

    return (
      hasSubscribedModule(access, ["payroll_management", "human_resources"]) &&
      access.hasAnyPermission([...PAYROLL_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/procurement")) {
    return (
      hasSubscribedModule(access, "procurement_management") &&
      access.hasAnyPermission([...PROCUREMENT_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/supply-chain")) {
    return (
      hasSubscribedModule(access, "supply_chain_management") &&
      access.hasAnyPermission([...SUPPLY_CHAIN_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/sales/register")) {
    return (
      hasSubscribedModule(access, "sales_management") &&
      hasSubscribedModule(access, "warehouse_management") &&
      hasSubscribedModule(access, "financial_management") &&
      access.hasAnyPermission(["use_pos", "approve_pos", "manage_pos", "manage_sales"])
    );
  }

  if (matchesPrefix(path, "/dashboard/sales")) {
    return (
      hasSubscribedModule(access, "sales_management") &&
      access.hasAnyPermission([...SALES_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/crm")) {
    return (
      hasSubscribedModule(access, "crm") &&
      access.hasAnyPermission([...CRM_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/parking")) {
    return (
      hasSubscribedModule(access, "car_parking_management") &&
      access.hasAnyPermission([...CAR_PARKING_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/property")) {
    return (
      hasSubscribedModule(access, "property_management") &&
      access.hasAnyPermission([...PROPERTY_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/fleet")) {
    return (
      hasSubscribedModule(access, "fleet_management") &&
      access.hasAnyPermission([...FLEET_ROUTE_PERMISSIONS])
    );
  }

  // Ahead of the audit-log rule below only for clarity — the two prefixes are
  // distinct (`internal-audit` vs `audit-logs`), which is the point of the
  // naming: they are different features and must not share a gate.
  if (matchesPrefix(path, "/dashboard/agriculture")) {
    return (
      hasSubscribedModule(access, "agriculture") &&
      access.hasAnyPermission([...AGRICULTURE_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/vantage")) {
    return (
      hasSubscribedModule(access, "vantage_bi") &&
      access.hasAnyPermission([...VANTAGE_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/strategy")) {
    return (
      hasSubscribedModule(access, "strategic_planning") &&
      access.hasAnyPermission([...STRATEGY_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/internal-audit")) {
    return (
      hasSubscribedModule(access, "internal_audit") &&
      access.hasAnyPermission([...INTERNAL_AUDIT_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/service")) {
    return (
      hasSubscribedModule(access, "service_management") &&
      access.hasAnyPermission([...SERVICE_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/performance")) {
    return (
      hasSubscribedModule(access, "performance_management") &&
      access.hasAnyPermission([...PERFORMANCE_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/vacancy-management")) {
    return (
      hasSubscribedModule(access, "vacancy_management") &&
      access.hasAnyPermission(["view_recruitment", "manage_recruitment"])
    );
  }

  if (matchesPrefix(path, "/dashboard/human-resources/profile")) {
    return (
      hasSubscribedModule(access, "human_resources") &&
      access.hasAnyPermission([...EMPLOYEE_SELF_SERVICE_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/human-resources")) {
    return (
      hasSubscribedModule(access, "human_resources") &&
      access.hasAnyPermission([...HUMAN_RESOURCES_ROUTE_PERMISSIONS])
    );
  }

  if (matchesPrefix(path, "/dashboard/learning-management")) {
    if (!hasSubscribedModule(access, "learning_management")) {
      return false;
    }

    if (matchesPrefix(path, "/dashboard/learning-management/courses")) {
      return access.hasAnyPermission([
        ...LEARNING_MANAGEMENT_COURSE_ROUTE_PERMISSIONS,
      ]);
    }

    if (matchesPrefix(path, "/dashboard/learning-management/learners")) {
      return access.hasAnyPermission([
        ...LEARNING_MANAGEMENT_LEARNER_ROUTE_PERMISSIONS,
      ]);
    }

    if (matchesPrefix(path, "/dashboard/learning-management/reports")) {
      return access.hasAnyPermission([
        ...LEARNING_MANAGEMENT_REPORT_ROUTE_PERMISSIONS,
      ]);
    }

    return access.hasAnyPermission([
      ...LEARNING_MANAGEMENT_ROUTE_PERMISSIONS,
      "view_my_learning",
    ]);
  }

  if (matchesPrefix(path, "/dashboard/support-bot")) {
    return (
      access.hasAnyPermission([...SUPPORT_BOT_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "support_bot")
    );
  }

  if (
    matchesPrefix(path, "/dashboard/tools/converter") ||
    matchesPrefix(path, "/dashboard/tools/converters")
  ) {
    return (
      access.hasAnyPermission([...DOCUMENT_CONVERTER_ROUTE_PERMISSIONS]) &&
      hasSubscribedModule(access, "document_converter")
    );
  }

  return fallback?.(path) ?? true;
}
