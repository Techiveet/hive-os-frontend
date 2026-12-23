"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { logisticsApi } from "@/modules/logistics/api";
import LogisticsRegisterPage, { humanize, text, type RegisterConfig } from "@/modules/logistics/LogisticsRegisterPage";
import { useTranslation } from "@/store/use-translation";

const STATUSES = ["active", "pending_renewal", "suspended", "revoked"] as const;

/** Licences and permits the company itself must hold, with expiry warnings. */
export default function LogisticsLicencesPage() {
  const { t } = useTranslation();
  const label = (state: string) => t(`logistics.mto.option.${state}`, humanize(state));
  const config: RegisterConfig = {
    queryKey: "licences",
    title: t("logistics.mto.licences.title", "Company licences"),
    description: t("logistics.mto.licences.description", "Operator licences, customs and broker permits and registrations, with expiry warnings so nothing lapses unnoticed."),
    newLabel: t("logistics.mto.licences.new", "New licence"),
    list: () => logisticsApi.companyLicences(),
    create: (payload) => logisticsApi.createCompanyLicence(payload),
    update: (id, payload) => logisticsApi.updateCompanyLicence(id, payload),
    writePermissions: ["manage_logistics_master_data", "manage_logistics"],
    renderSummary: (summary) => (
      <Card><CardContent className="flex flex-wrap gap-3 pt-6 text-sm">
        <Badge variant="default">{label("valid")}: {summary.valid ?? 0}</Badge>
        <Badge variant="secondary">{label("expiring")}: {summary.expiring ?? 0}</Badge>
        <Badge variant="destructive">{label("expired")}: {summary.expired ?? 0}</Badge>
        <Badge variant="outline">{label("no_expiry")}: {summary.no_expiry ?? 0}</Badge>
      </CardContent></Card>
    ),
    columns: [
      { key: "licence_type", label: t("logistics.mto.licences.type", "Licence or permit") },
      { key: "issuing_authority", label: t("logistics.mto.licences.authority", "Issued by") },
      { key: "licence_number", label: t("logistics.mto.licences.number", "Number"), render: (row) => text(row.licence_number) || "—" },
      { key: "expires_on", label: t("logistics.mto.licences.expires", "Expires"), render: (row) => text(row.expires_on).slice(0, 10) || "—" },
      { key: "expiry_state", label: t("logistics.mto.status", "Status"), render: (row) => <Badge variant={["expired", "revoked"].includes(text(row.expiry_state)) ? "destructive" : row.expiry_state === "valid" ? "default" : "secondary"}>{label(text(row.expiry_state))}</Badge> },
    ],
    fields: [
      { name: "licence_type", label: t("logistics.mto.licences.type", "Licence or permit"), required: true, maxLength: 80 },
      { name: "issuing_authority", label: t("logistics.mto.licences.authority", "Issued by"), required: true, maxLength: 160 },
      { name: "licence_number", label: t("logistics.mto.licences.number", "Number"), maxLength: 120 },
      { name: "status", label: t("logistics.mto.status", "Status"), type: "select", options: STATUSES, required: true },
      { name: "issued_on", label: t("logistics.mto.licences.issued", "Issued on"), type: "date" },
      { name: "expires_on", label: t("logistics.mto.licences.expires", "Expires"), type: "date" },
      { name: "renewal_notice_days", label: t("logistics.mto.licences.notice", "Warn this many days before expiry"), type: "number", defaultValue: "60" },
      { name: "owner_employee_id", label: t("logistics.mto.licences.owner", "Owner"), type: "employee" },
      { name: "notes", label: t("logistics.mto.notes", "Notes"), type: "textarea" },
    ],
  };
  return <LogisticsRegisterPage config={config} />;
}
