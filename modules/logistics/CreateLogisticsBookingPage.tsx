"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { SERVICE_TYPES, apiError, toUtcTimestamp } from "@/modules/logistics/constants";
import type { ForwardingJob, LogisticsReferences } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

type JobLeg = { id: number; sequence: number; status: string; booking_id?: number | null; origin_node?: { code?: string; name: string }; destination_node?: { code?: string; name: string }; transport_mode?: { name: string } };

/** Create a carrier booking straight from a forwarding job; pick the legs it covers to book truck / ocean / truck separately. */
export default function CreateLogisticsBookingPage() {
  const { t } = useTranslation(); const router = useRouter(); const params = useSearchParams();
  const [jobId, setJobId] = React.useState(params.get("job") ?? "");
  const [legIds, setLegIds] = React.useState<number[]>([]);
  const [equipment, setEquipment] = React.useState<Array<{ equipment_type_id: string; quantity: string }>>([]);
  const [error, setError] = React.useState("");
  const refs = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences) });
  const jobs = useQuery({ queryKey: ["logistics", "jobs", "booking-picker"], queryFn: () => logisticsApi.jobs({ per_page: 100 }).then((response) => (response.data.data ?? []) as ForwardingJob[]) });
  const job = useQuery({ queryKey: ["logistics", "job", Number(jobId)], queryFn: () => logisticsApi.job(Number(jobId)).then((response) => response.data.data as Omit<ForwardingJob, "legs"> & { legs?: JobLeg[] }), enabled: Boolean(jobId) });
  React.useEffect(() => { setLegIds([]); }, [jobId]);
  const legs = (job.data?.legs ?? []).filter((leg) => ["draft", "planned", "booking_requested", "booked", "ready"].includes(leg.status));
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createBooking(payload),
    onSuccess: (response) => { toast.success(t("logistics.bookings.created", "Booking created.")); router.push(`/dashboard/logistics/bookings/${response.data.data.id}`); },
    onError: (value) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))),
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget); const text = (name: string) => (data.get(name) ? String(data.get(name)) : null); const num = (name: string) => (data.get(name) ? Number(data.get(name)) : null);
    create.mutate({
      forwarding_job_id: Number(jobId), ...(legIds.length ? { leg_ids: legIds } : {}), provider_supplier_id: num("provider_supplier_id"), transport_mode_id: num("transport_mode_id"),
      service_type: text("service_type"), requested_departure_at: toUtcTimestamp(text("requested_departure_at")), requested_arrival_at: toUtcTimestamp(text("requested_arrival_at")),
      carrier_booking_reference: text("carrier_booking_reference"), cargo_cutoff_at: toUtcTimestamp(text("cargo_cutoff_at")), documentation_cutoff_at: toUtcTimestamp(text("documentation_cutoff_at")),
      equipment_request: equipment.filter((row) => row.equipment_type_id).map((row) => ({ equipment_type_id: Number(row.equipment_type_id), quantity: Number(row.quantity || 1) })),
      cargo_summary: text("cargo_summary"), notes: text("notes"),
    });
  };

  return <main className="flex flex-col gap-6">
    <header className="flex flex-col gap-2"><Button variant="link" asChild className="h-auto justify-start p-0"><Link href="/dashboard/logistics/bookings"><ArrowLeft data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.back_bookings", "Back to bookings")}</Link></Button><h1 className="text-3xl font-black tracking-tight">{t("logistics.bookings.create_title", "New booking")}</h1><p className="text-sm text-muted-foreground">{t("logistics.bookings.create_subtitle", "Reserve space with a carrier for a forwarding job. Create one booking per carrier or leg.")}</p></header>
    {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.validation_title")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
    <form onSubmit={submit} className="flex flex-col gap-6">
      <Card><CardHeader><CardTitle>{t("logistics.bookings.job_section", "Forwarding job")}</CardTitle></CardHeader><CardContent className="flex flex-col gap-4">
        <Field><FieldLabel htmlFor="booking-job">{t("logistics.fields.job")}</FieldLabel><NativeSelect id="booking-job" required value={jobId} onChange={(event) => setJobId(event.target.value)}><option value="">{t("common.select", "Select")}</option>{(jobs.data ?? []).filter((item) => !["closed", "cancelled", "delivered"].includes(item.status)).map((item) => <option key={item.id} value={item.id}>{item.job_number} — {item.customer?.name}</option>)}</NativeSelect></Field>
        {jobId && job.isLoading ? <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div> : null}
        {legs.length ? <fieldset className="flex flex-col gap-2"><legend className="text-sm font-semibold">{t("logistics.bookings.legs_covered", "Legs this booking covers")}</legend><FieldDescription>{t("logistics.bookings.legs_hint", "Leave empty to book the whole job. Choosing a leg moves it onto this booking.")}</FieldDescription>
          {legs.map((leg) => <label key={leg.id} className="flex min-h-11 items-center gap-3 rounded-lg border px-3 text-sm"><input type="checkbox" checked={legIds.includes(leg.id)} onChange={(event) => setLegIds(event.target.checked ? [...legIds, leg.id] : legIds.filter((id) => id !== leg.id))} /><span>#{leg.sequence} · {leg.origin_node?.code ?? leg.origin_node?.name} → {leg.destination_node?.code ?? leg.destination_node?.name}{leg.transport_mode ? ` · ${leg.transport_mode.name}` : ""}{leg.booking_id ? ` · ${t("logistics.bookings.already_on_booking", "already on a booking")}` : ""}</span></label>)}
        </fieldset> : null}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t("logistics.bookings.carrier_section", "Carrier and schedule")}</CardTitle></CardHeader><CardContent><FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
        <Field><FieldLabel htmlFor="booking-provider">{t("logistics.fields.provider")}</FieldLabel><NativeSelect id="booking-provider" name="provider_supplier_id"><option value="">{t("logistics.optional.any_provider")}</option>{refs.data?.suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
        <Field><FieldLabel htmlFor="booking-mode">{t("logistics.fields.mode")}</FieldLabel><NativeSelect id="booking-mode" name="transport_mode_id"><option value="">{t("logistics.bookings.mode_from_job", "Same as job / legs")}</option>{refs.data?.modes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
        <Field><FieldLabel htmlFor="booking-service">{t("logistics.fields.service")}</FieldLabel><NativeSelect id="booking-service" name="service_type"><option value="">{t("logistics.bookings.mode_from_job", "Same as job / legs")}</option>{SERVICE_TYPES.map((type) => <option key={type} value={type}>{t(`logistics.service_type.${type}`, type.replaceAll("_", " "))}</option>)}</NativeSelect></Field>
        <Field><FieldLabel htmlFor="booking-dep">{t("logistics.fields.requested_departure", "Requested departure")}</FieldLabel><Input id="booking-dep" name="requested_departure_at" type="datetime-local" /></Field>
        <Field><FieldLabel htmlFor="booking-arr">{t("logistics.fields.requested_arrival", "Requested arrival")}</FieldLabel><Input id="booking-arr" name="requested_arrival_at" type="datetime-local" /></Field>
        <Field><FieldLabel htmlFor="booking-ref">{t("logistics.fields.carrier_reference", "Carrier booking reference")}</FieldLabel><Input id="booking-ref" name="carrier_booking_reference" maxLength={120} /></Field>
        <Field><FieldLabel htmlFor="booking-cargo-cutoff">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</FieldLabel><Input id="booking-cargo-cutoff" name="cargo_cutoff_at" type="datetime-local" /></Field>
        <Field><FieldLabel htmlFor="booking-doc-cutoff">{t("logistics.fields.documentation_cutoff", "Documents cut-off")}</FieldLabel><Input id="booking-doc-cutoff" name="documentation_cutoff_at" type="datetime-local" /></Field>
      </FieldGroup></CardContent></Card>
      <Card><CardHeader><CardTitle>{t("logistics.bookings.equipment_section", "Equipment request")}</CardTitle><CardDescription>{t("logistics.bookings.equipment_hint", "Containers or equipment you are asking the carrier to provide.")}</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">
        {equipment.map((row, index) => <div key={index} className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]"><NativeSelect aria-label={t("logistics.fields.equipment_type", "Equipment type")} required value={row.equipment_type_id} onChange={(event) => setEquipment(equipment.map((item, position) => position === index ? { ...item, equipment_type_id: event.target.value } : item))}><option value="">{t("common.select", "Select")}</option>{refs.data?.equipment_types.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect><Input aria-label={t("logistics.fields.quantity", "Quantity")} type="number" min={1} max={999} value={row.quantity} onChange={(event) => setEquipment(equipment.map((item, position) => position === index ? { ...item, quantity: event.target.value } : item))} /><Button type="button" variant="outline" aria-label={t("logistics.actions.remove_line", "Remove line")} onClick={() => setEquipment(equipment.filter((_, position) => position !== index))}><Trash2 aria-hidden="true" /></Button></div>)}
        <div><Button type="button" variant="outline" onClick={() => setEquipment([...equipment, { equipment_type_id: "", quantity: "1" }])}><Plus data-icon="inline-start" aria-hidden="true" />{t("logistics.bookings.add_equipment", "Add equipment")}</Button></div>
      </CardContent></Card>
      <Card><CardContent className="grid gap-4 pt-6 md:grid-cols-2"><Field><FieldLabel htmlFor="booking-cargo">{t("logistics.fields.cargo_summary", "Cargo summary")}</FieldLabel><Textarea id="booking-cargo" name="cargo_summary" rows={3} maxLength={4000} /></Field><Field><FieldLabel htmlFor="booking-notes">{t("logistics.fields.notes", "Notes")}</FieldLabel><Textarea id="booking-notes" name="notes" rows={3} maxLength={4000} /></Field></CardContent></Card>
      <div className="flex justify-end"><Button type="submit" disabled={create.isPending || !jobId}>{create.isPending ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}{t("logistics.actions.create_booking", "Create booking")}</Button></div>
    </form>
  </main>;
}
