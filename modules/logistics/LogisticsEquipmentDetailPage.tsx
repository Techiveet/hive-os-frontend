"use client";

import Link from "next/link";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Box,
  History,
  Image as ImageIcon,
  Link2,
  Scale,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { toUtcTimestamp } from "@/modules/logistics/constants";
import type {
  Equipment,
  EquipmentAssignment,
  EquipmentFreeTimeRule,
} from "@/modules/logistics/types";
import { LogisticsReeferPanel } from "@/modules/logistics/LogisticsReeferPanel";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import { useTranslation } from "@/store/use-translation";

const STARTING_EVENT_TYPES = [
  "empty_released",
  "empty_picked_up",
  "stuffing_started",
  "gate_in",
  "loaded",
  "damage_detected",
  "corrected",
];

const EVENT_TRIGGERED_FREE_TIME_STARTS = [
  "discharged",
  "available",
  "gate_out",
  "pickup",
];

function formatEquipmentSpec(value: string | null | undefined, unit: string) {
  if (value === null || value === undefined || value === "") return "—";
  const numericValue = Number(value);
  const formattedValue = Number.isFinite(numericValue)
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(
        numericValue,
      )
    : value;
  return `${formattedValue} ${unit}`;
}

export default function LogisticsEquipmentDetailPage({
  equipmentId,
}: {
  equipmentId: string;
}) {
  const id = Number(equipmentId);
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canAssign = hasAnyPermission([
    "assign_logistics_equipment",
    "manage_logistics",
  ]);
  const canEvent = hasAnyPermission([
    "manage_logistics_equipment_events",
    "manage_logistics",
  ]);
  const canUpdate = hasAnyPermission([
    "update_logistics_equipment",
    "manage_logistics",
  ]);
  const canOverrideFreeTime = hasAnyPermission([
    "override_logistics_free_time",
    "manage_logistics",
  ]);
  const [notice, setNotice] = React.useState("");
  const [error, setError] = React.useState("");
  const query = useQuery({
    queryKey: ["logistics", "equipment", id],
    queryFn: () =>
      logisticsApi
        .equipmentItem(id)
        .then((response) => response.data.data as Equipment),
    enabled: Number.isInteger(id),
  });
  const freeTimeRules = useQuery({
    queryKey: ["logistics", "equipment-free-time-rules"],
    queryFn: () =>
      logisticsApi
        .equipmentFreeTimeRules()
        .then(
          (response) =>
            (response.data.data?.data ?? []) as EquipmentFreeTimeRule[],
        ),
    enabled: canOverrideFreeTime,
  });
  const refresh = async (message: string) => {
    await cache.invalidateQueries({ queryKey: ["logistics", "equipment", id] });
    setError("");
    setNotice(message);
  };
  const message = (value: unknown) => {
    const data = (
      value as {
        response?: { data?: { message?: string; errors?: Record<string, string[] | string> } };
      }
    ).response?.data;
    const firstError = data?.errors
      ? Object.values(data.errors)
          .flatMap((item) => (Array.isArray(item) ? item : [item]))
          .find((item) => item.trim() !== "")
      : undefined;
    return firstError || data?.message || t("logistics.errors.action");
  };
  const assign = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      logisticsApi.assignEquipment(id, payload),
    onSuccess: () => refresh(t("logistics.messages.equipment_assigned")),
    onError: (value) => setError(message(value)),
  });
  const eventMutation = useMutation({
    mutationFn: ({
      assignment,
      payload,
    }: {
      assignment: number;
      payload: Record<string, unknown>;
    }) => {
      const photo = payload.damage_photo;
      const fields = Object.fromEntries(Object.entries(payload).filter(([key]) => key !== "damage_photo"));
      if (photo instanceof File && photo.size > 0) {
        const body = new FormData();
        Object.entries(fields).forEach(([key, value]) => {
          if (value !== null && value !== undefined && value !== "") body.append(key, String(value));
        });
        body.append("damage_photo", photo);
        return logisticsApi.recordEquipmentEvent(assignment, body);
      }
      return logisticsApi.recordEquipmentEvent(assignment, fields);
    },
    onSuccess: () => refresh(t("logistics.messages.event_recorded")),
    onError: (value) => setError(message(value)),
  });
  const sealMutation = useMutation({
    mutationFn: ({
      assignment,
      payload,
    }: {
      assignment: number;
      payload: Record<string, unknown>;
    }) => logisticsApi.recordEquipmentSeal(assignment, payload),
    onSuccess: () => refresh(t("logistics.messages.seal_recorded")),
    onError: (value) => setError(message(value)),
  });
  const vgmMutation = useMutation({
    mutationFn: ({
      assignment,
      payload,
    }: {
      assignment: number;
      payload: Record<string, unknown>;
    }) => logisticsApi.recordEquipmentVgm(assignment, payload),
    onSuccess: () => refresh(t("logistics.messages.vgm_recorded")),
    onError: (value) => setError(message(value)),
  });
  const ownershipMutation = useMutation({
    mutationFn: (ownership_type: string) =>
      logisticsApi.updateEquipment(id, { ownership_type }),
    onSuccess: () => refresh(t("logistics.messages.ownership_updated")),
    onError: (value) => setError(message(value)),
  });
  const freeTimeMutation = useMutation({
    mutationFn: ({
      assignment,
      payload,
    }: {
      assignment: number;
      payload: Record<string, unknown>;
    }) => logisticsApi.applyEquipmentFreeTime(assignment, payload),
    onSuccess: () => refresh(t("logistics.messages.free_time_applied")),
    onError: (value) => setError(message(value)),
  });
  const equipment = query.data;
  if (query.isLoading)
    return (
      <p role="status" className="flex items-center gap-2">
        <Spinner />
        {t("logistics.loading")}
      </p>
    );
  if (query.isError || !equipment)
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("logistics.errors.load_title")}</AlertTitle>
        <AlertDescription>{t("logistics.errors.equipment")}</AlertDescription>
      </Alert>
    );
  const activeAssignments = (equipment.assignments ?? []).filter(
    (assignment) =>
      assignment.status !== "empty_returned" &&
      assignment.job?.status !== "closed" &&
      assignment.job?.status !== "cancelled",
  );
  return (
    <main className="space-y-6">
      <header>
        <Link
          href="/dashboard/logistics/equipment"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft aria-hidden="true" />
          {t("logistics.actions.back_equipment")}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-3xl font-black tracking-tight">
            {equipment.identification_number}
          </h1>
          <Badge variant={equipment.is_iso_standard ? "default" : "outline"}>
            {equipment.is_iso_standard
              ? t("logistics.equipment.valid_iso")
              : t("logistics.equipment.non_iso")}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {equipment.type?.name ?? "—"} ·{" "}
          {equipment.owner?.name ?? t("logistics.optional.none")}
        </p>
        <div className="mt-3 max-w-xs">
          <label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="equipment-ownership-edit">
            {t("logistics.equipment.ownership")}
          </label>
          <NativeSelect
            id="equipment-ownership-edit"
            value={equipment.ownership_type ?? "carrier_owned"}
            disabled={!canEvent || ownershipMutation.isPending}
            onChange={(event) => ownershipMutation.mutate(event.target.value)}
          >
            {["carrier_owned", "leased", "shipper_owned", "company_owned"].map((value) => (
              <option key={value} value={value}>{t(`logistics.ownership.${value}`)}</option>
            ))}
          </NativeSelect>
        </div>
      </header>
      <div aria-live="polite">
        {notice ? (
          <Alert>
            <AlertTitle>{notice}</AlertTitle>
          </Alert>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>{t("logistics.errors.action_title")}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      {equipment.type ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.equipment.specifications", "Container specifications")}</CardTitle>
            <CardDescription>
              {equipment.type.code} · {equipment.type.name}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.fields.length_feet", "Length")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {formatEquipmentSpec(equipment.type.length_feet, "ft")}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.fields.max_gross_weight", "Max gross")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {formatEquipmentSpec(equipment.type.max_gross_weight_kg, "kg")}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.fields.tare_weight", "Tare")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {formatEquipmentSpec(equipment.type.tare_weight_kg, "kg")}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.fields.capacity_cbm", "Capacity (CBM)")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {formatEquipmentSpec(equipment.type.capacity_cbm, "CBM")}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : null}
      {canAssign ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 aria-hidden="true" />
              {activeAssignments.length
                ? t("logistics.equipment.currently_assigned", "Currently assigned")
                : t("logistics.actions.assign_equipment")}
            </CardTitle>
            <CardDescription>
              {activeAssignments.length
                ? t(
                    "logistics.equipment.assignment_locked_hint",
                    "This equipment can be assigned to another job after it is returned empty, or its current job is closed or cancelled.",
                  )
                : t("logistics.equipment.journeys")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activeAssignments.length ? (
              <div className="space-y-3">
                {activeAssignments.map((assignment) => (
                  <div key={assignment.id} className="rounded-lg border p-4">
                    <dl className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <dt className="text-xs uppercase text-muted-foreground">
                          {t("logistics.fields.job", "Job")}
                        </dt>
                        <dd className="mt-1 font-semibold">
                          {assignment.job?.job_number ?? `#${assignment.forwarding_job_id}`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase text-muted-foreground">
                          {t("logistics.fields.current_node", "Current node")}
                        </dt>
                        <dd className="mt-1 font-semibold">
                          {assignment.current_node
                            ? [assignment.current_node.code, assignment.current_node.name]
                                .filter(Boolean)
                                .join(" — ")
                            : t("logistics.optional.none", "Not set")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase text-muted-foreground">
                          {t("logistics.fields.status", "Status")}
                        </dt>
                        <dd className="mt-1">
                          <Badge variant="secondary">
                            {t(
                              `logistics.status.${assignment.status}`,
                              assignment.status.replaceAll("_", " "),
                            )}
                          </Badge>
                        </dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            ) : (
              <form
                className="grid gap-4 md:grid-cols-[1fr_1fr_auto]"
                onSubmit={(formEvent) => {
                  formEvent.preventDefault();
                  const data = new FormData(formEvent.currentTarget);
                  assign.mutate({
                    forwarding_job_id: Number(data.get("forwarding_job_id")),
                    current_node_id: data.get("current_node_id")
                      ? Number(data.get("current_node_id"))
                      : null,
                    status: "assigned",
                  });
                }}
              >
                <Field>
                  <FieldLabel htmlFor="assignment-job">
                    {t("logistics.fields.job")}
                  </FieldLabel>
                  <RecordPicker
                    id="assignment-job"
                    name="forwarding_job_id"
                    type="jobs"
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="assignment-node">
                    {t("logistics.fields.current_node")}
                  </FieldLabel>
                  <RecordPicker
                    id="assignment-node"
                    name="current_node_id"
                    type="nodes"
                    emptyLabel={t("logistics.optional.none")}
                  />
                </Field>
                <Button
                  className="min-h-11 self-end"
                  type="submit"
                  disabled={assign.isPending}
                >
                  {t("logistics.actions.assign_equipment")}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}
      <section aria-labelledby="journeys-heading">
        <h2 id="journeys-heading" className="text-xl font-bold">
          {t("logistics.equipment.journeys")}
        </h2>
        {equipment.assignments?.length ? (
          <div className="mt-4 space-y-5">
            {equipment.assignments.map((assignment) => (
              <AssignmentCard
                key={assignment.id}
                assignment={assignment}
                canEvent={canEvent}
                canUpdate={canUpdate}
                canOverrideFreeTime={canOverrideFreeTime}
                freeTimeRules={(freeTimeRules.data ?? []).filter(
                  (rule) =>
                    rule.is_active !== false ||
                    rule.id === assignment.free_time_rule_id,
                )}
                t={t}
                onEvent={(payload) =>
                  eventMutation.mutate({ assignment: assignment.id, payload })
                }
                onSeal={(payload) =>
                  sealMutation.mutate({ assignment: assignment.id, payload })
                }
                onVgm={(payload) =>
                  vgmMutation.mutate({ assignment: assignment.id, payload })
                }
                onFreeTime={(payload) =>
                  freeTimeMutation.mutate({
                    assignment: assignment.id,
                    payload,
                  })
                }
                pending={
                  eventMutation.isPending ||
                  sealMutation.isPending ||
                  vgmMutation.isPending ||
                  freeTimeMutation.isPending
                }
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            {t("logistics.empty.assignments")}
          </p>
        )}
      </section>
    </main>
  );
}

function AssignmentCard({
  assignment,
  canEvent,
  canUpdate,
  canOverrideFreeTime,
  freeTimeRules,
  t,
  onEvent,
  onSeal,
  onVgm,
  onFreeTime,
  pending,
}: {
  assignment: EquipmentAssignment;
  canEvent: boolean;
  canUpdate: boolean;
  canOverrideFreeTime: boolean;
  freeTimeRules: EquipmentFreeTimeRule[];
  t: (key: string, fallback?: string) => string;
  onEvent: (payload: Record<string, unknown>) => void;
  onSeal: (payload: Record<string, unknown>) => void;
  onVgm: (payload: Record<string, unknown>) => void;
  onFreeTime: (payload: Record<string, unknown>) => void;
  pending: boolean;
}) {
  const allowedEventTypes = assignment.allowed_event_types?.length
    ? assignment.allowed_event_types
    : STARTING_EVENT_TYPES;
  const [eventType, setEventType] = React.useState(allowedEventTypes[0]);
  React.useEffect(() => {
    if (!allowedEventTypes.includes(eventType)) {
      setEventType(allowedEventTypes[0]);
    }
  }, [allowedEventTypes, eventType]);
  const [selectedFreeTimeRuleId, setSelectedFreeTimeRuleId] = React.useState(
    String(assignment.free_time_rule_id ?? ""),
  );
  const [showFreeTimeEditor, setShowFreeTimeEditor] = React.useState(false);
  const [confirmFreeTimeOpen, setConfirmFreeTimeOpen] = React.useState(false);
  const [pendingFreeTimePayload, setPendingFreeTimePayload] =
    React.useState<Record<string, unknown> | null>(null);
  React.useEffect(() => {
    setSelectedFreeTimeRuleId(String(assignment.free_time_rule_id ?? ""));
  }, [assignment.free_time_rule_id]);
  const hasFreeTimeRule = assignment.free_time_rule_id !== null
    && assignment.free_time_rule_id !== undefined;
  const attachedRule = assignment.free_time_rule
    ?? freeTimeRules.find((rule) => rule.id === assignment.free_time_rule_id)
    ?? null;
  const selectedRule = freeTimeRules.find(
    (rule) => rule.id === Number(selectedFreeTimeRuleId),
  ) ?? attachedRule;
  const selectedStartEvent = selectedRule?.start_event ?? null;
  const isEventTriggeredRule = selectedStartEvent !== null
    && EVENT_TRIGGERED_FREE_TIME_STARTS.includes(selectedStartEvent);
  const startTriggerEventType = selectedStartEvent === "pickup"
    ? "empty_picked_up"
    : selectedStartEvent;
  const hasRecordedStartTrigger = Boolean(startTriggerEventType)
    && assignment.events?.some((item) =>
      item.event_type === startTriggerEventType
      && (!item.time_kind || item.time_kind === "actual"),
    );
  const showManualStartDate = selectedRule !== null
    && (!isEventTriggeredRule || (hasRecordedStartTrigger && !assignment.free_time_start_at));
  const demurrageTiers = (assignment.rate_tiers ?? []).filter(
    (tier) => tier.charge_type === "demurrage",
  );
  const demurrageRate = demurrageTiers.length
    ? demurrageTiers.map((tier) =>
        `${tier.from_day}${tier.to_day === null ? "+" : `-${tier.to_day}`}: ${tier.daily_rate}/day`,
      ).join(" · ")
    : attachedRule?.demurrage_daily_rate != null
      ? `${attachedRule.demurrage_daily_rate}/day`
      : t("logistics.free_time_rules.rate_not_set", "Not specified");
  const startEventLabel = attachedRule?.start_event
    ? t(
        `logistics.free_time_rules.start.${attachedRule.start_event}`,
        attachedRule.start_event.replaceAll("_", " "),
      )
    : t("logistics.free_time_rules.configured_event", "configured trigger");
  const openPhoto = async () => {
    const response = await logisticsApi.equipmentDamagePhoto(assignment.id);
    const url = URL.createObjectURL(response.data as Blob);
    window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const submit = (
    event: React.FormEvent<HTMLFormElement>,
    callback: (payload: Record<string, unknown>) => void,
  ) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    callback(Object.fromEntries(data.entries()));
  };
  const submitFreeTime = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (typeof payload.start_at === "string" && payload.start_at !== "") {
      const startAt = toUtcTimestamp(payload.start_at);
      if (startAt === null) {
        delete payload.start_at;
      } else {
        payload.start_at = startAt;
      }
    } else {
      delete payload.start_at;
    }
    if (hasFreeTimeRule) {
      setPendingFreeTimePayload(payload);
      setConfirmFreeTimeOpen(true);
      return;
    }

    onFreeTime(payload);
  };
  const confirmFreeTimeChange = () => {
    if (!pendingFreeTimePayload) {
      return;
    }

    onFreeTime(pendingFreeTimePayload);
    setPendingFreeTimePayload(null);
    setConfirmFreeTimeOpen(false);
    setShowFreeTimeEditor(false);
  };
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>
              {assignment.job ? (
                <Link
                  href={`/dashboard/logistics/jobs/${assignment.job.id}`}
                  className="font-mono text-primary hover:underline"
                >
                  {assignment.job.job_number}
                </Link>
              ) : (
                t("logistics.fields.job")
              )}
            </CardTitle>
            <CardDescription>
              {assignment.current_node?.name ?? "—"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {assignment.is_overweight ? (
              <Badge variant="destructive">
                <TriangleAlert aria-hidden="true" />
                {t("logistics.equipment.overweight_by")} {assignment.overweight_kg} kg
              </Badge>
            ) : null}
            {assignment.damage_file_entry_id ? (
              <Button type="button" size="sm" variant="outline" onClick={openPhoto}>
                <ImageIcon aria-hidden="true" />
                {t("logistics.equipment.view_damage_photo")}
              </Button>
            ) : null}
            <Badge>
              {t(
                `logistics.status.${assignment.status}`,
                assignment.status.replaceAll("_", " "),
              )}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-3 sm:grid-cols-4">
          <div>
            <dt className="text-xs uppercase text-muted-foreground">
              {t("logistics.fields.free_time_end")}
            </dt>
            <dd className="font-semibold">
              {assignment.free_time_end_at
                ? new Date(assignment.free_time_end_at).toLocaleString()
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted-foreground">
              {t("logistics.fields.exposure_days")}
            </dt>
            <dd className="font-semibold">
              {assignment.free_time.overdue_days}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted-foreground">
              {t("logistics.fields.total_exposure")}
            </dt>
            <dd className="font-semibold">
              {assignment.free_time.total_exposure === null
                ? "—"
                : `${assignment.free_time.currency ?? ""} ${assignment.free_time.total_exposure}`}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-muted-foreground">
              {t("logistics.fields.current_node")}
            </dt>
            <dd className="font-semibold">
              {assignment.current_node?.name ?? "—"}
            </dd>
          </div>
        </dl>
        {assignment.free_time.separate_clocks ? (
          <dl className="grid gap-3 rounded-xl border p-3 sm:grid-cols-4">
            <div>
              <dt className="text-xs uppercase text-muted-foreground">{t("logistics.equipment.demurrage_days")}</dt>
              <dd className="font-semibold">{assignment.free_time.demurrage_overdue_days ?? 0}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-muted-foreground">{t("logistics.equipment.detention_free_end")}</dt>
              <dd className="font-semibold">{assignment.free_time.detention_free_end_at ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-muted-foreground">{t("logistics.equipment.detention_days")}</dt>
              <dd className="font-semibold">{assignment.free_time.detention_overdue_days ?? 0}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-muted-foreground">{t("logistics.equipment.detention_exposure")}</dt>
              <dd className="font-semibold">
                {assignment.free_time.detention_exposure === null
                  ? "—"
                  : `${assignment.free_time.currency ?? ""} ${assignment.free_time.detention_exposure}`}
              </dd>
            </div>
          </dl>
        ) : null}
        <LogisticsReeferPanel assignment={assignment} canUpdate={canEvent} />
        {hasFreeTimeRule ? (
          <section className="space-y-3 rounded-xl border p-4" aria-labelledby={`free-time-summary-${assignment.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 id={`free-time-summary-${assignment.id}`} className="font-bold">
                  {t("logistics.free_time_rules.applied_rule", "Applied free-time rule")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    "logistics.free_time_rules.application_source_unknown",
                    "A rule is attached to this assignment. The application source is not recorded.",
                  )}
                </p>
              </div>
              <Badge variant="secondary">
                {t("logistics.free_time_rules.rule_attached", "Rule attached")}
              </Badge>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.free_time_rules.name", "Rule")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {attachedRule?.name ?? `#${assignment.free_time_rule_id}`}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.fields.free_days", "Free days")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {assignment.free_days_snapshot ?? attachedRule?.free_days ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.free_time_rules.demurrage_rate", "Daily demurrage rate")}
                </dt>
                <dd className="mt-1 font-semibold">{demurrageRate}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.free_time_rules.currency", "Currency")}
                </dt>
                <dd className="mt-1 font-semibold">
                  {attachedRule?.currency ?? assignment.free_time.currency ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">
                  {t("logistics.free_time_rules.start_event", "Clock-start event")}
                </dt>
                <dd className="mt-1 font-semibold">{startEventLabel}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground">
              {assignment.free_time_start_at ? (
                <>
                  {t("logistics.free_time_rules.clock_started", "Clock started")}:{" "}
                  {new Date(assignment.free_time_start_at).toLocaleString()}
                </>
              ) : (
                <>
                  {t(
                    "logistics.free_time_rules.clock_waiting_prefix",
                    "The free-time clock has not started. It starts only when an actual",
                  )}{" "}
                  <strong className="font-semibold text-foreground">{startEventLabel}</strong>{" "}
                  {t("logistics.free_time_rules.clock_waiting_suffix", "event is recorded.")}
                </>
              )}
            </p>
            {canOverrideFreeTime && !showFreeTimeEditor ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSelectedFreeTimeRuleId(String(assignment.free_time_rule_id));
                  setShowFreeTimeEditor(true);
                }}
              >
                {t(
                  "logistics.free_time_rules.change_or_manually_apply",
                  "Change / manually apply rule",
                )}
              </Button>
            ) : null}
          </section>
        ) : null}
        <div className="grid gap-4 xl:grid-cols-4">
          {canEvent ? (
            <form
              className="rounded-xl border p-4"
              onSubmit={(event) =>
                submit(event, (payload) =>
                  onEvent({
                    ...payload,
                    event_at: toUtcTimestamp(String(payload.event_at ?? "")),
                  }),
                )
              }
            >
              <h3 className="flex items-center gap-2 font-bold">
                <History aria-hidden="true" />
                {t("logistics.actions.record_event")}
              </h3>
              <Field className="mt-3">
                <FieldLabel htmlFor={`event-${assignment.id}`}>
                  {t("logistics.fields.event")}
                </FieldLabel>
                <NativeSelect
                  id={`event-${assignment.id}`}
                  name="event_type"
                  value={eventType}
                  onChange={(event) => setEventType(event.target.value)}
                  required
                >
                  {allowedEventTypes.map((value) => (
                    <option key={value} value={value}>
                      {t(
                        `logistics.status.${value}`,
                        value.replaceAll("_", " "),
                      )}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field className="mt-3">
                <FieldLabel htmlFor={`event-time-${assignment.id}`}>
                  {t("logistics.fields.event_time")}
                </FieldLabel>
                <Input
                  id={`event-time-${assignment.id}`}
                  name="event_at"
                  type="datetime-local"
                  required
                />
              </Field>
              <Field className="mt-3">
                <FieldLabel htmlFor={`event-leg-${assignment.id}`}>
                  {t("logistics.fields.transport_leg")}
                </FieldLabel>
                <NativeSelect
                  id={`event-leg-${assignment.id}`}
                  name="transport_leg_id"
                >
                  <option value="">{t("logistics.optional.none")}</option>
                  {assignment.job_legs?.map((leg) => (
                    <option key={leg.id} value={leg.id}>
                      {`${leg.sequence}. ${leg.origin_node?.name ?? "—"} → ${leg.destination_node?.name ?? "—"}`}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field className="mt-3">
                <FieldLabel htmlFor={`event-node-${assignment.id}`}>
                  {t("logistics.fields.current_node")}
                </FieldLabel>
                <RecordPicker
                  id={`event-node-${assignment.id}`}
                  name="transport_node_id"
                  type="nodes"
                  emptyLabel={t("logistics.optional.none")}
                />
              </Field>
              {eventType === "damage_detected" ? (
                <>
                  <Field className="mt-3">
                    <FieldLabel htmlFor={`damage-severity-${assignment.id}`}>
                      {t("logistics.fields.damage_severity")}
                    </FieldLabel>
                    <NativeSelect
                      id={`damage-severity-${assignment.id}`}
                      name="damage_severity"
                      required
                    >
                      {["minor", "moderate", "severe", "total_loss"].map(
                        (value) => (
                          <option key={value} value={value}>
                            {t(`logistics.damage.${value}`)}
                          </option>
                        ),
                      )}
                    </NativeSelect>
                  </Field>
                  <Field className="mt-3">
                    <FieldLabel htmlFor={`damage-notes-${assignment.id}`}>
                      {t("logistics.fields.damage_notes")}
                    </FieldLabel>
                    <Input
                      id={`damage-notes-${assignment.id}`}
                      name="damage_notes"
                      required
                    />
                  </Field>
                  <Field className="mt-3">
                    <FieldLabel htmlFor={`damage-photo-${assignment.id}`}>
                      {t("logistics.fields.damage_photo")}
                    </FieldLabel>
                    <Input
                      id={`damage-photo-${assignment.id}`}
                      name="damage_photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                    />
                  </Field>
                </>
              ) : null}
              <input type="hidden" name="time_kind" value="actual" />
              <input type="hidden" name="source" value="manual" />
              <Button className="mt-3 min-h-11 w-full" disabled={pending}>
                {t("logistics.actions.record_event")}
              </Button>
            </form>
          ) : null}
          {canUpdate ? (
            <form
              className="rounded-xl border p-4"
              onSubmit={(event) => submit(event, onSeal)}
            >
              <h3 className="flex items-center gap-2 font-bold">
                <ShieldCheck aria-hidden="true" />
                {t("logistics.actions.add_seal")}
              </h3>
              <Field className="mt-3">
                <FieldLabel htmlFor={`seal-${assignment.id}`}>
                  {t("logistics.fields.seal_number")}
                </FieldLabel>
                <Input
                  id={`seal-${assignment.id}`}
                  name="seal_number"
                  required
                />
              </Field>
              <Field className="mt-3">
                <FieldLabel htmlFor={`seal-type-${assignment.id}`}>
                  {t("logistics.fields.seal_type")}
                </FieldLabel>
                <NativeSelect
                  id={`seal-type-${assignment.id}`}
                  name="seal_type"
                >
                  <option value="primary">
                    {t("logistics.seal_type.primary")}
                  </option>
                  <option value="carrier">
                    {t("logistics.seal_type.carrier")}
                  </option>
                  <option value="customs">
                    {t("logistics.seal_type.customs")}
                  </option>
                  <option value="additional">
                    {t("logistics.seal_type.additional")}
                  </option>
                </NativeSelect>
              </Field>
              <input
                type="hidden"
                name="applied_at"
                value={new Date().toISOString()}
              />
              <Button
                className="mt-3 min-h-11 w-full"
                variant="outline"
                disabled={pending}
              >
                {t("logistics.actions.add_seal")}
              </Button>
            </form>
          ) : null}
          {canUpdate ? (
            <form
              className="rounded-xl border p-4"
              onSubmit={(event) => submit(event, onVgm)}
            >
              <h3 className="flex items-center gap-2 font-bold">
                <Scale aria-hidden="true" />
                {t("logistics.actions.record_vgm")}
              </h3>
              <Field className="mt-3">
                <FieldLabel htmlFor={`vgm-${assignment.id}`}>
                  {t("logistics.fields.vgm_weight")}
                </FieldLabel>
                <Input
                  id={`vgm-${assignment.id}`}
                  name="weight_kg"
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                />
              </Field>
              <Field className="mt-3">
                <FieldLabel htmlFor={`vgm-method-${assignment.id}`}>
                  {t("logistics.fields.vgm_method")}
                </FieldLabel>
                <NativeSelect id={`vgm-method-${assignment.id}`} name="method">
                  <option value="method_1">
                    {t("logistics.vgm_method.method_1")}
                  </option>
                  <option value="method_2">
                    {t("logistics.vgm_method.method_2")}
                  </option>
                </NativeSelect>
              </Field>
              <Field className="mt-3">
                <FieldLabel htmlFor={`vgm-status-${assignment.id}`}>
                  {t("logistics.fields.vgm_status")}
                </FieldLabel>
                <NativeSelect id={`vgm-status-${assignment.id}`} name="status" defaultValue="verified">
                  <option value="verified">{t("logistics.vgm_status.verified")}</option>
                  <option value="draft">{t("logistics.vgm_status.draft")}</option>
                  <option value="rejected">{t("logistics.vgm_status.rejected")}</option>
                </NativeSelect>
              </Field>
              <input type="hidden" name="source" value="manual" />
              <Button
                className="mt-3 min-h-11 w-full"
                variant="outline"
                disabled={pending}
              >
                {t("logistics.actions.record_vgm")}
              </Button>
            </form>
          ) : null}
          {canOverrideFreeTime && (!hasFreeTimeRule || showFreeTimeEditor) ? (
            <form
              className="rounded-xl border p-4"
              onSubmit={submitFreeTime}
            >
              <h3 className="flex items-center gap-2 font-bold">
                <Box aria-hidden="true" />
                {hasFreeTimeRule
                  ? t(
                      "logistics.free_time_rules.change_or_manually_apply",
                      "Change / manually apply rule",
                    )
                  : t("logistics.actions.apply_free_time")}
              </h3>
              <Field className="mt-3">
                <FieldLabel htmlFor={`free-rule-${assignment.id}`}>
                  {t("logistics.fields.free_time_rule")}
                </FieldLabel>
                <NativeSelect
                  id={`free-rule-${assignment.id}`}
                  name="free_time_rule_id"
                  required
                  value={selectedFreeTimeRuleId}
                  onChange={(event) =>
                    setSelectedFreeTimeRuleId(event.target.value)
                  }
                >
                  <option value="">{t("common.select")}</option>
                  {assignment.free_time_rule &&
                  !freeTimeRules.some(
                    (rule) => rule.id === assignment.free_time_rule_id,
                  ) ? (
                    <option
                      value={assignment.free_time_rule.id}
                      key={assignment.free_time_rule.id}
                    >
                      {assignment.free_time_rule.name} ·{" "}
                      {assignment.free_days_snapshot ??
                        assignment.free_time_rule.free_days}{" "}
                      {t("logistics.fields.free_days")}
                    </option>
                  ) : null}
                  {freeTimeRules.map((rule) => {
                    const freeDays =
                      rule.id === assignment.free_time_rule_id &&
                      assignment.free_days_snapshot !== null &&
                      assignment.free_days_snapshot !== undefined
                        ? assignment.free_days_snapshot
                        : rule.free_days;
                    return (
                      <option key={rule.id} value={rule.id}>
                        {rule.name} · {freeDays}{" "}
                        {t("logistics.fields.free_days")}
                      </option>
                    );
                  })}
                </NativeSelect>
              </Field>
              {showManualStartDate ? (
                <Field className="mt-3">
                  <FieldLabel htmlFor={`free-start-${assignment.id}`}>
                    {t("logistics.fields.free_time_start")}
                  </FieldLabel>
                  <Input
                    id={`free-start-${assignment.id}`}
                    name="start_at"
                    type="datetime-local"
                    required={!isEventTriggeredRule}
                  />
                </Field>
              ) : null}
              {selectedRule && isEventTriggeredRule && !assignment.free_time_start_at ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {hasRecordedStartTrigger
                    ? t(
                        "logistics.free_time_rules.clock_trigger_already_recorded",
                        "The actual start event is already recorded. Enter its time only if applying the rule retroactively.",
                      )
                    : (
                      <>
                        {t(
                          "logistics.free_time_rules.clock_waiting_prefix",
                          "The free-time clock has not started. It starts only when an actual",
                        )}{" "}
                        <strong className="font-semibold text-foreground">
                          {t(
                            `logistics.free_time_rules.start.${selectedRule.start_event}`,
                            selectedRule.start_event.replaceAll("_", " "),
                          )}
                        </strong>{" "}
                        {t("logistics.free_time_rules.clock_waiting_suffix", "event is recorded.")}
                      </>
                    )}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  className="min-h-11 flex-1"
                  variant="outline"
                  disabled={pending}
                >
                  {hasFreeTimeRule
                    ? t("logistics.free_time_rules.review_change", "Review rule change")
                    : t("logistics.actions.apply_free_time")}
                </Button>
                {hasFreeTimeRule ? (
                  <Button
                    className="min-h-11"
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setSelectedFreeTimeRuleId(String(assignment.free_time_rule_id));
                      setShowFreeTimeEditor(false);
                    }}
                  >
                    {t("common.cancel", "Cancel")}
                  </Button>
                ) : null}
              </div>
            </form>
          ) : null}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <HistoryList
            title={t("logistics.equipment.events")}
            icon={<History aria-hidden="true" className="size-5" />}
            emptyTitle={t(
              "logistics.empty.movement_events_title",
              "No movement events yet",
            )}
            emptyDescription={t(
              "logistics.empty.movement_events_description",
              "Gate, loading, departure, discharge, and delivery activity will appear here.",
            )}
            items={[...(assignment.events ?? [])]
              .sort(
                (a, b) =>
                  new Date(b.event_at).getTime() -
                  new Date(a.event_at).getTime(),
              )
              .map((item) => ({
                id: item.id,
                content: (
                  <>
                    <p className="font-semibold">
                      {t(
                        `logistics.status.${item.event_type}`,
                        item.event_type.replaceAll("_", " "),
                      )}
                    </p>
                    <time
                      className="mt-1 block text-xs text-muted-foreground"
                      dateTime={item.event_at}
                    >
                      {new Date(item.event_at).toLocaleString()}
                      {item.node?.name ? ` · ${item.node.name}` : ""}
                    </time>
                    {item.notes ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {item.notes}
                      </p>
                    ) : null}
                  </>
                ),
              }))}
          />
          <HistoryList
            title={t("logistics.equipment.seals")}
            icon={<ShieldCheck aria-hidden="true" className="size-5" />}
            emptyTitle={t(
              "logistics.empty.seal_history_title",
              "No seal history yet",
            )}
            emptyDescription={t(
              "logistics.empty.seal_history_description",
              "Applied and removed seals for this equipment will appear here.",
            )}
            items={(assignment.seals ?? []).map((item) => ({
              id: item.id,
              content: (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-all font-semibold">{item.seal_number}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t(
                        `logistics.seal_type.${item.seal_type}`,
                        item.seal_type.replaceAll("_", " "),
                      )}
                    </p>
                    <time
                      className="mt-2 block text-xs text-muted-foreground"
                      dateTime={item.applied_at}
                    >
                      {new Date(item.applied_at).toLocaleString()}
                    </time>
                    {item.change_reason ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {item.change_reason}
                      </p>
                    ) : null}
                  </div>
                  <Badge variant={item.removed_at ? "outline" : "secondary"}>
                    {item.removed_at
                      ? t("logistics.equipment.seal_removed", "Removed")
                      : t("logistics.equipment.seal_active", "Active")}
                  </Badge>
                </div>
              ),
            }))}
          />
          <HistoryList
            title={t("logistics.equipment.vgm")}
            icon={<Scale aria-hidden="true" className="size-5" />}
            emptyTitle={t("logistics.empty.vgm_title", "No VGM records yet")}
            emptyDescription={t(
              "logistics.empty.vgm_description",
              "Recorded gross-mass declarations will appear here.",
            )}
            items={(assignment.vgms ?? []).map((item) => ({
              id: item.id,
              content: (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold tabular-nums">
                      {formatEquipmentSpec(item.weight_kg, "kg")}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t(
                        `logistics.vgm_method.${item.method}`,
                        item.method.replaceAll("_", " "),
                      )}
                    </p>
                    {item.verified_at ? (
                      <time
                        className="mt-2 block text-xs text-muted-foreground"
                        dateTime={item.verified_at}
                      >
                        {new Date(item.verified_at).toLocaleString()}
                        {item.verified_by_name
                          ? ` · ${item.verified_by_name}`
                          : ""}
                      </time>
                    ) : null}
                  </div>
                  <Badge
                    variant={
                      item.status === "verified"
                        ? "secondary"
                        : item.status === "rejected"
                          ? "destructive"
                          : "outline"
                    }
                  >
                    {t(
                      `logistics.vgm_status.${item.status}`,
                      item.status.replaceAll("_", " "),
                    )}
                  </Badge>
                </div>
              ),
            }))}
          />
        </div>
      </CardContent>
      <AlertDialog
        open={confirmFreeTimeOpen}
        onOpenChange={(open) => {
          setConfirmFreeTimeOpen(open);
          if (!open) {
            setPendingFreeTimePayload(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("logistics.free_time_rules.confirm_replace_title", "Replace the applied free-time rule?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "logistics.free_time_rules.confirm_replace_description",
                "The selected rule will replace the attached rule and reset the clock to the start time you entered. Continue?",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("common.cancel", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={confirmFreeTimeChange}
            >
              {t("logistics.free_time_rules.confirm_replace", "Replace rule")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function HistoryList({
  title,
  icon,
  emptyTitle,
  emptyDescription,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  items: Array<{ id: number; content: React.ReactNode }>;
}) {
  return (
    <section
      aria-label={title}
      className="flex min-h-56 flex-col rounded-xl border bg-card p-4 shadow-sm"
    >
      <header className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          {icon}
        </span>
        <h3 className="min-w-0 flex-1 font-bold">{title}</h3>
        <Badge variant="secondary">{items.length}</Badge>
      </header>
      {items.length ? (
        <ol className="mt-4 space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border bg-background p-3 text-sm"
            >
              {item.content}
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-4 flex flex-1 items-center gap-3 rounded-lg border border-dashed bg-muted/20 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground">
            {icon}
          </span>
          <div>
            <p className="font-medium">{emptyTitle}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {emptyDescription}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
