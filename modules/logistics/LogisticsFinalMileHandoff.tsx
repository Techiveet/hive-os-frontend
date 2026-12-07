"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { logisticsApi } from "@/modules/logistics/api";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import type { ForwardingJob } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/**
 * Hands a job's road delivery leg to the supply chain module as a delivery shipment. Only road legs
 * qualify, and the job needs at least one cargo line linked to a product.
 */
export function LogisticsFinalMileHandoff() {
  const { t } = useTranslation();
  const [jobId, setJobId] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const job = useQuery({
    queryKey: ["logistics", "jobs", jobId, "final-mile"],
    queryFn: () => logisticsApi.job(jobId).then((response) => response.data.data as ForwardingJob),
    enabled: Boolean(jobId),
  });
  const roadLegs = (job.data?.legs ?? []).filter((leg) => (leg as { transport_mode?: { code?: string } }).transport_mode?.code === "ROAD");
  const handoff = useMutation({
    mutationFn: ({ legId, payload }: { legId: number; payload: Record<string, unknown> }) =>
      logisticsApi.createSupplyChainHandoff(Number(jobId), legId, payload),
    onSuccess: () => { setError(""); setMessage(t("logistics.final_mile.created")); },
    onError: (value) => {
      setMessage("");
      setError((value as { response?: { data?: { message?: string } } }).response?.data?.message ?? t("logistics.errors.action"));
    },
  });

  return (
    <form
      className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const optional = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());
        handoff.mutate({
          legId: Number(data.get("leg_id")),
          payload: { origin_warehouse_id: optional("origin_warehouse_id") ? Number(optional("origin_warehouse_id")) : null, priority: data.get("priority"), notes: optional("notes") },
        });
      }}
    >
      <div className="md:col-span-2 xl:col-span-4" aria-live="polite">
        {message ? <Alert><AlertDescription>{message}</AlertDescription></Alert> : null}
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
      <Field>
        <FieldLabel htmlFor="fm-job">{t("logistics.fields.job")}</FieldLabel>
        <RecordPicker id="fm-job" name="job" type="jobs" required value={jobId} onChange={setJobId} />
      </Field>
      <Field>
        <FieldLabel htmlFor="fm-leg">{t("logistics.final_mile.leg")}</FieldLabel>
        <NativeSelect id="fm-leg" name="leg_id" required defaultValue="">
          <option value="">{roadLegs.length === 0 && jobId ? t("logistics.final_mile.no_road_legs") : t("common.select")}</option>
          {roadLegs.map((leg) => (
            <option key={leg.id} value={leg.id}>#{leg.sequence} {leg.origin_node?.name} → {leg.destination_node?.name}</option>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor="fm-warehouse">{t("logistics.final_mile.origin_warehouse")}</FieldLabel>
        <RecordPicker id="fm-warehouse" name="origin_warehouse_id" type="warehouses" emptyLabel={t("logistics.optional.none")} />
      </Field>
      <Field>
        <FieldLabel htmlFor="fm-priority">{t("logistics.final_mile.priority")}</FieldLabel>
        <NativeSelect id="fm-priority" name="priority" defaultValue="normal">
          {["low", "normal", "high", "urgent"].map((value) => <option key={value} value={value}>{t(`logistics.final_mile.priority_${value}`)}</option>)}
        </NativeSelect>
      </Field>
      <Field className="md:col-span-2 xl:col-span-3">
        <FieldLabel htmlFor="fm-notes">{t("logistics.fields.notes")}</FieldLabel>
        <Input id="fm-notes" name="notes" maxLength={4000} />
      </Field>
      <Button type="submit" className="min-h-11 self-end" disabled={handoff.isPending || !jobId}>
        <Truck aria-hidden="true" />
        {t("logistics.final_mile.submit")}
      </Button>
    </form>
  );
}
