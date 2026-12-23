"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import { useTranslation } from "@/store/use-translation";

const METRICS = ["jobs_created", "active_customers", "corridors", "partner_agreements_active", "licences_valid"] as const;
const METRIC_LABELS: Record<string, string> = {
  jobs_created: "Jobs created (90 days)", active_customers: "Active customers (90 days)", corridors: "Corridors used (90 days)",
  partner_agreements_active: "Partner agreements in force", licences_valid: "Valid company licences",
};
type Phase = {
  number: number; name: string; focus: string; operating_model: string; infrastructure: string; organization: string; trigger: string; is_current: boolean; ready: boolean;
  thresholds: Record<string, number>; progress: Array<{ metric: string; threshold: number; value: number; met: boolean }>;
};
type Tracker = { current_phase: number; metrics: Record<string, number>; phases: Phase[] };
type Revenue = { from: string; to: string; rows: Array<{ stream: string; currency: string; amount: number; charges: number }> };

/** Where the operator is in its four-phase growth path, the thresholds the owner set for moving on, and revenue by business area. */
export default function LogisticsPhaseTrackerPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canEdit = hasAnyPermission(["manage_logistics_master_data", "manage_logistics"]);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const tracker = useQuery({ queryKey: ["logistics", "mto", "phase-tracker"], queryFn: () => logisticsApi.phaseTracker().then((response) => response.data.data as Tracker) });
  const revenue = useQuery({ queryKey: ["logistics", "mto", "revenue-streams"], queryFn: () => logisticsApi.revenueStreams().then((response) => response.data.data as Revenue) });
  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.updatePhaseTracker(payload),
    onSuccess: async () => { setError(""); setMessage(t("logistics.mto.saved", "Saved.")); await cache.invalidateQueries({ queryKey: ["logistics", "mto", "phase-tracker"] }); },
    onError: (failure) => { setMessage(""); setError(apiError(failure, t("logistics.mto.save_failed", "Could not save. Check the fields and try again."))); },
  });
  const data = tracker.data;
  const money = (amount: number, currency: string) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount); } catch { return `${amount.toFixed(2)} ${currency}`; } };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const triggers: Record<string, Record<string, number | null>> = {};
    for (const phase of [1, 2, 3, 4]) {
      triggers[String(phase)] = {};
      for (const metric of METRICS) {
        const raw = String(form.get(`t_${phase}_${metric}`) ?? "").trim();
        triggers[String(phase)][metric] = raw === "" ? null : Number(raw);
      }
    }
    setMessage(""); setError("");
    save.mutate({ current_phase: Number(form.get("current_phase")), triggers });
  };

  if (tracker.isError) return <main><Alert variant="destructive"><AlertTitle>{apiError(tracker.error, t("logistics.mto.load_failed", "Could not load the records. Refresh to try again."))}</AlertTitle></Alert></main>;
  if (tracker.isLoading || !data) return <main><Spinner /></main>;
  return (
    <main className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">{t("logistics.mto.phases.title", "Growth phases")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("logistics.mto.phases.description", "The four-phase path from freight-forwarding startup to a full multimodal operator. Set the thresholds that tell you when to move on; a phase only shows as ready when every threshold you set is met by the live figures.")}</p>
      </header>
      <div aria-live="polite">
        {message ? <Alert><AlertTitle>{message}</AlertTitle></Alert> : null}
        {error ? <Alert variant="destructive"><AlertTitle>{error}</AlertTitle></Alert> : null}
      </div>

      <Card>
        <CardHeader><CardTitle>{t("logistics.mto.phases.live", "Live figures")}</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {METRICS.map((metric) => (
            <div key={metric} className="rounded-xl border p-3"><div className="text-2xl font-bold">{data.metrics[metric] ?? 0}</div><div className="text-xs text-muted-foreground">{t(`logistics.mto.metric.${metric}`, METRIC_LABELS[metric])}</div></div>
          ))}
        </CardContent>
      </Card>

      <form className="space-y-4" onSubmit={submit}>
        <Field className="max-w-xs">
          <FieldLabel htmlFor="phase-current">{t("logistics.mto.phases.current", "Current phase")}</FieldLabel>
          <NativeSelect id="phase-current" name="current_phase" defaultValue={String(data.current_phase)} disabled={!canEdit} className="min-h-11 w-full">
            {data.phases.map((phase) => <option key={phase.number} value={phase.number}>{`${phase.number}. ${phase.name}`}</option>)}
          </NativeSelect>
        </Field>
        <div className="grid gap-4 lg:grid-cols-2">
          {data.phases.map((phase) => (
            <Card key={phase.number} className={phase.is_current ? "border-teal-600" : undefined}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">{phase.number}. {phase.name}{phase.is_current ? <Badge>{t("logistics.mto.phases.here", "You are here")}</Badge> : null}{phase.ready ? <Badge variant="secondary">{t("logistics.mto.phases.ready", "Ready to move on")}</Badge> : null}</CardTitle>
                <CardDescription>{phase.focus}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <dl className="grid gap-1">
                  <div><dt className="inline font-semibold">{t("logistics.mto.phases.model", "Operating model")}: </dt><dd className="inline">{phase.operating_model}</dd></div>
                  <div><dt className="inline font-semibold">{t("logistics.mto.phases.infrastructure", "Infrastructure")}: </dt><dd className="inline">{phase.infrastructure}</dd></div>
                  <div><dt className="inline font-semibold">{t("logistics.mto.phases.organization", "Organization")}: </dt><dd className="inline">{phase.organization}</dd></div>
                  <div><dt className="inline font-semibold">{t("logistics.mto.phases.trigger", "Moves on when")}: </dt><dd className="inline">{phase.trigger}</dd></div>
                </dl>
                <div className="grid gap-2 sm:grid-cols-2">
                  {METRICS.map((metric) => {
                    const progress = phase.progress.find((item) => item.metric === metric);
                    return (
                      <Field key={metric}>
                        <FieldLabel htmlFor={`t-${phase.number}-${metric}`}>{t(`logistics.mto.metric.${metric}`, METRIC_LABELS[metric])} ≥</FieldLabel>
                        <Input id={`t-${phase.number}-${metric}`} name={`t_${phase.number}_${metric}`} type="number" min={0} defaultValue={phase.thresholds[metric] ?? ""} disabled={!canEdit} className="min-h-11" />
                        {progress ? <span className={progress.met ? "text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-muted-foreground"}>{progress.value} / {progress.threshold}</span> : null}
                      </Field>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {canEdit ? <Button className="min-h-11" disabled={save.isPending}>{save.isPending ? <Spinner /> : null}{t("common.save", "Save")}</Button> : null}
      </form>

      <Card>
        <CardHeader>
          <CardTitle>{t("logistics.mto.revenue.title", "Revenue by business area")}</CardTitle>
          <CardDescription>{revenue.data ? `${revenue.data.from} → ${revenue.data.to}` : null} {t("logistics.mto.revenue.note", "Approved and billed charges, net of credits. Charge codes without a business area show as unassigned.")}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {revenue.isLoading ? <Spinner /> : revenue.isError ? (
            <div role="alert" className="space-y-2 text-sm text-destructive">
              <p>{apiError(revenue.error, t("logistics.mto.revenue.load_failed", "Could not load revenue."))}</p>
              <Button type="button" variant="outline" onClick={() => revenue.refetch()}>{t("logistics.mto.retry", "Try again")}</Button>
            </div>
          ) : (revenue.data?.rows.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">{t("logistics.mto.empty", "Nothing here yet.")}</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>{t("logistics.mto.revenue.area", "Business area")}</TableHead><TableHead className="text-right">{t("logistics.mto.revenue.amount", "Revenue")}</TableHead><TableHead className="text-right">{t("logistics.mto.revenue.charges", "Charges")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {revenue.data?.rows.map((row) => (
                  <TableRow key={`${row.stream}-${row.currency}`}>
                    <TableCell>{t(`logistics.mto.stream.${row.stream}`, row.stream.replaceAll("_", " "))}</TableCell>
                    <TableCell className="text-right font-mono">{money(row.amount, row.currency)}</TableCell>
                    <TableCell className="text-right">{row.charges}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
