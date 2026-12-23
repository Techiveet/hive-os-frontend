"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import DryPortInsideTab from "@/modules/logistics/DryPortInsideTab";
import LogisticsRegisterPage, { humanize, nested, text, type RegisterConfig, type Row } from "@/modules/logistics/LogisticsRegisterPage";
import { useTranslation } from "@/store/use-translation";

const NEXT: Record<string, string[]> = {
  flagged: ["first_notice", "resolved"], first_notice: ["second_notice", "resolved"], second_notice: ["declared", "resolved"], declared: ["disposed", "resolved"], disposed: [], resolved: [],
};

function AbandonedActions({ row, refresh }: { row: Row; refresh: () => Promise<void> }) {
  const { t } = useTranslation();
  const [error, setError] = React.useState("");
  const move = useMutation({
    mutationFn: (status: string) => logisticsApi.transitionAbandonedCargo(Number(row.id), { status }),
    onSuccess: async () => { setError(""); await refresh(); },
    onError: (failure) => setError(apiError(failure, t("logistics.mto.save_failed", "Could not save. Check the fields and try again."))),
  });
  return (
    <>
      {(NEXT[text(row.status)] ?? []).map((status) => (
        <Button key={status} variant="outline" size="sm" className="ml-1 min-h-11" disabled={move.isPending} onClick={() => move.mutate(status)}>{t(`logistics.mto.option.${status}`, humanize(status))}</Button>
      ))}
      {error ? <span role="alert" className="ml-2 text-xs text-destructive">{error}</span> : null}
    </>
  );
}

/** Dry port operations: gate records (in and out, with seals and weights) and abandoned-cargo cases. */
export default function LogisticsDryPortPage() {
  const { t } = useTranslation();
  const [tab, setTab] = React.useState<"gate" | "inside" | "abandoned">("gate");
  const label = (value: string) => t(`logistics.mto.option.${value}`, humanize(value));
  const write = ["update_logistics_jobs", "manage_logistics"];

  const gate: RegisterConfig = {
    queryKey: "gate-events",
    title: t("logistics.mto.dry_port.gate_title", "Dry port gate records"),
    description: t("logistics.mto.dry_port.gate_description", "Every truck and container passing the gate, with seal check and weights. A broken seal holds the movement. Outbound cargo tied to a customs case can only leave once customs has released it."),
    newLabel: t("logistics.mto.dry_port.new_gate", "Record gate movement"),
    list: () => logisticsApi.gateEvents(),
    create: (payload) => logisticsApi.createGateEvent(payload),
    update: (id, payload) => logisticsApi.updateGateEvent(id, payload),
    writePermissions: write,
    columns: [
      { key: "reference", label: t("logistics.mto.reference", "Reference") },
      { key: "occurred_at", label: t("logistics.mto.when", "When"), render: (row) => (row.occurred_at ? new Date(text(row.occurred_at)).toLocaleString() : "—") },
      { key: "direction", label: t("logistics.mto.direction", "Direction"), render: (row) => label(text(row.direction)) },
      { key: "node", label: t("logistics.mto.place", "Place"), render: (row) => nested(row, "node", "name") },
      { key: "container_number", label: t("logistics.mto.container", "Container"), render: (row) => text(row.container_number) || "—" },
      { key: "vehicle_plate", label: t("logistics.mto.plate", "Truck plate"), render: (row) => text(row.vehicle_plate) || "—" },
      { key: "seal", label: t("logistics.mto.seal", "Seal"), render: (row) => (row.seal_number ? `${text(row.seal_number)} ${row.seal_intact === false ? "⚠" : ""}` : "—") },
      { key: "net_weight_kg", label: t("logistics.mto.net_weight", "Net kg"), render: (row) => text(row.net_weight_kg) || "—" },
      { key: "job", label: t("logistics.mto.job", "Job"), render: (row) => nested(row, "job", "job_number") || "—" },
      { key: "status", label: t("logistics.mto.status", "Status"), render: (row) => <Badge variant={row.status === "held" ? "destructive" : "secondary"}>{label(text(row.status))}</Badge> },
    ],
    fields: [
      { name: "transport_node_id", label: t("logistics.mto.dry_port.gate_place", "Dry port or terminal"), type: "node", required: true },
      { name: "direction", label: t("logistics.mto.direction", "Direction"), type: "select", options: ["in", "out"], required: true },
      { name: "occurred_at", label: t("logistics.mto.when", "When"), type: "datetime" },
      { name: "container_number", label: t("logistics.mto.container", "Container"), type: "container" },
      { name: "vehicle_plate", label: t("logistics.mto.plate", "Truck plate"), maxLength: 40 },
      { name: "driver_name", label: t("logistics.mto.driver", "Driver"), maxLength: 120 },
      { name: "seal_number", label: t("logistics.mto.seal_number", "Seal number"), maxLength: 60 },
      { name: "seal_intact", label: t("logistics.mto.seal_check", "Seal check"), type: "tristate" },
      { name: "gross_weight_kg", label: t("logistics.mto.gross", "Gross weight (kg)"), type: "number", step: "0.01" },
      { name: "tare_weight_kg", label: t("logistics.mto.tare", "Tare weight (kg)"), type: "number", step: "0.01" },
      { name: "yard_location", label: t("logistics.mto.yard", "Yard location"), maxLength: 60 },
      { name: "forwarding_job_id", label: t("logistics.mto.job", "Job"), type: "job" },
      { name: "case_number", label: t("logistics.mto.case_number", "Customs case number (required to release outbound cargo)"), maxLength: 60, valueFrom: (row) => nested(row, "customs_case", "case_number") },
      { name: "status", label: t("logistics.mto.status", "Status"), type: "select", options: ["recorded", "held"], editOnly: true },
      { name: "notes", label: t("logistics.mto.notes", "Notes"), type: "textarea" },
    ],
  };

  const abandoned: RegisterConfig = {
    queryKey: "abandoned-cargo",
    title: t("logistics.mto.dry_port.abandoned_title", "Abandoned cargo"),
    description: t("logistics.mto.dry_port.abandoned_description", "Unclaimed cargo, taken in order through first notice, second notice, declaration and disposal. A case can be resolved at any point before disposal if the owner comes forward."),
    newLabel: t("logistics.mto.dry_port.new_abandoned", "Flag cargo"),
    list: () => logisticsApi.abandonedCargo(),
    create: (payload) => logisticsApi.createAbandonedCargo(payload),
    update: (id, payload) => logisticsApi.updateAbandonedCargo(id, payload),
    writePermissions: write,
    rowActions: (row, refresh) => <AbandonedActions row={row} refresh={refresh} />,
    columns: [
      { key: "reference", label: t("logistics.mto.reference", "Reference") },
      { key: "container_number", label: t("logistics.mto.container", "Container"), render: (row) => text(row.container_number) || "—" },
      { key: "description", label: t("logistics.mto.description", "Description") },
      { key: "node", label: t("logistics.mto.place", "Place"), render: (row) => nested(row, "node", "name") },
      { key: "flagged_on", label: t("logistics.mto.flagged_on", "Flagged"), render: (row) => text(row.flagged_on).slice(0, 10) },
      { key: "job", label: t("logistics.mto.job", "Job"), render: (row) => nested(row, "job", "job_number") || "—" },
      { key: "status", label: t("logistics.mto.status", "Status"), render: (row) => <Badge variant={["declared", "disposed"].includes(text(row.status)) ? "destructive" : "secondary"}>{label(text(row.status))}</Badge> },
    ],
    fields: [
      { name: "transport_node_id", label: t("logistics.mto.dry_port.gate_place", "Dry port or terminal"), type: "node", required: true },
      { name: "container_number", label: t("logistics.mto.container", "Container"), type: "container" },
      { name: "description", label: t("logistics.mto.description", "Description"), required: true, maxLength: 255, wide: true },
      { name: "forwarding_job_id", label: t("logistics.mto.job", "Job"), type: "job" },
      { name: "flagged_on", label: t("logistics.mto.flagged_on", "Flagged"), type: "date" },
      { name: "storage_days_at_flag", label: t("logistics.mto.storage_days", "Days in storage when flagged"), type: "number" },
      { name: "notes", label: t("logistics.mto.notes", "Notes"), type: "textarea" },
    ],
  };

  return (
    <div className="space-y-4">
      <div role="tablist" className="flex flex-wrap gap-2">
        <Button role="tab" aria-selected={tab === "gate"} variant={tab === "gate" ? "default" : "outline"} className="min-h-11" onClick={() => setTab("gate")}>{t("logistics.mto.dry_port.tab_gate", "Gate records")}</Button>
        <Button role="tab" aria-selected={tab === "inside"} variant={tab === "inside" ? "default" : "outline"} className="min-h-11" onClick={() => setTab("inside")}>{t("logistics.mto.dry_port.tab_inside", "Containers inside")}</Button>
        <Button role="tab" aria-selected={tab === "abandoned"} variant={tab === "abandoned" ? "default" : "outline"} className="min-h-11" onClick={() => setTab("abandoned")}>{t("logistics.mto.dry_port.tab_abandoned", "Abandoned cargo")}</Button>
      </div>
      {tab === "gate" ? <LogisticsRegisterPage key="gate" config={gate} /> : tab === "inside" ? <DryPortInsideTab /> : <LogisticsRegisterPage key="abandoned" config={abandoned} />}
    </div>
  );
}
