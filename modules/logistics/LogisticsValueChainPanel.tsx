"use client";

import { useQuery } from "@tanstack/react-query";
import { logisticsApi } from "@/modules/logistics/api";
import { useTranslation } from "@/store/use-translation";

type Stage = { key: string; state: "complete" | "in_progress" | "pending" | "not_applicable"; attention: boolean };
type Chain = { stages: Stage[]; current: string | null; progress: number };
const LABELS: Record<string, string> = {
  commercial: "Commercial", booking: "Booking", port_of_loading: "Port of loading", sea_transport: "Sea transport",
  port_of_discharge_clearance: "Port of discharge clearance", inland_movement: "Inland movement", dry_port_handling: "Dry port handling",
  final_delivery: "Final delivery", financial_closure: "Financial closure",
};
const STATE_CLASS: Record<Stage["state"], string> = {
  complete: "border-emerald-600/40 bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-50",
  in_progress: "border-teal-600 bg-teal-50 text-teal-950 dark:bg-teal-950 dark:text-teal-50",
  pending: "border-border bg-card text-muted-foreground",
  not_applicable: "border-dashed border-border bg-card text-muted-foreground opacity-70",
};

/** One cargo, one command structure: where this job sits in the nine-stage chain, derived from its legs, customs, handoffs and charges. */
export default function LogisticsValueChainPanel({ jobId }: { jobId: number }) {
  const { t } = useTranslation();
  const chain = useQuery({ queryKey: ["logistics", "job", jobId, "value-chain"], queryFn: () => logisticsApi.jobValueChain(jobId).then((response) => response.data.data as Chain) });
  if (!chain.data) return null;
  return (
    <section aria-labelledby="value-chain-heading" className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="value-chain-heading" className="text-lg font-bold">{t("logistics.value_chain.title", "Cargo chain")}</h2>
        <span className="text-sm text-muted-foreground">{t("logistics.value_chain.progress", "Progress")}: {chain.data.progress}%</span>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={chain.data.progress} className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-teal-600" style={{ width: `${chain.data.progress}%` }} />
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-9">
        {chain.data.stages.map((stage, index) => (
          <li key={stage.key} className={`rounded-xl border p-3 text-xs ${STATE_CLASS[stage.state]} ${stage.key === chain.data?.current ? "ring-2 ring-teal-600" : ""} ${stage.attention ? "border-destructive" : ""}`}>
            <div className="font-mono text-[10px] opacity-70">{index + 1}</div>
            <div className="font-semibold">{t(`logistics.value_chain.stage.${stage.key}`, LABELS[stage.key] ?? stage.key)}</div>
            <div className="mt-1">{t(`logistics.value_chain.state.${stage.state}`, stage.state.replaceAll("_", " "))}{stage.attention ? " ⚠" : ""}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}
