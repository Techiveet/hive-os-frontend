import assert from "node:assert/strict";

// isTenantSession() reads window.location / localStorage; give node a minimal window.
const store = new Map<string, string>();
const fakeWindow = {
  location: { hostname: "acme.gulfingot.com" },
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
};
(globalThis as any).window = fakeWindow;
(globalThis as any).localStorage = fakeWindow.localStorage;

const asTenant = () => { fakeWindow.location.hostname = "acme.gulfingot.com"; };
const asCentral = () => { fakeWindow.location.hostname = "localhost"; };

type User = Parameters<typeof import("../../lib/dashboard-access").canAccessDashboardPath>[1];

void (async () => {
const { canAccessDashboardPath } = await import("../../lib/dashboard-access");

const tenantUser = (
  modules: string[],
  permissions: string[],
  roles: string[] = ["Accountant"],
  mode: "all" | "selected" = "all",
): User => ({
  roles,
  permissions,
  module_access: {
    submodule_mode: mode,
    statuses: Object.fromEntries(modules.map((slug) => [slug, { active: true }])),
  },
});

// ── Tenant without the finance module ────────────────────────────────────
asTenant();
const noFinance = tenantUser(["mailbox"], ["view_finance", "manage_finance"]);
assert.equal(canAccessDashboardPath("/dashboard/finance", noFinance), false, "finance needs the finance module");
assert.equal(canAccessDashboardPath("/dashboard/finance/journals", noFinance), false, "deep finance pages too");
assert.equal(canAccessDashboardPath("/dashboard/finance/journals/42?tab=lines", noFinance), false, "and their children");

// Tenant Super Admin is not exempt from the subscription — same as the sidebar.
const superAdminNoFinance = tenantUser(["mailbox"], [], ["Super Admin"]);
assert.equal(canAccessDashboardPath("/dashboard/finance", superAdminNoFinance), false, "super admin still needs the module");

// ── Tenant with the module ──────────────────────────────────────────────
const withFinanceNoPerm = tenantUser(["financial_management"], ["view_profile"]);
assert.equal(canAccessDashboardPath("/dashboard/finance", withFinanceNoPerm), false, "module alone is not enough");

const accountant = tenantUser(["financial_management"], ["view_finance"]);
assert.equal(canAccessDashboardPath("/dashboard/finance", accountant), true, "module + permission opens it");
assert.equal(canAccessDashboardPath("/dashboard/finance/journals", accountant), false, "journals needs its own permission");

const journalClerk = tenantUser(["financial_management"], ["view_journals"]);
assert.equal(canAccessDashboardPath("/dashboard/finance/journals", journalClerk), true);

const superAdminWithFinance = tenantUser(["financial_management"], [], ["Super Admin"]);
assert.equal(canAccessDashboardPath("/dashboard/finance/settings", superAdminWithFinance), true);

// A tenant cannot bypass its module subscription with a central-control flag.
assert.equal(
  canAccessDashboardPath("/dashboard/finance", { ...noFinance, central_control_override: true }),
  false,
  "tenant override cannot bypass module subscriptions",
);

// The kitchen display uses the same permission pair as its orders API.
const kdsPath = "/dashboard/hospitality/kds";
assert.equal(canAccessDashboardPath(kdsPath, tenantUser(["hospitality"], ["view_hospitality_kds"])), true);
assert.equal(canAccessDashboardPath(kdsPath, tenantUser(["hospitality"], ["manage_hospitality_kds"])), true);
assert.equal(canAccessDashboardPath(kdsPath, tenantUser(["hospitality"], ["view_hospitality"])), false);
assert.equal(canAccessDashboardPath(kdsPath, tenantUser(["mailbox"], ["view_hospitality_kds"])), false);

// An explicitly selected demo lease must not inherit independent HR modules.
const exactDemo = tenantUser(
  ["inventory_control", "warehouse_management", "attendance_management", "human_resources"],
  [],
  ["Super Admin"],
  "selected",
);
for (const path of ["/dashboard/identity-cards", "/dashboard/payroll", "/dashboard/daily-reports"]) {
  assert.equal(canAccessDashboardPath(path, exactDemo), false, `${path} needs its own selected module`);
}
for (const path of ["/dashboard/inventory", "/dashboard/warehouse", "/dashboard/attendance", "/dashboard/human-resources"]) {
  assert.equal(canAccessDashboardPath(path, exactDemo), true, `${path} remains available`);
}
const legacyHr = tenantUser(["human_resources"], [], ["Super Admin"]);
for (const path of ["/dashboard/identity-cards", "/dashboard/payroll", "/dashboard/daily-reports"]) {
  assert.equal(canAccessDashboardPath(path, legacyHr), true, `${path} keeps legacy HR access`);
}

// ── Central workspace: no subscription gating, permissions still apply ──
asCentral();
assert.equal(canAccessDashboardPath("/dashboard/finance", { roles: ["Admin"], permissions: [] }), true, "central Admin is unrestricted");
assert.equal(canAccessDashboardPath("/dashboard/finance", { roles: ["Viewer"], permissions: ["view_profile"] }), false);

// ── Mailbox needs module + mail permission ─────────────────────────────
asTenant();
assert.equal(
  canAccessDashboardPath("/dashboard/mail", tenantUser(["mailbox"], ["view_mail"])),
  true,
  "mailbox module + view_mail",
);
assert.equal(canAccessDashboardPath("/dashboard/mail", noFinance), false, "mailbox module without mail permission");
assert.equal(canAccessDashboardPath("/dashboard/mail", tenantUser([], ["view_mail"])), false, "mail permission without mailbox module");

// ── Chat is its own module, independent of the mailbox ─────────────────
asTenant();
assert.equal(
  canAccessDashboardPath("/dashboard/chat", tenantUser(["chat"], ["view_chat"])),
  true,
  "chat module + view_chat",
);
assert.equal(
  canAccessDashboardPath("/dashboard/chat", tenantUser(["mailbox"], ["view_chat"])),
  false,
  "mailbox alone must not unlock chat",
);
assert.equal(
  canAccessDashboardPath("/dashboard/chat", tenantUser([], ["view_chat"])),
  false,
  "chat permission without the chat module",
);

// identity-cards and daily-reports were also unruled; their manifests now gate them.
assert.equal(canAccessDashboardPath("/dashboard/identity-cards", tenantUser([], [])), false);
assert.equal(canAccessDashboardPath("/dashboard/daily-reports", tenantUser([], [])), false);

// ── Previously hidden modules & sub-pages are wired and access-gated ───
asTenant();
assert.equal(canAccessDashboardPath("/dashboard/video-conferencing", tenantUser(["mailbox"], ["view_chat"])), false, "video conferencing needs its own module");
assert.equal(canAccessDashboardPath("/dashboard/video-conferencing", tenantUser(["video_conferencing"], ["view_chat"])), true, "video conferencing opens with module + permission");
assert.equal(canAccessDashboardPath("/dashboard/alerts", tenantUser(["mailbox"], ["view_alerts"])), false, "alerts needs alerts_center module");
assert.equal(canAccessDashboardPath("/dashboard/alerts", tenantUser(["alerts_center"], ["view_alerts"])), true, "alerts opens with module + permission");
assert.equal(canAccessDashboardPath("/dashboard/project-management/team", tenantUser(["project_management"], ["view_project_team"])), true, "PM team route opens with permission");
assert.equal(canAccessDashboardPath("/dashboard/project-management/reports", tenantUser(["project_management"], ["view_project_reports"])), true, "PM reports route opens with permission");

asCentral();
assert.equal(canAccessDashboardPath("/dashboard/video-conferencing", { roles: ["Admin"], permissions: [] }), true, "central Admin can access video conferencing");
assert.equal(canAccessDashboardPath("/dashboard/alerts", { roles: ["Admin"], permissions: [] }), true, "central Admin can access alerts");

// ── Routes no manifest describes keep the historical default ────────────
asTenant();
assert.equal(canAccessDashboardPath("/dashboard/subscription-required", noFinance), true);

console.log("module-route-access: all assertions passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
