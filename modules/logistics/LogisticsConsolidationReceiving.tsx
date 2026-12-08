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
  const [error, setError] = React.useState("");
  const editable = canUpdate && ["draft", "building", "ready", "confirmed"].includes(consolidationStatus);
  const canApply = ["draft", "building", "ready"].includes(consolidationStatus);
  const record = useMutation({
    mutationFn: ({ memberId, payload }: { memberId: number; payload: Record<string, unknown> }) =>
      logisticsApi.recordConsolidationReceiving(consolidationId, memberId, payload),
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
  const mismatches = members.filter((member) => member.origin?.has_discrepancy).length;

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
      <div aria-live="polite">
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
      {members.map((member) => (
        <details key={member.id} className="rounded-xl border p-3">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-semibold">
            {member.job?.job_number ?? member.house_reference ?? member.id}
            <Badge variant="secondary">{t(`logistics.receiving.step.${member.origin?.status ?? "expected"}`)}</Badge>
            {member.origin?.has_discrepancy ? (
              <Badge variant="destructive">{t("logistics.receiving.discrepancy")}</Badge>
            ) : null}
          </summary>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("logistics.receiving.booked")}: {member.allocated_packages} · {member.allocated_weight_kg} kg · {member.allocated_cbm} cbm
          </p>
          {editable ? (
            <form
              className="mt-3 grid gap-3 md:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const value = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)));
                record.mutate({
                  memberId: member.id,
                  payload: {
                    origin_status: data.get("origin_status"),
                    received_pieces: value("received_pieces") === null ? null : Number(value("received_pieces")),
                    received_weight_kg: value("received_weight_kg"),
                    received_cbm: value("received_cbm"),
                    receiving_notes: value("receiving_notes"),
                    apply_to_allocation: data.get("apply_to_allocation") === "on",
                  },
                });
              }}
            >
              <Field>
                <FieldLabel htmlFor={`rcv-step-${member.id}`}>{t("logistics.fields.status")}</FieldLabel>
                <NativeSelect id={`rcv-step-${member.id}`} name="origin_status" defaultValue={member.origin?.status ?? "received"}>
                  {STEPS.map((step) => (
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
              {canApply ? (
                <label className="flex items-end gap-2 pb-2 text-sm">
                  <input type="checkbox" name="apply_to_allocation" />
                  {t("logistics.receiving.apply")}
                </label>
              ) : null}
              <Button type="submit" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={record.isPending}>
                {t("logistics.receiving.save")}
              </Button>
            </form>
          ) : (
            <p className="mt-2 text-sm">
              {member.origin?.received_pieces ?? "—"} · {member.origin?.received_weight_kg ?? "—"} kg · {member.origin?.received_cbm ?? "—"} cbm
            </p>
          )}
        </details>
      ))}
    </div>
  );
}
