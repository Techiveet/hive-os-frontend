"use client";

import * as React from "react";
import { useMutation,useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import { toUtcTimestamp } from "@/modules/logistics/constants";
import type { CustomsCase } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const ASSESSMENT_TYPES = ["duty", "vat", "excise", "surtax", "withholding", "fine", "storage", "other"] as const;
const INSPECTION_TYPES = ["physical", "scan", "document", "sampling"] as const;
const OUTCOMES = ["passed", "discrepancy", "seized", "fined", "pending"] as const;

interface Estimate {
  lines: { line_number: number; commodity_description: string; hs_code: string | null; declared_value: string; duty: string; vat: string }[];
  total_duty: string;
  total_vat: string;
  total: string;
  currency: string | null;
  lines_missing_rates_or_value: number;
}

function useCustomsAction(caseId: number) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const refresh = async () => {
    setError("");
    await cache.invalidateQueries({ queryKey: ["logistics", "customs"] });
  };
  const fail = (value: unknown) =>
    setError(
      (value as { response?: { data?: { message?: string } } }).response?.data?.message ?? t("logistics.errors.customs_save"),
    );
  return { caseId, error, refresh, fail, setError };
}

/** Duty and tax assessments issued by customs, plus an indicative estimate from the goods lines. */
export function CustomsAssessmentsPanel({ item, canEdit }: { item: CustomsCase; canEdit: boolean }) {
  const { t } = useTranslation();
  const action = useCustomsAction(item.id);
  const [estimate, setEstimate] = React.useState<Estimate | null>(null);
  const add = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.addCustomsAssessment(item.id, payload),
    onSuccess: action.refresh,
    onError: action.fail,
  });
  const remove = useMutation({
    mutationFn: (id: number) => logisticsApi.removeCustomsAssessment(item.id, id),
    onSuccess: action.refresh,
    onError: action.fail,
  });
  const load = useMutation({
    mutationFn: () => logisticsApi.customsEstimate(item.id).then((response) => response.data.data as Estimate),
    onSuccess: (data) => { setEstimate(data); action.setError(""); },
    onError: action.fail,
  });
  const preSubmission = ["draft", "documents_pending", "ready_for_declaration", "cancelled"].includes(item.status);

  return (
    <div className="space-y-4">
      {action.error ? <Alert variant="destructive"><AlertDescription>{action.error}</AlertDescription></Alert> : null}
      {canEdit && !preSubmission ? (
        <form
          className="grid gap-3 md:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            add.mutate(
              {
                assessment_type: data.get("assessment_type"),
                amount: data.get("amount"),
                currency: String(data.get("currency") ?? "").toUpperCase(),
                reference: String(data.get("reference") ?? "").trim() || null,
                notes: String(data.get("notes") ?? "").trim() || null,
              },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <Field>
            <FieldLabel htmlFor="assess-type">{t("logistics.customs.assessment_type")}</FieldLabel>
            <NativeSelect id="assess-type" name="assessment_type" defaultValue="duty">
              {ASSESSMENT_TYPES.map((value) => <option key={value} value={value}>{t(`logistics.customs.assessment.${value}`)}</option>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="assess-amount">{t("logistics.fields.amount")}</FieldLabel>
            <Input id="assess-amount" name="amount" type="number" min="0.01" step="0.01" required />
          </Field>
          <Field>
            <FieldLabel htmlFor="assess-currency">{t("logistics.fields.currency")}</FieldLabel>
            <CurrencySelect id="assess-currency" name="currency" required defaultValue={item.currency ?? "ETB"} />
          </Field>
          <Field>
            <FieldLabel htmlFor="assess-ref">{t("logistics.fields.reference")}</FieldLabel>
            <Input id="assess-ref" name="reference" maxLength={120} />
          </Field>
          <Button type="submit" className="min-h-11 self-end" disabled={add.isPending}>{t("logistics.customs.add_assessment")}</Button>
        </form>
      ) : null}
      {(item.assessments ?? []).length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{t("logistics.customs.assessments")}</caption>
            <thead>
              <tr className="text-left text-xs uppercase text-muted-foreground">
                <th scope="col" className="py-2 pr-3">{t("logistics.customs.assessment_type")}</th>
                <th scope="col" className="py-2 pr-3">{t("logistics.fields.amount")}</th>
                <th scope="col" className="py-2 pr-3">{t("logistics.fields.reference")}</th>
                <th scope="col" className="py-2 pr-3">{t("logistics.fields.status")}</th>
                <th scope="col" className="py-2"><span className="sr-only">{t("logistics.fields.actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {(item.assessments ?? []).map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="py-2 pr-3">{t(`logistics.customs.assessment.${row.assessment_type}`, row.assessment_type)}</td>
                  <td className="py-2 pr-3">{row.currency} {row.amount}</td>
                  <td className="py-2 pr-3">{row.reference ?? "—"}</td>
                  <td className="py-2 pr-3"><Badge variant="secondary">{row.amount_kind === "official" ? t("logistics.customs.unclassified") : t("logistics.customs.classified")}</Badge></td>
                  <td className="py-2 text-right">
                    {canEdit && row.amount_kind === "official" ? (
                      <Button type="button" size="sm" variant="outline" disabled={remove.isPending} onClick={() => remove.mutate(row.id)}>{t("logistics.customs.remove_line")}</Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("logistics.customs.no_assessments")}</p>
      )}
      <div className="rounded-xl border p-3">
        <Button type="button" variant="outline" size="sm" disabled={load.isPending} onClick={() => load.mutate()}>{t("logistics.customs.estimate_button")}</Button>
        {estimate ? (
          <div className="mt-3 space-y-1 text-sm">
            <p className="font-semibold">
              {t("logistics.customs.estimate_total")}: {estimate.currency ?? ""} {estimate.total}{" "}
              <span className="font-normal text-muted-foreground">({t("logistics.customs.duty")} {estimate.total_duty} + {t("logistics.customs.vat")} {estimate.total_vat})</span>
            </p>
            {estimate.lines_missing_rates_or_value > 0 ? (
              <p className="text-muted-foreground">{estimate.lines_missing_rates_or_value} {t("logistics.customs.estimate_missing")}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">{t("logistics.customs.estimate_disclaimer")}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Inspection findings: what was checked, the outcome, and any fine. */
export function CustomsInspectionsPanel({ item, canEdit }: { item: CustomsCase; canEdit: boolean }) {
  const { t } = useTranslation();
  const action = useCustomsAction(item.id);
  const record = useMutation({
    mutationFn: (payload: Record<string, unknown> | FormData) => logisticsApi.recordCustomsInspection(item.id, payload),
    onSuccess: action.refresh,
    onError: action.fail,
  });
  const allowed = ["inspection_required", "under_inspection", "customs_hold", "under_review", "cleared"].includes(item.status);

  return (
    <div className="space-y-4">
      {action.error ? <Alert variant="destructive"><AlertDescription>{action.error}</AlertDescription></Alert> : null}
      {canEdit && allowed ? (
        <form
          className="grid gap-3 md:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const value = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());
            const fields: Record<string, unknown> = {
              inspected_at: toUtcTimestamp(String(data.get("inspected_at") ?? "")), inspection_type: data.get("inspection_type"), outcome: data.get("outcome"),
              inspector_name: value("inspector_name"), findings: value("findings"),
              fine_amount: value("fine_amount"), fine_currency: value("fine_currency")?.toUpperCase() ?? null,
            };
            const photo = data.get("photo");
            let body: Record<string, unknown> | FormData = fields;
            if (photo instanceof File && photo.size > 0) {
              const multipart = new FormData();
              Object.entries(fields).forEach(([key, entry]) => {
                if (entry !== null && entry !== undefined && entry !== "") multipart.append(key, String(entry));
              });
              multipart.append("photo", photo);
              body = multipart;
            }
            record.mutate(body, { onSuccess: () => form.reset() });
          }}
        >
          <Field>
            <FieldLabel htmlFor="insp-at">{t("logistics.customs.inspected_at")}</FieldLabel>
            <Input id="insp-at" name="inspected_at" type="datetime-local" required />
          </Field>
          <Field>
            <FieldLabel htmlFor="insp-type">{t("logistics.customs.inspection_type")}</FieldLabel>
            <NativeSelect id="insp-type" name="inspection_type" defaultValue="physical">
              {INSPECTION_TYPES.map((value) => <option key={value} value={value}>{t(`logistics.customs.inspection.${value}`)}</option>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="insp-outcome">{t("logistics.customs.outcome")}</FieldLabel>
            <NativeSelect id="insp-outcome" name="outcome" defaultValue="passed">
              {OUTCOMES.map((value) => <option key={value} value={value}>{t(`logistics.customs.outcome_${value}`)}</option>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="insp-inspector">{t("logistics.customs.inspector")}</FieldLabel>
            <Input id="insp-inspector" name="inspector_name" maxLength={160} />
          </Field>
          <Field className="md:col-span-4">
            <FieldLabel htmlFor="insp-findings">{t("logistics.customs.findings")}</FieldLabel>
            <Textarea id="insp-findings" name="findings" maxLength={4000} />
          </Field>
          <Field>
            <FieldLabel htmlFor="insp-fine">{t("logistics.customs.fine_amount")}</FieldLabel>
            <Input id="insp-fine" name="fine_amount" type="number" min="0" step="0.01" />
          </Field>
          <Field>
            <FieldLabel htmlFor="insp-fine-cur">{t("logistics.fields.currency")}</FieldLabel>
            <CurrencySelect id="insp-fine-cur" name="fine_currency" allowEmpty />
          </Field>
          <Field className="md:col-span-2">
            <FieldLabel htmlFor="insp-photo">{t("logistics.customs.inspection_photo")}</FieldLabel>
            <Input id="insp-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
          </Field>
          <Button type="submit" className="min-h-11 self-end md:col-span-2 md:justify-self-end" disabled={record.isPending}>{t("logistics.customs.record_inspection")}</Button>
        </form>
      ) : null}
      {(item.inspections ?? []).length > 0 ? (
        (item.inspections ?? []).map((row) => (
          <div key={row.id} className="rounded-xl border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <strong>{new Date(row.inspected_at).toLocaleString()}</strong>
              <Badge variant="secondary">{t(`logistics.customs.inspection.${row.inspection_type}`, row.inspection_type)}</Badge>
              <Badge variant={row.outcome === "passed" ? "default" : "destructive"}>{t(`logistics.customs.outcome_${row.outcome}`, row.outcome)}</Badge>
              {row.fine_amount ? <Badge variant="destructive">{row.fine_currency} {row.fine_amount}</Badge> : null}
            </div>
            {row.findings ? <p className="mt-2 text-muted-foreground">{row.findings}</p> : null}
            {row.inspector_name ? <p className="mt-1 text-xs text-muted-foreground">{row.inspector_name}</p> : null}
            {row.file_entry_id ? (
              <Button
                type="button" size="sm" variant="outline" className="mt-2"
                onClick={async () => {
                  const response = await logisticsApi.customsInspectionPhoto(item.id, row.id);
                  const url = URL.createObjectURL(response.data as Blob);
                  window.open(url, "_blank", "noopener");
                  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
                }}
              >
                {t("logistics.customs.view_inspection_photo")}
              </Button>
            ) : null}
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t("logistics.customs.no_inspections")}</p>
      )}
    </div>
  );
}

/** Broker and clearance to-dos for the case: collect originals, pay duties, arrange the delivery order. */
export function CustomsTasksPanel({ item, canEdit }: { item: CustomsCase; canEdit: boolean }) {
  const { t } = useTranslation();
  const action = useCustomsAction(item.id);
  const [assigneePickerVersion, setAssigneePickerVersion] = React.useState(0);
  const add = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.addCustomsTask(item.id, payload),
    onSuccess: action.refresh,
    onError: action.fail,
  });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => logisticsApi.updateCustomsTask(item.id, id, { status }),
    onSuccess: action.refresh,
    onError: action.fail,
  });
  const open = !["released", "cancelled"].includes(item.status);
  const poaExpired = item.power_of_attorney_expires_on ? new Date(item.power_of_attorney_expires_on) < new Date() : false;

  return (
    <div className="space-y-4">
      {action.error ? <Alert variant="destructive"><AlertDescription>{action.error}</AlertDescription></Alert> : null}
      {poaExpired && open ? (
        <Alert variant="destructive"><AlertDescription>{t("logistics.customs.poa_expired_warning")}</AlertDescription></Alert>
      ) : null}
      {canEdit && open ? (
        <form
          className="grid gap-3 md:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const value = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());
            add.mutate(
              {
                title: data.get("title"),
                assignee_id: value("assignee_id") ? Number(value("assignee_id")) : null,
                due_at: toUtcTimestamp(value("due_at")),
                notes: value("notes"),
              },
              { onSuccess: () => { form.reset(); setAssigneePickerVersion((version) => version + 1); } },
            );
          }}
        >
          <Field className="md:col-span-2">
            <FieldLabel htmlFor="task-title">{t("logistics.customs.task_title")}</FieldLabel>
            <Input id="task-title" name="title" required maxLength={200} list="customs-task-suggestions" />
            <datalist id="customs-task-suggestions">
              {["collect_originals", "pay_duties", "delivery_order", "book_inspection", "storage_extension"].map((key) => (
                <option key={key} value={t(`logistics.customs.task_suggestion.${key}`)} />
              ))}
            </datalist>
          </Field>
          <Field>
            <FieldLabel htmlFor="task-assignee">{t("logistics.customs.task_assignee")}</FieldLabel>
            <CustomsTaskAssigneePicker key={assigneePickerVersion} />
          </Field>
          <Field>
            <FieldLabel htmlFor="task-due">{t("logistics.customs.task_due")}</FieldLabel>
            <Input id="task-due" name="due_at" type="datetime-local" />
          </Field>
          <Button type="submit" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={add.isPending}>{t("logistics.customs.add_task")}</Button>
        </form>
      ) : null}
      {(item.tasks ?? []).length > 0 ? (
        (item.tasks ?? []).map((task) => (
          <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
            <div>
              <p className={task.status === "done" ? "font-semibold line-through" : "font-semibold"}>{task.title}</p>
              <p className="text-xs text-muted-foreground">
                {task.assignee_label ?? "—"}{task.due_at ? ` · ${new Date(task.due_at).toLocaleString()}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={task.status === "done" ? "default" : "secondary"}>{t(`logistics.customs.task_status.${task.status}`)}</Badge>
              {canEdit && task.status === "open" ? (
                <>
                  <Button type="button" size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: task.id, status: "done" })}>{t("logistics.customs.task_done")}</Button>
                  <Button type="button" size="sm" variant="ghost" disabled={update.isPending} onClick={() => update.mutate({ id: task.id, status: "cancelled" })}>{t("logistics.customs.task_cancel")}</Button>
                </>
              ) : null}
              {canEdit && task.status !== "open" ? (
                <Button type="button" size="sm" variant="ghost" disabled={update.isPending} onClick={() => update.mutate({ id: task.id, status: "open" })}>{t("logistics.customs.task_reopen")}</Button>
              ) : null}
            </div>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t("logistics.customs.no_tasks")}</p>
      )}
    </div>
  );
}

function CustomsTaskAssigneePicker() {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [selected, setSelected] = React.useState<{ id: number; name: string } | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const users = useQuery({
    queryKey: ["logistics", "customs", "task-assignees", debounced],
    queryFn: () => logisticsApi.customsTaskAssignees({ search: debounced || undefined, per_page: 50 })
      .then((response) => (response.data.data ?? []) as Array<{ id: number; name: string }>),
    staleTime: 30_000,
  });
  const options = [...(users.data ?? [])];
  if (selected && !options.some((user) => user.id === selected.id)) options.unshift(selected);

  return (
    <div className="space-y-2">
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("logistics.picker.search")}
        aria-label={t("logistics.picker.search")}
        autoComplete="off"
      />
      <NativeSelect
        id="task-assignee"
        name="assignee_id"
        value={selected ? String(selected.id) : ""}
        onChange={(event) => setSelected(options.find((user) => String(user.id) === event.target.value) ?? null)}
      >
        <option value="">{t("logistics.optional.none")}</option>
        {options.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
      </NativeSelect>
      {users.isFetching ? <p className="text-xs text-muted-foreground" role="status">{t("logistics.picker.loading")}</p> : null}
      {users.isError ? <p className="text-xs text-destructive" role="alert">{t("logistics.errors.customs")}</p> : null}
      {!users.isFetching && !users.isError && options.length === 0 ? (
        <p className="text-xs text-muted-foreground" role="status">{t("logistics.picker.no_results")}</p>
      ) : null}
    </div>
  );
}
