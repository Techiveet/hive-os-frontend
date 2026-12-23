"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import type { ConsolidationMember } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const STEPS = ["expected", "received", "checked", "stuffed"] as const;

/**
 * Origin freight-station tally. Staff record what actually arrived for each house job, check it
 * against the booking and mark it stuffed. A mismatch is flagged, never blocked, and the measured
 * figures can replace the booked ones so capacity and cost splits use what was really loaded.
 */
export function LogisticsConsolidationReceiving({
  consolidationId,
  consolidationStatus,
  members,
  canUpdate,
}: {
  consolidationId: number;
  consolidationStatus: string;
  members: ConsolidationMember[];
  canUpdate: boolean;
}) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const [error, setError] = React.useState("");
  const [targetStatuses, setTargetStatuses] = React.useState<Record<number, string>>({});
  const editable = canUpdate && ["draft", "building", "ready"].includes(consolidationStatus);
  const canDeconsolidate = hasAnyPermission(["deconsolidate_logistics_consolidations", "manage_logistics"]);
  const canUpdateExceptions = canUpdate && !["completed", "cancelled"].includes(consolidationStatus);
  const canApply = ["draft", "building", "ready"].includes(consolidationStatus);
  const record = useMutation({
    mutationFn: ({ memberId, payload }: { memberId: number; payload: Record<string, unknown> }) =>
      logisticsApi.recordConsolidationReceiving(consolidationId, memberId, payload),
    onSuccess: async (_, variables) => {
      setError("");
      setTargetStatuses((current) => {
        const next = { ...current };
        delete next[variables.memberId];
        return next;
      });
      await cache.invalidateQueries({ queryKey: ["logistics", "consolidation", consolidationId] });
    },
    onError: (value) =>
      setError(
        (value as { response?: { data?: { message?: string } } }).response?.data?.message ??
          t("logistics.errors.action"),
      ),
  });
  const updateException = useMutation({
    mutationFn: ({
      memberId,
      exceptionId,
      payload,
    }: {
      memberId: number;
      exceptionId: number;
      payload: Record<string, unknown>;
    }) => logisticsApi.updateConsolidationReceivingException(consolidationId, memberId, exceptionId, payload),
    onSuccess: async () => {
      setError("");
      await cache.invalidateQueries({ queryKey: ["logistics", "consolidation", consolidationId] });
    },
    onError: (value) =>
      setError(
        (value as { response?: { data?: { message?: string } } }).response?.data?.message ??
          t("logistics.errors.action"),
      ),
  });
  const updateDestinationStatus = useMutation({
    mutationFn: ({ memberId, status }: { memberId: number; status: string }) =>
      logisticsApi.updateConsolidationMember(consolidationId, memberId, { status }),
    onSuccess: async () => {
      setError("");
      await cache.invalidateQueries({ queryKey: ["logistics", "consolidation", consolidationId] });
    },
    onError: (value) =>
      setError(
        (value as { response?: { data?: { message?: string } } }).response?.data?.message ??
          t("logistics.errors.action"),
      ),
  });
  const received = members.filter((member) => member.origin && member.origin.status !== "expected").length;
  const mismatches = members.filter((member) => {
    return member.origin?.exceptions?.some((exception) => exception.status === "open") ?? false;
  }).length;

  return (
    <div className="space-y-3">
      <p className="text-sm">
        {received} / {members.length} {t("logistics.receiving.progress")}
        {mismatches > 0 ? (
          <Badge className="ml-2" variant="destructive">
            <TriangleAlert aria-hidden="true" />
            {mismatches} {t("logistics.receiving.mismatches")}
          </Badge>
        ) : null}
      </p>
      {consolidationStatus === "deconsolidating" ? (
        <DestinationHandling
          members={members}
          canUpdate={canDeconsolidate}
          busy={updateDestinationStatus.isPending}
          onAdvance={(memberId, status) => updateDestinationStatus.mutate({ memberId, status })}
        />
      ) : null}
      <div aria-live="polite">
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
      {members.map((member) => {
        const currentStatus = member.origin?.status ?? "expected";
        const currentStep = STEPS.indexOf(currentStatus);
        const nextStep = Math.min(currentStep + 1, STEPS.length - 1);
        const allowedSteps = STEPS.slice(Math.max(currentStep, 0), nextStep + 1);
        const targetStatus = targetStatuses[member.id] ?? currentStatus;
        const booked = member.booked ?? {
          packages: member.allocated_packages,
          weight_kg: member.allocated_weight_kg,
          cbm: member.allocated_cbm,
          chargeable_weight_kg: member.allocated_chargeable_weight_kg,
        };
        const bookedPieces = Number(booked.packages ?? 0);
        const missingPieces = member.origin?.received_pieces === null || member.origin?.received_pieces === undefined
          ? null
          : Math.max(0, bookedPieces - member.origin.received_pieces);
        const formKey = `${member.id}-${JSON.stringify(member.origin)}`;

        return (
        <details key={formKey} className="rounded-xl border p-3">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-semibold">
            {member.job?.job_number ?? member.house_reference ?? member.id}
            <Badge variant="secondary">{t(`logistics.receiving.step.${currentStatus}`)}</Badge>
            {member.origin?.exceptions?.map((receivingException) => (
              <Badge
                key={receivingException.id}
                variant={receivingException.status === "open" ? "destructive" : "outline"}
              >
                {t(`logistics.receiving.exception_type.${receivingException.type}`, receivingException.type)}
                {" · "}
                {t(`logistics.receiving.exception_status.${receivingException.status}`, receivingException.status)}
              </Badge>
            ))}
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label={t("logistics.receiving.booked")} value={`${formatQuantity(booked.packages)} · ${formatQuantity(booked.weight_kg)} kg · ${formatQuantity(booked.cbm)} cbm`} />
            <Metric label={t("logistics.receiving.received")} value={`${formatQuantity(member.origin?.received_pieces)} · ${formatQuantity(member.origin?.received_weight_kg)} kg · ${formatQuantity(member.origin?.received_cbm)} cbm`} />
            {missingPieces !== null ? <Metric label={t("logistics.receiving.missing")} value={`${missingPieces} ${t("logistics.receiving.pieces").toLowerCase()}`} /> : null}
            {member.origin?.inspection_history?.length ? (
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("logistics.receiving.inspection_history")}</p>
                <ul className="mt-1 space-y-1">
                  {member.origin.inspection_history.map((inspection) => (
                    <li key={inspection.id} className="font-semibold">
                      {t(`logistics.receiving.inspection_outcome_status.${inspection.outcome}`)}
                      {inspection.inspected_at ? ` · ${new Date(inspection.inspected_at).toLocaleString()}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ) : member.origin?.inspection_outcome ? (
              <Metric label={t("logistics.receiving.inspection_outcome")} value={t(`logistics.receiving.inspection_outcome_status.${member.origin.inspection_outcome}`)} />
            ) : null}
          </div>
          {member.origin?.exceptions?.map((receivingException) => (
            <div key={receivingException.id} className="mt-3 rounded-lg border p-3 text-sm">
              {receivingException.details ? <p>{receivingException.details}</p> : null}
              {receivingException.status_change_reason ? (
                <p className="mt-1 text-muted-foreground">{receivingException.status_change_reason}</p>
              ) : null}
              {receivingException.status_changed_at ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(receivingException.status_changed_at).toLocaleString()}
                </p>
              ) : null}
              {canUpdateExceptions ? (
                <ExceptionDispositionForm
                  exception={receivingException}
                  onSave={(payload) => updateException.mutate({
                    memberId: member.id,
                    exceptionId: receivingException.id,
                    payload,
                  })}
                  isPending={updateException.isPending}
                />
              ) : null}
            </div>
          ))}
          <ol className="mt-4 grid gap-2 sm:grid-cols-3">
            {STEPS.slice(1).map((step) => {
              const stageIndex = STEPS.indexOf(step);
              const completed = currentStep >= stageIndex;
              const at = step === "received" ? member.origin?.received_at
                : step === "checked" ? member.origin?.checked_at
                  : member.origin?.stuffed_at;
              const label = step === "checked" ? t("logistics.receiving.checked_at")
                : step === "stuffed" ? t("logistics.receiving.stuffed_at")
                  : t("logistics.receiving.step.received");
              return (
                <li key={step} className={`rounded-lg border p-2 text-sm ${completed ? "border-primary/40" : "text-muted-foreground"}`}>
                  <span className="font-semibold">{label}</span>
                  <span className="mt-1 block">{completed ? (at ? new Date(at).toLocaleString() : t("logistics.receiving.stage_complete")) : "—"}</span>
                </li>
              );
            })}
          </ol>
          {editable ? (
            <form
              key={formKey}
              className="mt-3 grid gap-3 md:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const value = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)));
                const applyToAllocation = data.get("apply_to_allocation");
                record.mutate({
                  memberId: member.id,
                  payload: {
                    origin_status: data.get("origin_status"),
                    received_pieces: value("received_pieces") === null ? null : Number(value("received_pieces")),
                    received_weight_kg: value("received_weight_kg"),
                    received_cbm: value("received_cbm"),
                    receiving_notes: value("receiving_notes"),
                    ...(currentStatus === "received" && targetStatus === "checked"
                      ? { inspection_outcome: data.get("inspection_outcome") }
                      : {}),
                    ...(applyToAllocation === null ? {} : { apply_to_allocation: applyToAllocation === "on" }),
                  },
                });
              }}
            >
              <Field>
                <FieldLabel htmlFor={`rcv-step-${member.id}`}>{t("logistics.fields.status")}</FieldLabel>
                <NativeSelect
                  id={`rcv-step-${member.id}`}
                  name="origin_status"
                  value={targetStatus}
                  onChange={(event) => setTargetStatuses((current) => ({ ...current, [member.id]: event.target.value }))}
                >
                  {allowedSteps.map((step) => (
                    <option key={step} value={step}>{t(`logistics.receiving.step.${step}`)}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor={`rcv-pieces-${member.id}`}>{t("logistics.receiving.pieces")}</FieldLabel>
                <Input id={`rcv-pieces-${member.id}`} name="received_pieces" type="number" min={0} step={1} defaultValue={member.origin?.received_pieces ?? ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor={`rcv-weight-${member.id}`}>{t("logistics.receiving.weight")}</FieldLabel>
                <Input id={`rcv-weight-${member.id}`} name="received_weight_kg" type="number" min={0} step="0.001" defaultValue={member.origin?.received_weight_kg ?? ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor={`rcv-cbm-${member.id}`}>{t("logistics.receiving.cbm")}</FieldLabel>
                <Input id={`rcv-cbm-${member.id}`} name="received_cbm" type="number" min={0} step="0.001" defaultValue={member.origin?.received_cbm ?? ""} />
              </Field>
              <Field className="md:col-span-3">
                <FieldLabel htmlFor={`rcv-notes-${member.id}`}>{t("logistics.receiving.notes")}</FieldLabel>
                <Input id={`rcv-notes-${member.id}`} name="receiving_notes" maxLength={4000} defaultValue={member.origin?.notes ?? ""} />
              </Field>
              {currentStatus === "received" && targetStatus === "checked" ? (
                <Field>
                  <FieldLabel htmlFor={`rcv-inspection-${member.id}`}>{t("logistics.receiving.inspection_outcome")}</FieldLabel>
                  <NativeSelect id={`rcv-inspection-${member.id}`} name="inspection_outcome" required defaultValue="">
                    <option value="">{t("logistics.receiving.choose_outcome")}</option>
                    {(["passed", "issues_found"] as const).map((value) => (
                      <option key={value} value={value}>{t(`logistics.receiving.inspection_outcome_status.${value}`)}</option>
                    ))}
                  </NativeSelect>
                </Field>
              ) : null}
              {canApply ? (
                <label className="flex items-end gap-2 pb-2 text-sm">
                  <input
                    type="checkbox"
                    name="apply_to_allocation"
                    defaultChecked={member.origin?.use_received_figures_for_allocation ?? false}
                  />
                  {t("logistics.receiving.apply")}
                </label>
              ) : null}
              <Button type="submit" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={record.isPending}>
                {t("logistics.receiving.save")}
              </Button>
            </form>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">{member.origin?.notes ?? ""}</p>
          )}
        </details>
        );
      })}
    </div>
  );
}

function DestinationHandling({
  members,
  canUpdate,
  busy,
  onAdvance,
}: {
  members: ConsolidationMember[];
  canUpdate: boolean;
  busy: boolean;
  onAdvance: (memberId: number, status: string) => void;
}) {
  const { t } = useTranslation();
  const complete = members.length > 0 && members.every((member) => ["deconsolidated", "released"].includes(member.status));

  return (
    <section className="space-y-3 rounded-xl border bg-muted/20 p-4" aria-labelledby="destination-handling-title">
      <div>
        <h3 id="destination-handling-title" className="font-semibold">{t("logistics.consolidations.destination_handling")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t("logistics.consolidations.destination_handling_description")}</p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {members.map((member) => {
          const next = member.status === "allocated"
            ? { status: "received", label: "mark_received" }
            : member.status === "received"
              ? { status: "deconsolidated", label: "mark_deconsolidated" }
              : member.status === "deconsolidated"
                ? { status: "released", label: "release_to_consignee" }
                : null;
          const final = ["deconsolidated", "released"].includes(member.status);

          return (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-3">
              <div>
                <p className="font-semibold">{member.job?.job_number ?? member.house_reference ?? member.id}</p>
                <Badge className="mt-1" variant={final ? "default" : "secondary"}>
                  {t(`logistics.consolidations.member_status.${member.status}`, member.status)}
                </Badge>
              </div>
              {canUpdate && next ? (
                <Button type="button" variant="outline" disabled={busy} onClick={() => onAdvance(member.id, next.status)}>
                  {t(`logistics.consolidations.${next.label}`)}
                </Button>
              ) : final ? (
                <span className="text-sm text-muted-foreground">{t("logistics.consolidations.final_destination_state")}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p role="status" className={complete ? "text-sm font-medium text-primary" : "text-sm text-muted-foreground"}>
        {t(complete ? "logistics.consolidations.destination_complete" : "logistics.consolidations.destination_incomplete")}
      </p>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function ExceptionDispositionForm({
  exception,
  onSave,
  isPending,
}: {
  exception: NonNullable<NonNullable<ConsolidationMember["origin"]>["exceptions"]>[number];
  onSave: (payload: Record<string, unknown>) => void;
  isPending: boolean;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = React.useState(exception.status);

  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSave({
          status: data.get("status"),
          status_change_reason: String(data.get("status_change_reason") ?? "").trim() || null,
        });
      }}
    >
      <Field>
        <FieldLabel htmlFor={`exception-status-${exception.id}`}>{t("logistics.receiving.exception_status_label")}</FieldLabel>
        <NativeSelect
          id={`exception-status-${exception.id}`}
          name="status"
          value={status}
          onChange={(event) => setStatus(event.target.value as typeof status)}
        >
          {(["open", "resolved", "waived"] as const).map((value) => (
            <option key={value} value={value}>{t(`logistics.receiving.exception_status.${value}`)}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor={`exception-reason-${exception.id}`}>
          {status === "waived"
            ? t("logistics.receiving.waiver_reason")
            : t("logistics.receiving.status_change_reason")}
        </FieldLabel>
        <Input
          id={`exception-reason-${exception.id}`}
          name="status_change_reason"
          maxLength={4000}
          required={status === "waived"}
          defaultValue={exception.status_change_reason ?? ""}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={isPending}>
        {t("logistics.receiving.save_exception")}
      </Button>
    </form>
  );
}

function formatQuantity(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const numeric = Number(value);
  return Number.isFinite(numeric)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(numeric)
    : String(value);
}
