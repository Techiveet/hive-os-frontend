"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleDashed, CircleX, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import type { DocumentType, ForwardingJob, FreightDocument } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

function useDocumentAction() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const done = async (message: string) => {
    setError("");
    setNotice(message);
    await cache.invalidateQueries({ queryKey: ["logistics", "documents"] });
  };
  const fail = (value: unknown) => {
    setNotice("");
    setError((value as { response?: { data?: { message?: string } } }).response?.data?.message ?? t("logistics.errors.document_save"));
  };
  return { error, notice, done, fail };
}

const Feedback = ({ error, notice }: { error: string; notice: string }) => (
  <div aria-live="polite">
    {notice ? <Alert><AlertDescription>{notice}</AlertDescription></Alert> : null}
    {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
  </div>
);

const optional = (data: FormData, key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());
const optionalNumber = (data: FormData, key: string) => (optional(data, key) === null ? null : Number(optional(data, key)));

/** Dates, numbers, links to the job's records, key figures for cross-checking, and customer visibility. */
export function DocumentEditPanel({ item }: { item: FreightDocument }) {
  const { t } = useTranslation();
  const action = useDocumentAction();
  const job = useQuery({
    queryKey: ["logistics", "jobs", item.forwarding_job_id, "document-links"],
    queryFn: () => logisticsApi.job(item.forwarding_job_id as number).then((response) => response.data.data as ForwardingJob),
    enabled: Boolean(item.forwarding_job_id),
  });
  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.updateDocument(item.id, payload),
    onSuccess: () => action.done(t("logistics.messages.document_updated")),
    onError: action.fail,
  });
  const locked = ["cancelled", "superseded", "expired"].includes(item.status);
  const frozen = ["approved", "issued"].includes(item.status);
  const shareable = frozen;
  const data = item.structured_data ?? {};

  return (
    <form
      className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const figures = { gross_weight: optional(form, "gross_weight"), packages: optionalNumber(form, "packages"), total_value: optional(form, "total_value"), currency: optional(form, "currency")?.toUpperCase() ?? null };
        save.mutate({
          ...(frozen ? {} : {
            document_number: optional(form, "document_number"), issuer_name_snapshot: optional(form, "issuer"),
            issued_on: optional(form, "issued_on"), expires_on: optional(form, "expires_on"), original_copy: form.get("original_copy"),
            transport_leg_id: optionalNumber(form, "transport_leg_id"), booking_id: optionalNumber(form, "booking_id"),
            customs_case_id: optionalNumber(form, "customs_case_id"), equipment_id: optionalNumber(form, "equipment_id"),
          }),
          notes: optional(form, "notes"), visibility: form.get("visibility"),
          structured_data: Object.values(figures).some((value) => value !== null) ? figures : null,
        });
      }}
    >
      <div className="md:col-span-2 xl:col-span-4"><Feedback error={action.error} notice={action.notice} /></div>
      {frozen ? <p className="text-sm text-muted-foreground md:col-span-2 xl:col-span-4">{t("logistics.documents.frozen_note")}</p> : null}
      <Field>
        <FieldLabel htmlFor="doc-number">{t("logistics.fields.document_number")}</FieldLabel>
        <Input id="doc-number" name="document_number" defaultValue={item.document_number ?? ""} disabled={frozen || locked} maxLength={120} />
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-issuer">{t("logistics.fields.issuer")}</FieldLabel>
        <Input id="doc-issuer" name="issuer" defaultValue={item.issuer_name_snapshot ?? ""} disabled={frozen || locked} maxLength={180} />
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-issued">{t("logistics.documents.issued_on")}</FieldLabel>
        <Input id="doc-issued" name="issued_on" type="date" defaultValue={item.issued_on ?? ""} disabled={frozen || locked} />
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-expires">{t("logistics.documents.expires_on")}</FieldLabel>
        <Input id="doc-expires" name="expires_on" type="date" defaultValue={item.expires_on ?? ""} disabled={frozen || locked} />
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-copy">{t("logistics.fields.copy_type")}</FieldLabel>
        <NativeSelect id="doc-copy" name="original_copy" defaultValue={item.original_copy} disabled={frozen || locked}>
          <option value="copy">{t("logistics.documents.copy")}</option>
          <option value="original">{t("logistics.documents.original")}</option>
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-leg">{t("logistics.documents.link_leg")}</FieldLabel>
        <NativeSelect id="doc-leg" name="transport_leg_id" defaultValue={item.transport_leg_id ?? ""} disabled={frozen || locked}>
          <option value="">{t("logistics.optional.none")}</option>
          {(job.data?.legs ?? []).map((leg) => <option key={leg.id} value={leg.id}>#{leg.sequence} {leg.origin_node?.name} → {leg.destination_node?.name}</option>)}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-booking">{t("logistics.documents.link_booking")}</FieldLabel>
        <NativeSelect id="doc-booking" name="booking_id" defaultValue={item.booking_id ?? ""} disabled={frozen || locked}>
          <option value="">{t("logistics.optional.none")}</option>
          {(job.data?.bookings ?? []).map((booking) => <option key={booking.id} value={booking.id}>{booking.booking_number}</option>)}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-customs">{t("logistics.documents.link_customs")}</FieldLabel>
        <NativeSelect id="doc-customs" name="customs_case_id" defaultValue={item.customs_case_id ?? ""} disabled={frozen || locked}>
          <option value="">{t("logistics.optional.none")}</option>
          {(job.data?.customs_cases ?? []).map((customs) => <option key={customs.id} value={customs.id}>{customs.case_number}</option>)}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor="doc-equipment">{t("logistics.documents.link_container")}</FieldLabel>
        <NativeSelect id="doc-equipment" name="equipment_id" defaultValue={item.equipment_id ?? ""} disabled={frozen || locked}>
          <option value="">{t("logistics.optional.none")}</option>
          {(job.data?.equipment ?? []).map((assignment) => <option key={assignment.id} value={assignment.equipment_id}>{assignment.equipment?.identification_number ?? assignment.equipment_id}</option>)}
        </NativeSelect>
      </Field>
      <fieldset className="grid gap-4 md:col-span-2 xl:col-span-4 md:grid-cols-4">
        <legend className="text-sm font-semibold">{t("logistics.documents.key_figures")}</legend>
        <p className="text-xs text-muted-foreground md:col-span-4">{t("logistics.documents.key_figures_hint")}</p>
        <Field><FieldLabel htmlFor="doc-weight">{t("logistics.customs.gross_weight")}</FieldLabel><Input id="doc-weight" name="gross_weight" type="number" min="0" step="0.001" defaultValue={String(data.gross_weight ?? "")} disabled={locked} /></Field>
        <Field><FieldLabel htmlFor="doc-packages">{t("logistics.fields.packages")}</FieldLabel><Input id="doc-packages" name="packages" type="number" min="0" step="1" defaultValue={String(data.packages ?? "")} disabled={locked} /></Field>
        <Field><FieldLabel htmlFor="doc-value">{t("logistics.documents.total_value")}</FieldLabel><Input id="doc-value" name="total_value" type="number" min="0" step="0.01" defaultValue={String(data.total_value ?? "")} disabled={locked} /></Field>
        <Field><FieldLabel htmlFor="doc-currency">{t("logistics.fields.currency")}</FieldLabel><CurrencySelect id="doc-currency" name="currency" allowEmpty defaultValue={String(data.currency ?? "")} disabled={locked} /></Field>
      </fieldset>
      <Field>
        <FieldLabel htmlFor="doc-visibility">{t("logistics.documents.visibility")}</FieldLabel>
        <NativeSelect id="doc-visibility" name="visibility" defaultValue={item.visibility ?? "internal"} disabled={locked}>
          <option value="internal">{t("logistics.documents.visibility_internal")}</option>
          <option value="customer_visible" disabled={!shareable}>{t("logistics.documents.visibility_customer")}</option>
        </NativeSelect>
        <p className="text-xs text-muted-foreground">{shareable ? t("logistics.documents.visibility_hint") : t("logistics.documents.visibility_locked")}</p>
      </Field>
      <Field className="md:col-span-2 xl:col-span-3">
        <FieldLabel htmlFor="doc-notes">{t("logistics.fields.notes")}</FieldLabel>
        <Textarea id="doc-notes" name="notes" defaultValue={item.notes ?? ""} maxLength={5000} disabled={locked} />
      </Field>
      {!locked ? <Button type="submit" className="min-h-11 md:col-span-2 xl:col-span-4 md:justify-self-end" disabled={save.isPending}>{t("logistics.documents.save_details")}</Button> : null}
    </form>
  );
}

/** Release of the original set: how many, who holds them, and whether it was by original, telex or seaway bill. */
export function DocumentReleasePanel({ item }: { item: FreightDocument }) {
  const { t } = useTranslation();
  const action = useDocumentAction();
  const release = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.releaseDocument(item.id, payload),
    onSuccess: () => action.done(t("logistics.documents.release_saved")),
    onError: action.fail,
  });
  return (
    <div className="space-y-3">
      <Feedback error={action.error} notice={action.notice} />
      {item.released_at ? (
        <p className="text-sm">
          <Badge>{t(`logistics.documents.release_${item.release_type}`)}</Badge>{" "}
          {item.originals_issued ? `${item.originals_issued} ${t("logistics.documents.originals")} · ` : ""}
          {item.original_holder_name ?? "—"} · {new Date(item.released_at).toLocaleString()}
        </p>
      ) : null}
      <form
        className="grid gap-3 md:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          release.mutate({
            release_type: data.get("release_type"), originals_issued: optionalNumber(data, "originals_issued"),
            original_holder_name: optional(data, "original_holder_name"), release_notes: optional(data, "release_notes"),
          });
        }}
      >
        <Field>
          <FieldLabel htmlFor="rel-type">{t("logistics.documents.release_type")}</FieldLabel>
          <NativeSelect id="rel-type" name="release_type" defaultValue={item.release_type ?? "original"}>
            {["original", "telex", "seaway", "electronic"].map((value) => <option key={value} value={value}>{t(`logistics.documents.release_${value}`)}</option>)}
          </NativeSelect>
        </Field>
        <Field><FieldLabel htmlFor="rel-count">{t("logistics.documents.originals")}</FieldLabel><Input id="rel-count" name="originals_issued" type="number" min={1} max={9} defaultValue={item.originals_issued ?? 3} /></Field>
        <Field><FieldLabel htmlFor="rel-holder">{t("logistics.documents.holder")}</FieldLabel><Input id="rel-holder" name="original_holder_name" maxLength={160} defaultValue={item.original_holder_name ?? ""} /></Field>
        <Field><FieldLabel htmlFor="rel-notes">{t("logistics.fields.notes")}</FieldLabel><Input id="rel-notes" name="release_notes" maxLength={2000} /></Field>
        <Button type="submit" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={release.isPending}>{t("logistics.documents.record_release")}</Button>
      </form>
    </div>
  );
}

/** Emails the current version to customer, carrier or broker and keeps a log of every send. */
export function DocumentSharePanel({ item }: { item: FreightDocument }) {
  const { t } = useTranslation();
  const action = useDocumentAction();
  const share = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.shareDocument(item.id, payload),
    onSuccess: () => action.done(t("logistics.documents.share_done")),
    onError: action.fail,
  });
  const allowed = ["approved", "issued"].includes(item.status) && item.current_version > 0;
  return (
    <div className="space-y-3">
      <Feedback error={action.error} notice={action.notice} />
      {allowed ? (
        <form
          className="grid gap-3 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const emails = String(data.get("emails") ?? "").split(/[\s,;]+/).filter(Boolean);
            share.mutate(
              { recipients: emails.map((email) => ({ email })), subject: data.get("subject"), message: optional(data, "message") },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <Field className="md:col-span-2">
            <FieldLabel htmlFor="share-emails">{t("logistics.documents.share_to")}</FieldLabel>
            <Input id="share-emails" name="emails" required placeholder="name@example.com, other@example.com" />
          </Field>
          <Field className="md:col-span-2">
            <FieldLabel htmlFor="share-subject">{t("logistics.documents.share_subject")}</FieldLabel>
            <Input id="share-subject" name="subject" required maxLength={255} defaultValue={`${item.type?.name ?? ""} ${item.document_number ?? item.document_record_number}`.trim()} />
          </Field>
          <Field className="md:col-span-2">
            <FieldLabel htmlFor="share-message">{t("logistics.documents.share_message")}</FieldLabel>
            <Textarea id="share-message" name="message" maxLength={5000} />
          </Field>
          <Button type="submit" className="min-h-11 md:col-span-2 md:justify-self-end" disabled={share.isPending}>{t("logistics.documents.share_send")}</Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">{t("logistics.documents.share_locked")}</p>
      )}
      {(item.shares ?? []).length > 0 ? (
        <div className="min-w-0 overflow-x-auto" tabIndex={0}>
          <table className="w-full text-sm">
            <caption className="sr-only">{t("logistics.documents.share_log")}</caption>
            <thead><tr className="text-left text-xs uppercase text-muted-foreground"><th scope="col" className="py-2 pr-3">{t("logistics.documents.share_to")}</th><th scope="col" className="py-2 pr-3">{t("logistics.fields.version")}</th><th scope="col" className="py-2 pr-3">{t("logistics.fields.status")}</th><th scope="col" className="py-2">{t("logistics.documents.sent_at")}</th></tr></thead>
            <tbody>
              {(item.shares ?? []).map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="py-2 pr-3">{row.recipient_email}</td>
                  <td className="py-2 pr-3">{row.version}</td>
                  <td className="py-2 pr-3"><Badge variant={row.status === "sent" ? "default" : "destructive"}>{t(`logistics.documents.share_${row.status}`)}</Badge></td>
                  <td className="py-2">{row.sent_at ? new Date(row.sent_at).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

interface Requirements {
  direction: string | null;
  mode: string | null;
  requirements: { key: string; required: boolean; state: "complete" | "in_progress" | "missing"; document_id: number | null }[];
  missing_required: number;
  pending_approval_required?: number;
}
interface CrossSource {
  key: string;
  kind: "job" | "document";
  label: string;
  document_type: string | null;
  reference: string | null;
  document_id: number | null;
  value: string;
}
interface CrossFinding {
  document_type: string;
  reference: string | null;
  document_id: number | null;
  value: string;
  baseline_value: string;
  baseline_label: string;
  difference: string;
  percent: number | null;
  direction: "higher" | "lower";
  unit: string;
}
interface CrossMetric {
  metric: string;
  unit: string;
  job_cargo: string | null;
  sources: CrossSource[];
  matches: boolean;
  discrepancies: CrossFinding[];
}
interface CrossCheck { sources: string[]; metrics?: CrossMetric[]; discrepancies: { metric: string; values: Record<string, string> }[] }

const formatFigure = (value: string | null | undefined, unit?: string) => {
  if (value == null || value === "") return "—";
  const number = Number(value);
  const shown = Number.isFinite(number) ? number.toLocaleString(undefined, { maximumFractionDigits: 4 }) : value;
  return unit ? `${shown} ${unit}` : shown;
};

/** For one job: which documents it needs, what is on file, and whether the figures agree. */
export function JobDocumentChecks({ jobId }: { jobId: number }) {
  const { t } = useTranslation();
  const requirements = useQuery({
    queryKey: ["logistics", "documents", "requirements", jobId],
    queryFn: () => logisticsApi.documentRequirements(jobId).then((response) => response.data.data as Requirements),
  });
  const cross = useQuery({
    queryKey: ["logistics", "documents", "cross-check", jobId],
    queryFn: () => logisticsApi.documentCrossCheck(jobId).then((response) => response.data.data as CrossCheck),
  });
  const icon = (state: string) => state === "complete" ? <CircleCheck aria-hidden="true" className="text-primary" /> : state === "in_progress" ? <CircleDashed aria-hidden="true" /> : <CircleX aria-hidden="true" className="text-destructive" />;
  const stateLabel = (state: string) => {
    if (state === "complete") return t("logistics.documents.state_complete", "Complete");
    if (state === "in_progress") return t("logistics.documents.state_in_progress", "On file — pending approval");
    return t("logistics.documents.state_missing", "Missing");
  };
  const metrics = cross.data?.metrics ?? [];
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold">
          {t("logistics.documents.required_title")}
          {requirements.data && requirements.data.missing_required > 0 ? <Badge className="ml-2" variant="destructive">{requirements.data.missing_required} {t("logistics.documents.missing", "missing")}</Badge> : null}
          {requirements.data && (requirements.data.pending_approval_required ?? 0) > 0 ? <Badge className="ml-2" variant="secondary">{requirements.data.pending_approval_required} {t("logistics.documents.pending_approval", "awaiting approval")}</Badge> : null}
        </p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {(requirements.data?.requirements ?? []).map((row) => (
            <li key={row.key} className="flex items-center gap-2 text-sm">
              {icon(row.state)}
              <span>{t(`logistics.documents.req.${row.key}`)}</span>
              {!row.required ? <Badge variant="outline">{t("logistics.documents.optional_doc")}</Badge> : null}
              <span className="text-xs text-muted-foreground">{stateLabel(row.state)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-sm font-semibold">{t("logistics.documents.cross_check_title")}</p>
        {cross.isLoading ? <p className="mt-1 text-sm text-muted-foreground">{t("logistics.loading")}</p> : metrics.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">{t("logistics.documents.cross_check_ok")}</p>
        ) : metrics.map((metric) => (
          <div key={metric.metric} className="mt-3 overflow-x-auto rounded-xl border">
            <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
              <p className="text-sm font-semibold">{t(`logistics.documents.metric_${metric.metric}`)}</p>
              <Badge variant={metric.matches ? "secondary" : "destructive"}>{metric.matches ? t("logistics.documents.cross_match", "Match") : t("logistics.documents.cross_differs", "Differs")}</Badge>
            </div>
            <table className="w-full text-sm">
              <caption className="sr-only">{t(`logistics.documents.metric_${metric.metric}`)}</caption>
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground">
                  <th scope="col" className="px-3 py-2">{t("logistics.documents.cross_source", "Source")}</th>
                  <th scope="col" className="px-3 py-2">{t("logistics.fields.document_type")}</th>
                  <th scope="col" className="px-3 py-2">{t("logistics.documents.cross_reference", "Reference")}</th>
                  <th scope="col" className="px-3 py-2">{t("logistics.documents.cross_value", "Value")}</th>
                  <th scope="col" className="px-3 py-2">{t("logistics.documents.cross_result", "Result")}</th>
                </tr>
              </thead>
              <tbody>
                {metric.sources.map((source) => {
                  const finding = metric.discrepancies.find((row) => source.document_id != null && row.document_id === source.document_id);
                  const result = source.kind === "job"
                    ? t("logistics.documents.cross_baseline", "Job cargo")
                    : finding
                      ? t("logistics.documents.cross_differs", "Differs")
                      : t("logistics.documents.cross_match", "Match");
                  return (
                    <tr key={source.key} className="border-t">
                      <th scope="row" className="px-3 py-2 text-left font-medium">{source.kind === "job" ? t("logistics.documents.cross_job_cargo", "Job cargo") : source.document_type ?? source.label}</th>
                      <td className="px-3 py-2">{source.document_type ?? "—"}</td>
                      <td className="px-3 py-2 font-mono">{source.reference ?? "—"}</td>
                      <td className="px-3 py-2 tabular-nums">{formatFigure(source.value, metric.unit)}</td>
                      <td className="px-3 py-2">{result}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {metric.discrepancies.map((finding) => {
              const amount = formatFigure(String(Math.abs(Number(finding.difference))), finding.unit);
              const percent = finding.percent == null ? "" : ` (${Math.abs(finding.percent)}%)`;
              const name = [finding.document_type, finding.reference].filter(Boolean).join(" ");
              return (
                <Alert key={`${metric.metric}-${finding.reference}-${finding.document_type}`} variant="destructive" className="m-3">
                  <TriangleAlert aria-hidden="true" />
                  <AlertDescription>
                    {name}: {amount} {finding.direction === "higher" ? t("logistics.documents.cross_higher", "higher") : t("logistics.documents.cross_lower", "lower")}{percent} {t("logistics.documents.cross_than", "than")} {finding.baseline_label} ({formatFigure(finding.baseline_value, finding.unit)}).
                  </AlertDescription>
                </Alert>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Manage the catalogue of document types (add your own, rename, deactivate). */
export function DocumentTypesPanel() {
  const { t } = useTranslation();
  const action = useDocumentAction();
  const cache = useQueryClient();
  const types = useQuery({
    queryKey: ["logistics", "document-types", "all"],
    queryFn: () => logisticsApi.documentTypes({ include_inactive: true }).then((response) => (response.data.data ?? []) as DocumentType[]),
  });
  const refresh = async (message: string) => {
    await cache.invalidateQueries({ queryKey: ["logistics", "document-types"] });
    await action.done(message);
  };
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createDocumentType(payload),
    onSuccess: () => refresh(t("logistics.documents.type_created")),
    onError: action.fail,
  });
  const toggle = useMutation({
    mutationFn: (type: DocumentType) => logisticsApi.updateDocumentType(type.id, { is_active: !(type.is_active ?? true) }),
    onSuccess: () => refresh(t("logistics.documents.type_updated")),
    onError: action.fail,
  });
  return (
    <div className="space-y-4">
      <Feedback error={action.error} notice={action.notice} />
      <form
        className="grid gap-3 md:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          create.mutate(
            { code: String(data.get("code") ?? "").trim().toLowerCase(), name: data.get("name"), category: data.get("category"), mode_code: optional(data, "mode_code") },
            { onSuccess: () => form.reset() },
          );
        }}
      >
        <Field><FieldLabel htmlFor="type-code">{t("logistics.documents.type_code")}</FieldLabel><Input id="type-code" name="code" required pattern="[a-z0-9_]+" maxLength={60} /></Field>
        <Field><FieldLabel htmlFor="type-name">{t("logistics.fields.name")}</FieldLabel><Input id="type-name" name="name" required maxLength={160} /></Field>
        <Field>
          <FieldLabel htmlFor="type-category">{t("logistics.documents.type_category")}</FieldLabel>
          <NativeSelect id="type-category" name="category" defaultValue="other">{["commercial", "transport", "customs", "warehouse", "operations", "other"].map((value) => <option key={value} value={value}>{t(`logistics.documents.category_${value}`)}</option>)}</NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="type-mode">{t("logistics.documents.type_mode")}</FieldLabel>
          <NativeSelect id="type-mode" name="mode_code" defaultValue=""><option value="">{t("logistics.documents.any_mode")}</option>{["OCEAN", "AIR", "ROAD", "RAIL"].map((value) => <option key={value} value={value}>{value}</option>)}</NativeSelect>
        </Field>
        <Button type="submit" className="min-h-11 self-end" disabled={create.isPending}>{t("logistics.documents.add_type")}</Button>
      </form>
      <ul className="divide-y rounded-xl border text-sm">
        {(types.data ?? []).map((type) => (
          <li key={type.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <span><strong>{type.name}</strong> <code className="text-xs text-muted-foreground">{type.code}</code> · {t(`logistics.documents.category_${type.category}`, type.category)}{type.mode_code ? ` · ${type.mode_code}` : ""}</span>
            <span className="flex items-center gap-2">
              {type.is_system ? <Badge variant="outline">{t("logistics.documents.system_type")}</Badge> : null}
              <Badge variant={type.is_active === false ? "outline" : "secondary"}>{type.is_active === false ? t("logistics.free_time_rules.inactive") : t("logistics.free_time_rules.active")}</Badge>
              <Button type="button" size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(type)}>
                {type.is_active === false ? t("logistics.free_time_rules.activate") : t("logistics.free_time_rules.deactivate")}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
