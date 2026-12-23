"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, Plus, Search } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { LogisticsPagination } from "@/modules/logistics/LogisticsPagination";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import type { LogisticsException, LogisticsPageMeta } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";
import { useLogisticsOperationsRealtime } from "@/modules/logistics/use-logistics-operations-realtime";

type ExceptionResponse = { data: LogisticsException[]; meta: LogisticsPageMeta };
const severityClass: Record<string, string> = {
  critical: "border-red-500 bg-red-100 text-red-950 dark:bg-red-950/60 dark:text-red-100",
  high: "border-orange-500 bg-orange-100 text-orange-950 dark:bg-orange-950/60 dark:text-orange-100",
  medium: "border-amber-500 bg-amber-100 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100",
  low: "border-blue-500 bg-blue-100 text-blue-950 dark:bg-blue-950/60 dark:text-blue-100",
  info: "border-slate-400 bg-slate-100 text-slate-950 dark:bg-slate-900 dark:text-slate-100",
};
const CATEGORIES = [
  "delayed_departure", "delayed_arrival", "rolled_booking", "missed_connection", "customs_hold", "missing_document", "document_rejected",
  "capacity_issue", "equipment_shortage", "container_damage", "cargo_damage", "cargo_shortage", "lost_cargo", "temperature_excursion",
  "free_time_risk", "detention_risk", "demurrage_risk", "warehouse_delay", "delivery_failure", "payment_hold", "financial_exception",
  "compliance_exception", "other",
];
const SEVERITIES = ["critical", "high", "medium", "low", "info"];
const STATUSES = ["open", "acknowledged", "in_progress", "waiting_external", "escalated", "resolved", "closed", "cancelled"];

export default function LogisticsExceptionsPage() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canCreate = hasAnyPermission(["create_logistics_exceptions", "manage_logistics"]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [severity, setSeverity] = useState("");
  const [category, setCategory] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [unassigned, setUnassigned] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // The Overview and Command Center link here with a filter already chosen (for example ?severity=critical).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("severity")) setSeverity(params.get("severity") as string);
    if (params.get("category")) setCategory(params.get("category") as string);
    if (params.get("status")) setStatus(params.get("status") as string);
    setReady(true);
  }, []);

  const query = useQuery({
    queryKey: ["logistics", "exceptions", search, status, severity, category, employeeId, unassigned, overdue, page],
    queryFn: () =>
      logisticsApi
        .exceptions({
          search: search || undefined,
          status: status && status !== "active" ? status : undefined,
          open_only: status === "active" ? 1 : undefined,
          severity: severity || undefined,
          category: category || undefined,
          responsible_employee_id: employeeId || undefined,
          unassigned: unassigned || undefined,
          overdue: overdue || undefined,
          page,
        })
        .then((response) => response.data as ExceptionResponse),
    enabled: ready,
    refetchInterval: 60_000,
  });
  useLogisticsOperationsRealtime(() => { void query.refetch(); });
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createException(payload),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["logistics", "exceptions"] });
      setError("");
      setMessage(t("logistics.exceptions.created"));
    },
    onError: (value) => {
      setMessage("");
      setError((value as { response?: { data?: { message?: string } } }).response?.data?.message ?? t("logistics.errors.exception_save"));
    },
  });
  const reset = (apply: () => void) => { apply(); setPage(1); };
  const exceptions = query.data?.data ?? [];
  const meta = query.data?.meta as { current_page?: number; last_page?: number; total?: number } | undefined;

  return (
    <main className="space-y-6" data-tour="logistics-exceptions">
      <header className="border-b border-border/60 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">{t("logistics.exceptions.eyebrow", "Managed recovery")}</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight">{t("logistics.exceptions.title", "Operational exceptions")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("logistics.exceptions.subtitle", "Assign, investigate, escalate, resolve, and audit disruptions without overwriting their source evidence.")}</p>
      </header>
      <div aria-live="polite" className="space-y-2">
        {message ? <Alert><AlertDescription>{message}</AlertDescription></Alert> : null}
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>

      {canCreate ? (
        <details className="rounded-2xl border border-border/70 bg-card p-5">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold"><Plus aria-hidden="true" />{t("logistics.exceptions.create")}</summary>
          <p className="mt-2 text-sm text-muted-foreground">{t("logistics.exceptions.create_description")}</p>
          <form
            className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const d = new FormData(form);
              const value = (key: string) => (String(d.get(key) ?? "").trim() === "" ? null : String(d.get(key)).trim());
              create.mutate(
                {
                  forwarding_job_id: Number(d.get("forwarding_job_id")), category: d.get("category"), severity: d.get("severity"),
                  action_required: d.get("action_required"), due_at: value("due_at"), customer_impact: value("customer_impact"),
                  operational_impact: value("operational_impact"), root_cause_detail: value("root_cause_detail"),
                  responsible_employee_id: value("responsible_employee_id") ? Number(value("responsible_employee_id")) : null,
                  has_financial_impact: d.get("has_financial_impact") === "on",
                },
                { onSuccess: () => form.reset() },
              );
            }}
          >
            <Field>
              <FieldLabel htmlFor="exc-job">{t("logistics.fields.job")}</FieldLabel>
              <RecordPicker id="exc-job" name="forwarding_job_id" type="jobs" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="exc-category">{t("logistics.exceptions.category")}</FieldLabel>
              <NativeSelect id="exc-category" name="category" defaultValue="other">
                {CATEGORIES.map((value) => <option key={value} value={value}>{t(`logistics.exception_labels.${value}`, value.replaceAll("_", " "))}</option>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="exc-severity">{t("logistics.exceptions.severity")}</FieldLabel>
              <NativeSelect id="exc-severity" name="severity" defaultValue="medium">
                {SEVERITIES.map((value) => <option key={value} value={value}>{t(`logistics.severity.${value}`, value)}</option>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="exc-due">{t("logistics.exceptions.due_at")}</FieldLabel>
              <Input id="exc-due" name="due_at" type="datetime-local" />
            </Field>
            <Field className="md:col-span-2 xl:col-span-4">
              <FieldLabel htmlFor="exc-action">{t("logistics.fields.action_required")}</FieldLabel>
              <Textarea id="exc-action" name="action_required" required maxLength={4000} />
            </Field>
            <Field className="md:col-span-1 xl:col-span-2">
              <FieldLabel htmlFor="exc-customer">{t("logistics.fields.customer_impact")}</FieldLabel>
              <Input id="exc-customer" name="customer_impact" maxLength={4000} />
            </Field>
            <Field className="md:col-span-1 xl:col-span-2">
              <FieldLabel htmlFor="exc-operational">{t("logistics.fields.operational_impact")}</FieldLabel>
              <Input id="exc-operational" name="operational_impact" maxLength={4000} />
            </Field>
            <Field className="md:col-span-1 xl:col-span-2">
              <FieldLabel htmlFor="exc-cause">{t("logistics.fields.root_cause")}</FieldLabel>
              <Input id="exc-cause" name="root_cause_detail" maxLength={4000} />
            </Field>
            <Field>
              <FieldLabel htmlFor="exc-owner">{t("logistics.fields.responsible")}</FieldLabel>
              <RecordPicker id="exc-owner" name="responsible_employee_id" type="employees" emptyLabel={t("logistics.select.employee", "Unassigned")} />
            </Field>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="has_financial_impact" />{t("logistics.exceptions.financial_impact")}</label>
            <Button type="submit" className="min-h-11 md:col-span-2 xl:col-span-4 md:justify-self-end" disabled={create.isPending}>{t("logistics.exceptions.create_button")}</Button>
          </form>
        </details>
      ) : null}

      <section aria-labelledby="exception-filters" className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 md:grid-cols-2 xl:grid-cols-6">
        <h2 id="exception-filters" className="sr-only">{t("logistics.exceptions.filters", "Exception filters")}</h2>
        <label className="text-sm font-medium xl:col-span-2" htmlFor="exception-search">{t("logistics.fields.search", "Search")}
          <span className="relative mt-1 block"><Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="exception-search" className="min-h-11 pl-9" value={search} onChange={(event) => reset(() => setSearch(event.target.value))} placeholder={t("logistics.exceptions.search_placeholder", "Exception or job number")} /></span>
        </label>
        <label className="text-sm font-medium" htmlFor="exception-status">{t("logistics.fields.status", "Status")}
          <NativeSelect id="exception-status" className="mt-1" value={status} onChange={(event) => reset(() => setStatus(event.target.value))}>
            <option value="active">{t("logistics.exceptions.status_active")}</option>
            <option value="">{t("logistics.status.all", "All statuses")}</option>
            {STATUSES.map((value) => <option value={value} key={value}>{t(`logistics.status.${value}`, value.replaceAll("_", " "))}</option>)}
          </NativeSelect>
        </label>
        <label className="text-sm font-medium" htmlFor="exception-severity">{t("logistics.exceptions.severity")}
          <NativeSelect id="exception-severity" className="mt-1" value={severity} onChange={(event) => reset(() => setSeverity(event.target.value))}>
            <option value="">{t("logistics.status.all", "All")}</option>
            {SEVERITIES.map((value) => <option key={value} value={value}>{t(`logistics.severity.${value}`, value)}</option>)}
          </NativeSelect>
        </label>
        <label className="text-sm font-medium" htmlFor="exception-category">{t("logistics.exceptions.category")}
          <NativeSelect id="exception-category" className="mt-1" value={category} onChange={(event) => reset(() => setCategory(event.target.value))}>
            <option value="">{t("logistics.status.all", "All")}</option>
            {CATEGORIES.map((value) => <option key={value} value={value}>{t(`logistics.exception_labels.${value}`, value.replaceAll("_", " "))}</option>)}
          </NativeSelect>
        </label>
        <div className="text-sm font-medium"><span>{t("logistics.fields.responsible")}</span>
          <div className="mt-1"><RecordPicker id="exception-owner-filter" name="owner_filter" type="employees" value={employeeId} onChange={(value) => reset(() => setEmployeeId(value))} emptyLabel={t("logistics.status.all", "All")} /></div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unassigned} onChange={(event) => reset(() => setUnassigned(event.target.checked))} />{t("logistics.exceptions.unassigned_only")}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={overdue} onChange={(event) => reset(() => setOverdue(event.target.checked))} />{t("logistics.exceptions.overdue_only")}</label>
      </section>

      {query.isLoading ? (
        <p role="status">{t("logistics.loading", "Loading logistics operations…")}</p>
      ) : query.isError ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4">{t("logistics.errors.exceptions", "Operational exceptions could not be loaded.")}</p>
      ) : exceptions.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border p-8 text-center">
          <AlertOctagon aria-hidden="true" className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-3 font-bold">{t("logistics.empty.exceptions_title", "No matching exceptions")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("logistics.empty.exceptions_description", "There are no exceptions for these filters.")}</p>
        </section>
      ) : (
        <ul className="grid gap-3">
          {exceptions.map((item) => (
            <li key={item.id}>
              <Link href={`/dashboard/logistics/exceptions/${item.id}`} className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-sm hover:border-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[12rem_1fr_14rem] md:items-center">
                <div>
                  <span className="font-mono text-sm font-bold">{item.exception_number}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{item.job?.job_number}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{item.source === "manual" ? t("logistics.exceptions.source_manual") : t("logistics.exceptions.source_system")}</span>
                </div>
                <div>
                  <p className="font-semibold">{t(`logistics.exception_labels.${item.category}`, item.category.replaceAll("_", " "))}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.action_required}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.responsible_employee?.name ?? (item.responsible_employee as { primary_name?: string } | null | undefined)?.primary_name ?? t("logistics.select.employee", "Unassigned")}
                    {item.due_at ? ` · ${t("logistics.exceptions.due_at")}: ${new Date(item.due_at).toLocaleString()}` : ""}
                    {item.is_overdue ? <span className="ml-2 font-semibold text-destructive">{t("logistics.exceptions.overdue")}</span> : null}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 md:justify-end">
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${severityClass[item.severity] ?? severityClass.info}`}><AlertOctagon aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" />{t(`logistics.severity.${item.severity}`, item.severity)}</span>
                  <span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold">{t(`logistics.status.${item.status}`, item.status.replaceAll("_", " "))}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <LogisticsPagination meta={meta} page={page} onPage={setPage} busy={query.isFetching} label={t("logistics.exceptions.pagination")} />
    </main>
  );
}
