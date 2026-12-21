"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { logisticsApi } from "@/modules/logistics/api";
import type { ConsolidationMember } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const METHODS = ["weight", "cbm", "chargeable_weight", "packages", "equal", "percentage", "equipment_utilization", "manual"] as const;

interface SplitCost {
  id: number;
  description: string | null;
  charge_code: { code: string; name: string } | null;
  supplier: { name: string } | null;
  currency: string;
  actual_amount: string | null;
  status: string;
  is_allocated: boolean;
  is_locked: boolean;
}

interface SplitRevision {
  id: number;
  master_job_cost_id: number;
  revision: number;
  allocation_method: string;
  master_amount: string;
  allocations: { id: number; allocation_percentage: string; allocated_amount: string }[];
  reason: string | null;
  created_at: string | null;
}

/**
 * Splits the master job's costs across the house jobs. Each split is kept as a numbered revision,
 * and a split that finance has already accrued, billed or settled is locked against re-running.
 */
export function LogisticsConsolidationCosts({
  consolidationId,
  members,
  defaultMethod,
  canAllocate,
}: {
  consolidationId: number;
  members: ConsolidationMember[];
  defaultMethod: string;
  canAllocate: boolean;
}) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const overview = useQuery({
    queryKey: ["logistics", "consolidation", consolidationId, "cost-allocations"],
    queryFn: () =>
      logisticsApi
        .consolidationCostAllocations(consolidationId)
        .then((response) => response.data.data as { costs: SplitCost[]; revisions: SplitRevision[] }),
  });
  const split = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.allocateConsolidationCost(consolidationId, payload),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["logistics", "consolidation", consolidationId] });
      setError("");
      setNotice(t("logistics.consolidations.split_done"));
    },
    onError: (value) => {
      setNotice("");
      setError(
        (value as { response?: { data?: { message?: string } } }).response?.data?.message ??
          t("logistics.errors.action"),
      );
    },
  });
  const nameOf = (memberId: number) => {
    const member = members.find((item) => item.id === memberId);
    return member?.job?.job_number ?? member?.house_reference ?? String(memberId);
  };

  const costs = overview.data?.costs ?? [];
  const revisions = overview.data?.revisions ?? [];

  return (
    <div className="space-y-4">
      <div aria-live="polite">
        {notice ? <Alert><AlertDescription>{notice}</AlertDescription></Alert> : null}
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
      {overview.isSuccess && costs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("logistics.consolidations.no_costs")}</p>
      ) : null}
      {costs.map((cost) => (
        <form
          key={cost.id}
          className="grid gap-3 rounded-xl border p-4 md:grid-cols-[1fr_14rem_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            split.mutate({
              master_job_cost_id: cost.id,
              allocation_method: data.get("allocation_method"),
              reason: String(data.get("reason") ?? "").trim() || null,
            });
          }}
        >
          <div>
            <p className="font-semibold">
              {cost.charge_code ? `${cost.charge_code.code} — ` : ""}
              {cost.description ?? cost.charge_code?.name ?? `#${cost.id}`}
            </p>
            <p className="text-sm text-muted-foreground">
              {cost.supplier?.name ?? "—"} · {cost.currency} {cost.actual_amount ?? "—"}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <Badge variant="secondary">{t(`logistics.cost_status.${cost.status}`, cost.status.replaceAll("_", " "))}</Badge>
              {cost.is_allocated ? <Badge>{t("logistics.consolidations.already_split")}</Badge> : null}
              {cost.is_locked ? (
                <Badge variant="outline">
                  <Lock aria-hidden="true" />
                  {t("logistics.consolidations.split_locked")}
                </Badge>
              ) : null}
            </div>
          </div>
          <Field>
            <FieldLabel htmlFor={`split-method-${cost.id}`}>{t("logistics.fields.allocation_method")}</FieldLabel>
            <NativeSelect id={`split-method-${cost.id}`} name="allocation_method" defaultValue={defaultMethod} disabled={!canAllocate || cost.is_locked}>
              {METHODS.map((value) => (
                <option key={value} value={value}>{t(`logistics.allocation.${value}`)}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor={`split-reason-${cost.id}`}>{t("logistics.fields.reason")}</FieldLabel>
            <Input id={`split-reason-${cost.id}`} name="reason" maxLength={2000} disabled={!canAllocate || cost.is_locked} />
          </Field>
          {canAllocate ? (
            <Button type="submit" className="min-h-11 self-end" disabled={split.isPending || cost.is_locked || !cost.actual_amount}>
              {cost.is_allocated ? t("logistics.consolidations.resplit") : t("logistics.consolidations.split")}
            </Button>
          ) : null}
        </form>
      ))}
      {revisions.length > 0 ? (
        <div className="space-y-3">
          <h3 className="font-bold">{t("logistics.consolidations.split_history")}</h3>
          {revisions.map((revision) => (
            <details key={revision.id} className="rounded-xl border p-3">
              <summary className="cursor-pointer text-sm font-semibold">
                #{revision.master_job_cost_id} · {t("logistics.consolidations.revision")} {revision.revision} ·{" "}
                {t(`logistics.allocation.${revision.allocation_method}`)} · {revision.master_amount}
              </summary>
              {revision.reason ? <p className="mt-2 text-sm text-muted-foreground">{revision.reason}</p> : null}
              <div className="min-w-0 overflow-x-auto" tabIndex={0}>
                <table className="mt-2 w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-muted-foreground">
                      <th scope="col" className="py-1 pr-3">{t("logistics.fields.house_job")}</th>
                      <th scope="col" className="py-1 pr-3">%</th>
                      <th scope="col" className="py-1">{t("logistics.fields.amount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revision.allocations.map((row) => (
                      <tr key={row.id} className="border-t">
                        <td className="py-1 pr-3">{nameOf(row.id)}</td>
                        <td className="py-1 pr-3">{row.allocation_percentage}</td>
                        <td className="py-1">{row.allocated_amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </div>
      ) : null}
    </div>
  );
}
