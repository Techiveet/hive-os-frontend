"use client";

import { Badge } from "@/components/ui/badge";
import { logisticsApi } from "@/modules/logistics/api";
import LogisticsRegisterPage, { humanize, nested, text, type RegisterConfig } from "@/modules/logistics/LogisticsRegisterPage";
import { useTranslation } from "@/store/use-translation";

const TYPES = ["port_agency", "clearing_agent", "inland_transport", "rail", "terminal_warehouse", "shipping_line", "other"] as const;
const STATUSES = ["draft", "active", "suspended", "terminated"] as const;
const SERVICE_MODELS = ["owned", "chartered", "slot", "agency", "hybrid", "unknown"] as const;

/** Standing agreements with port agents, clearing agents, truckers, rail, terminals and shipping lines. */
export default function LogisticsAgreementsPage() {
  const { t } = useTranslation();
  const config: RegisterConfig = {
    queryKey: "agreements",
    title: t("logistics.mto.agreements.title", "Partner agreements"),
    description: t("logistics.mto.agreements.description", "The outsourced partners the operation relies on: port agents, clearing agents, inland transport, rail, terminals and shipping lines, with their terms and validity."),
    newLabel: t("logistics.mto.agreements.new", "New agreement"),
    list: () => logisticsApi.partnerAgreements(),
    create: (payload) => logisticsApi.createPartnerAgreement(payload),
    update: (id, payload) => logisticsApi.updatePartnerAgreement(id, payload),
    writePermissions: ["manage_logistics_master_data", "manage_logistics"],
    columns: [
      { key: "code", label: t("logistics.mto.code", "Code") },
      { key: "title", label: t("logistics.mto.agreements.agreement", "Agreement") },
      { key: "agreement_type", label: t("logistics.mto.type", "Type"), render: (row) => t(`logistics.mto.option.${text(row.agreement_type)}`, humanize(text(row.agreement_type))) },
      { key: "partner", label: t("logistics.mto.agreements.partner", "Partner"), render: (row) => nested(row, "supplier", "name") || "—" },
      { key: "scope", label: t("logistics.mto.agreements.scope", "Place / corridor"), render: (row) => nested(row, "node", "name") || text(row.corridor) || "—" },
      { key: "service_model", label: t("logistics.mto.agreements.service_model", "Service model"), render: (row) => (row.service_model ? t(`logistics.mto.option.${text(row.service_model)}`, humanize(text(row.service_model))) : "—") },
      { key: "period", label: t("logistics.mto.period", "Valid"), render: (row) => `${text(row.starts_on).slice(0, 10) || "…"} → ${text(row.ends_on).slice(0, 10) || "…"}` },
      { key: "effective_status", label: t("logistics.mto.status", "Status"), render: (row) => <Badge variant={row.effective_status === "active" ? "default" : "secondary"}>{t(`logistics.mto.option.${text(row.effective_status)}`, humanize(text(row.effective_status)))}</Badge> },
    ],
    fields: [
      { name: "code", label: t("logistics.mto.code", "Code"), required: true, maxLength: 40 },
      { name: "title", label: t("logistics.mto.agreements.agreement", "Agreement"), required: true, maxLength: 160 },
      { name: "agreement_type", label: t("logistics.mto.type", "Type"), type: "select", options: TYPES, required: true },
      { name: "status", label: t("logistics.mto.status", "Status"), type: "select", options: STATUSES, required: true },
      { name: "supplier_id", label: t("logistics.mto.agreements.partner", "Partner"), type: "supplier" },
      { name: "transport_node_id", label: t("logistics.mto.agreements.place", "Place (port, terminal, dry port)"), type: "node" },
      { name: "corridor", label: t("logistics.mto.agreements.corridor", "Corridor"), maxLength: 120 },
      { name: "service_model", label: t("logistics.mto.agreements.service_model_help", "Service model (shipping lines: owned, chartered, slot, agency, hybrid)"), type: "select", options: SERVICE_MODELS },
      { name: "starts_on", label: t("logistics.mto.starts_on", "Starts"), type: "date" },
      { name: "ends_on", label: t("logistics.mto.ends_on", "Ends"), type: "date" },
      { name: "rate_terms", label: t("logistics.mto.agreements.rate_terms", "Rates and commercial terms"), type: "textarea" },
      { name: "sla_terms", label: t("logistics.mto.agreements.sla_terms", "Service levels (SLA)"), type: "textarea" },
      { name: "notes", label: t("logistics.mto.notes", "Notes"), type: "textarea" },
    ],
  };
  return <LogisticsRegisterPage config={config} />;
}
