"use client";

import Link from "next/link";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarCheck, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import { BOOKING_TRANSITIONS, apiError, toLocalInput, toUtcTimestamp } from "@/modules/logistics/constants";
import type { Booking, LogisticsReferences } from "@/modules/logistics/types";
import BookingRequestPanel from "@/modules/logistics/BookingRequestPanel";
import { useTranslation } from "@/store/use-translation";

export default function LogisticsBookingDetailPage({ bookingId }: { bookingId: string }) {
  const id = Number(bookingId); const { t } = useTranslation(); const cache = useQueryClient(); const { hasAnyPermission } = usePermissions();
  const [error, setError] = React.useState(""); const [nextStatus, setNextStatus] = React.useState("");
  const query = useQuery({ queryKey: ["logistics", "booking", id], queryFn: () => logisticsApi.booking(id).then((response) => response.data.data as Booking), enabled: Number.isInteger(id) });
  const refsQuery = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences) });
  const canUpdate = hasAnyPermission(["update_logistics_bookings", "confirm_logistics_bookings", "manage_logistics"]);
  const canAmend = hasAnyPermission(["amend_logistics_bookings", "manage_logistics"]);
  const refresh = async () => { await cache.invalidateQueries({ queryKey: ["logistics", "booking", id] }); await cache.invalidateQueries({ queryKey: ["logistics", "bookings"] }); await cache.invalidateQueries({ queryKey: ["logistics", "job"] }); };
  const fail = (value: unknown) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved.")));
  const transition = useMutation({ mutationFn: (payload: Record<string, unknown>) => logisticsApi.transitionBooking(id, payload), onSuccess: async () => { setError(""); setNextStatus(""); await refresh(); toast.success(t("logistics.bookings.updated")); }, onError: fail });
  const amend = useMutation({ mutationFn: (payload: Record<string, unknown>) => logisticsApi.amendBooking(id, payload), onSuccess: async () => { setError(""); await refresh(); toast.success(t("logistics.bookings.amendment_saved")); }, onError: fail });

  if (query.isLoading) return <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div>;
  if (query.isError || !query.data) return <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.booking")}</AlertDescription></Alert>;
  const booking = query.data; const refs = refsQuery.data;
  const fmt = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");
  const allowed = BOOKING_TRANSITIONS[booking.status] ?? [];
  const confirmedLifecycle = booking.status === "confirmed" || booking.status === "amended";
  const availableTransitions = confirmedLifecycle ? allowed.filter((value) => value !== "confirmed") : allowed;
  const closing = nextStatus === "cancelled" || nextStatus === "rejected";
  const equipmentName = (equipmentId: number) => refs?.equipment_types.find((item) => item.id === equipmentId)?.name ?? `#${equipmentId}`;
  const amendmentLabels: Record<string, string> = {
    carrier_booking_reference: t("logistics.fields.carrier_reference", "Carrier booking reference"),
    provider_supplier_id: t("logistics.fields.provider", "Provider"),
    transport_mode_id: t("logistics.fields.mode", "Transport mode"),
    origin_node_id: t("logistics.fields.origin", "Origin"),
    destination_node_id: t("logistics.fields.destination", "Destination"),
    service_type: t("logistics.fields.service", "Service"),
    confirmed_departure_at: t("logistics.fields.confirmed_departure", "Confirmed departure"),
    confirmed_arrival_at: t("logistics.fields.confirmed_arrival", "Confirmed arrival"),
    cargo_cutoff_at: t("logistics.fields.cargo_cutoff", "Cargo cut-off"),
    documentation_cutoff_at: t("logistics.fields.documentation_cutoff", "Documents cut-off"),
    equipment_request: t("logistics.bookings.equipment_section", "Equipment request"),
  };
  const amendmentFieldLabel = (key: string) => amendmentLabels[key] ?? key.replaceAll("_", " ");
  const amendmentValue = (key: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "string" && key.endsWith("_at")) return fmt(value);
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
    return JSON.stringify(value) ?? String(value);
  };

  const submitTransition = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget); const text = (name: string) => (data.get(name) ? String(data.get(name)) : null);
    // Blank fields are omitted, never sent as null, so a status change can't wipe stored dates or references.
    const payload: Record<string, unknown> = { status: nextStatus, lock_version: booking.lock_version };
    for (const name of ["carrier_booking_reference", "reason", "notes"]) { const value = text(name); if (value) payload[name] = value; }
    for (const name of ["confirmed_departure_at", "confirmed_arrival_at", "cargo_cutoff_at", "documentation_cutoff_at"]) { const value = text(name); if (value) payload[name] = toUtcTimestamp(value); }
    if (closing && text("cancellation_fee_amount")) { payload.cancellation_fee_amount = text("cancellation_fee_amount"); payload.cancellation_fee_currency = text("cancellation_fee_currency"); }
    transition.mutate(payload);
  };
  const submitAmendment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget); const text = (name: string) => (data.get(name) ? String(data.get(name)) : null);
    const payload: Record<string, unknown> = { reason: text("reason"), lock_version: booking.lock_version };
    for (const name of ["carrier_booking_reference"]) { const value = text(name); if (value) payload[name] = value; }
    for (const name of ["confirmed_departure_at", "confirmed_arrival_at", "cargo_cutoff_at", "documentation_cutoff_at"]) { const value = text(name); if (value) payload[name] = toUtcTimestamp(value); }
    if (data.get("provider_supplier_id")) payload.provider_supplier_id = Number(data.get("provider_supplier_id"));
    amend.mutate(payload);
  };

  return <main className="flex flex-col gap-6">
    <header className="flex flex-col gap-2"><Button variant="link" asChild className="h-auto justify-start p-0"><Link href="/dashboard/logistics/bookings"><ArrowLeft data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.back_bookings")}</Link></Button>
      <div className="flex flex-wrap items-center gap-3"><h1 className="font-mono text-3xl font-black tracking-tight">{booking.booking_number}</h1><Badge variant={booking.status === "confirmed" ? "default" : "secondary"}>{t(`logistics.status.${booking.status}`)}</Badge></div></header>
    {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title", "Action failed")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
    <Tabs defaultValue="overview">
      <TabsList className="w-full justify-start overflow-x-auto"><TabsTrigger value="overview">{t("logistics.bookings.summary")}</TabsTrigger><TabsTrigger value="confirmation">{t("logistics.bookings.confirmation")}</TabsTrigger><TabsTrigger value="amendments">{t("logistics.bookings.amendments")}</TabsTrigger></TabsList>
      <TabsContent value="overview"><div className="flex flex-col gap-4"><Card><CardHeader><CardTitle>{t("logistics.bookings.summary")}</CardTitle><CardDescription>{booking.forwarding_job ? <Link className="underline underline-offset-4" href={`/dashboard/logistics/jobs/${booking.forwarding_job.id}`}>{booking.forwarding_job.job_number}</Link> : t("logistics.bookings.no_job", "No linked job")}</CardDescription></CardHeader><CardContent>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {([["logistics.fields.customer", booking.customer?.name], ["logistics.fields.provider", booking.provider?.name], ["logistics.fields.mode", booking.transport_mode?.name], ["logistics.fields.route", `${booking.origin_node?.name ?? "—"} → ${booking.destination_node?.name ?? "—"}`], ["logistics.fields.service", booking.service_type?.replaceAll("_", " ")],
            ["logistics.fields.requested_departure", fmt(booking.requested_departure_at)], ["logistics.fields.requested_arrival", fmt(booking.requested_arrival_at)]] as Array<[string, string | null | undefined]>).map(([label, value]) => <div key={label}><dt className="text-xs uppercase text-muted-foreground">{t(label)}</dt><dd className="font-semibold">{value || "—"}</dd></div>)}
        </dl>
        {booking.equipment_request?.length ? <p className="mt-4 text-sm"><span className="font-semibold">{t("logistics.bookings.equipment_section", "Equipment request")}: </span>{booking.equipment_request.map((row) => `${row.quantity} × ${equipmentName(row.equipment_type_id)}`).join(", ")}</p> : null}
        {booking.cargo_summary ? <p className="mt-2 text-sm">{booking.cargo_summary}</p> : null}
        {booking.status_reason ? <Alert className="mt-4"><AlertTitle>{t("logistics.bookings.status_reason", "Reason")}</AlertTitle><AlertDescription>{booking.status_reason}{booking.cancellation_fee_amount ? ` — ${t("logistics.bookings.cancellation_fee", "Cancellation fee")}: ${booking.cancellation_fee_amount} ${booking.cancellation_fee_currency ?? ""}` : ""}</AlertDescription></Alert> : null}
      </CardContent></Card>
      {booking.legs?.length ? <Card><CardHeader><CardTitle>{t("logistics.bookings.legs_covered", "Legs this booking covers")}</CardTitle></CardHeader><CardContent><ol className="flex flex-col gap-2">{booking.legs.map((leg) => <li key={leg.id} className="rounded-lg border p-3 text-sm">#{leg.sequence} · {leg.origin_node?.code ?? leg.origin_node?.name} → {leg.destination_node?.code ?? leg.destination_node?.name}{leg.transport_mode ? ` · ${leg.transport_mode.name}` : ""} · <Badge variant="secondary">{t(`logistics.status.${leg.status}`, leg.status.replaceAll("_", " "))}</Badge></li>)}</ol></CardContent></Card> : null}</div></TabsContent>
      <TabsContent value="confirmation"><div className="flex flex-col gap-4">
        <Card><CardHeader><CardTitle>{t("logistics.booking_request.current_confirmation", "Current carrier confirmation")}</CardTitle><CardDescription>{t("logistics.booking_request.current_confirmation_description", "The values below reflect the current booking, including any applied amendments.")}</CardDescription></CardHeader><CardContent>
          <div className="rounded-lg border bg-muted/30 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("logistics.booking_request.current_reference", "Current carrier booking reference")}</p>
            <p className="mt-1 break-all font-mono text-2xl font-bold">{booking.carrier_booking_reference || "—"}</p>
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.confirmed_departure")}</dt><dd className="font-semibold">{fmt(booking.confirmed_departure_at)}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.confirmed_arrival")}</dt><dd className="font-semibold">{fmt(booking.confirmed_arrival_at)}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</dt><dd className="font-semibold">{fmt(booking.cargo_cutoff_at)}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.documentation_cutoff", "Documents cut-off")}</dt><dd className="font-semibold">{fmt(booking.documentation_cutoff_at)}</dd></div>
          </dl>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>{confirmedLifecycle ? t("logistics.booking_request.status_actions", "Update booking status") : t("logistics.booking_request.confirmation_actions", "Update booking status or carrier confirmation")}</CardTitle><CardDescription>{confirmedLifecycle ? t("logistics.booking_request.confirmed_read_only", "Carrier confirmation details are read-only. Use Amendments to change confirmed booking details.") : t("logistics.bookings.confirmation_description")}</CardDescription></CardHeader><CardContent>
        {canUpdate && availableTransitions.length ? <form key={`${booking.id}-${booking.lock_version}`} onSubmit={submitTransition} className="flex flex-col gap-4">
          <FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
            <Field><FieldLabel htmlFor="booking-next">{t("logistics.fields.status")}</FieldLabel><NativeSelect id="booking-next" required value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}><option value="">{t("common.select", "Select")}</option>{availableTransitions.map((value) => <option key={value} value={value}>{t(`logistics.status.${value}`)}</option>)}</NativeSelect></Field>
            {confirmedLifecycle ? null : <>
              <Field><FieldLabel htmlFor="booking-carrier-ref">{t("logistics.fields.carrier_reference")}</FieldLabel><Input id="booking-carrier-ref" name="carrier_booking_reference" maxLength={120} defaultValue={booking.carrier_booking_reference ?? ""} required={nextStatus === "confirmed" && !booking.carrier_booking_reference} /></Field>
              <Field><FieldLabel htmlFor="booking-conf-dep">{t("logistics.fields.confirmed_departure")}</FieldLabel><Input id="booking-conf-dep" name="confirmed_departure_at" type="datetime-local" defaultValue={toLocalInput(booking.confirmed_departure_at)} /></Field>
              <Field><FieldLabel htmlFor="booking-conf-arr">{t("logistics.fields.confirmed_arrival")}</FieldLabel><Input id="booking-conf-arr" name="confirmed_arrival_at" type="datetime-local" defaultValue={toLocalInput(booking.confirmed_arrival_at)} /></Field>
              <Field><FieldLabel htmlFor="booking-cargo-cut">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</FieldLabel><Input id="booking-cargo-cut" name="cargo_cutoff_at" type="datetime-local" defaultValue={toLocalInput(booking.cargo_cutoff_at)} /></Field>
              <Field><FieldLabel htmlFor="booking-doc-cut">{t("logistics.fields.documentation_cutoff", "Documents cut-off")}</FieldLabel><Input id="booking-doc-cut" name="documentation_cutoff_at" type="datetime-local" defaultValue={toLocalInput(booking.documentation_cutoff_at)} /></Field>
            </>}
            {closing ? <><Field className="md:col-span-2"><FieldLabel htmlFor="booking-reason">{t("logistics.bookings.status_reason", "Reason")}</FieldLabel><Textarea id="booking-reason" name="reason" rows={2} required maxLength={2000} /></Field>
              <Field><FieldLabel htmlFor="booking-fee">{t("logistics.bookings.cancellation_fee", "Cancellation fee")}</FieldLabel><div className="grid grid-cols-[1fr_7.5rem] gap-2"><Input id="booking-fee" name="cancellation_fee_amount" inputMode="decimal" /><CurrencySelect aria-label={t("logistics.fields.currency")} name="cancellation_fee_currency" defaultValue="USD" /></div><FieldDescription>{t("logistics.bookings.fee_hint", "Leave empty if the carrier charges nothing.")}</FieldDescription></Field></> : null}
            <Field className="md:col-span-2"><FieldLabel htmlFor="booking-notes">{t("logistics.fields.notes")}</FieldLabel><Textarea id="booking-notes" name="notes" rows={2} defaultValue={booking.notes ?? ""} maxLength={4000} /></Field>
          </FieldGroup>
          <div className="flex justify-end"><Button type="submit" disabled={transition.isPending || !nextStatus}>{transition.isPending ? <Spinner data-icon="inline-start" /> : <CalendarCheck data-icon="inline-start" aria-hidden="true" />}{t("logistics.actions.update_booking")}</Button></div></form>
          : <p className="text-sm text-muted-foreground">{availableTransitions.length ? t("logistics.bookings.no_permission", "You do not have permission to change this booking.") : t("logistics.bookings.final_status", "This booking is in a final status.")}</p>}
        </CardContent></Card>
        <BookingRequestPanel bookingId={booking.id} status={booking.status} currentReference={booking.carrier_booking_reference} canSend={canUpdate} />
      </div></TabsContent>
      <TabsContent value="amendments"><div className="flex flex-col gap-4">
        {canAmend && ["confirmed", "amended"].includes(booking.status) ? <Card><CardHeader><CardTitle>{t("logistics.bookings.new_amendment")}</CardTitle><CardDescription>{t("logistics.bookings.new_amendment_description")} {t("logistics.bookings.amend_blank_hint", "Fields left blank stay unchanged.")}</CardDescription></CardHeader><CardContent>
          <form key={`${booking.id}-${booking.lock_version}`} onSubmit={submitAmendment} className="flex flex-col gap-4"><FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
            <Field><FieldLabel htmlFor="amend-provider">{t("logistics.fields.provider")}</FieldLabel><NativeSelect id="amend-provider" name="provider_supplier_id" defaultValue=""><option value="">{t("logistics.bookings.keep_current", "Keep current")}</option>{refs?.suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
            <Field><FieldLabel htmlFor="amend-ref">{t("logistics.fields.carrier_reference")}</FieldLabel><Input id="amend-ref" name="carrier_booking_reference" placeholder={booking.carrier_booking_reference ?? ""} /></Field>
            <Field><FieldLabel htmlFor="amend-dep">{t("logistics.fields.confirmed_departure")}</FieldLabel><Input id="amend-dep" name="confirmed_departure_at" type="datetime-local" defaultValue={toLocalInput(booking.confirmed_departure_at)} /></Field>
            <Field><FieldLabel htmlFor="amend-arr">{t("logistics.fields.confirmed_arrival")}</FieldLabel><Input id="amend-arr" name="confirmed_arrival_at" type="datetime-local" defaultValue={toLocalInput(booking.confirmed_arrival_at)} /></Field>
            <Field><FieldLabel htmlFor="amend-cargo">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</FieldLabel><Input id="amend-cargo" name="cargo_cutoff_at" type="datetime-local" defaultValue={toLocalInput(booking.cargo_cutoff_at)} /></Field>
            <Field><FieldLabel htmlFor="amend-doc">{t("logistics.fields.documentation_cutoff", "Documents cut-off")}</FieldLabel><Input id="amend-doc" name="documentation_cutoff_at" type="datetime-local" defaultValue={toLocalInput(booking.documentation_cutoff_at)} /></Field>
            <Field className="md:col-span-2"><FieldLabel htmlFor="amend-reason">{t("logistics.fields.reason")}</FieldLabel><Input id="amend-reason" name="reason" required maxLength={2000} /></Field></FieldGroup>
            <div className="flex justify-end"><Button type="submit" disabled={amend.isPending}>{amend.isPending ? <Spinner data-icon="inline-start" /> : <PencilLine data-icon="inline-start" aria-hidden="true" />}{t("logistics.actions.submit_amendment")}</Button></div></form></CardContent></Card> : null}
        {booking.amendments?.length ? <ol className="flex flex-col gap-3">{booking.amendments.map((item) => {
          const fields = [...new Set([...Object.keys(item.previous_values ?? {}), ...Object.keys(item.new_values ?? {})])];
          return <li key={item.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">{t("logistics.fields.revision")} {item.revision}</span>
              <Badge variant={item.status === "applied" ? "default" : "secondary"}>{t(`logistics.status.${item.status}`, item.status)}</Badge>
            </div>
            <p className="mt-2 text-sm"><span className="font-medium">{t("logistics.fields.reason", "Reason")}:</span> {item.reason}</p>
            <div className="mt-3 flex flex-col gap-3">
              {fields.map((field) => <div key={field} className="rounded-lg bg-muted/40 p-3">
                <h3 className="mb-2 text-sm font-semibold">{amendmentFieldLabel(field)}</h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0"><dt className="text-xs uppercase text-muted-foreground">{t("logistics.booking_request.previous_value", "Previous value")}</dt><dd className="break-words font-medium">{amendmentValue(field, item.previous_values?.[field])}</dd></div>
                  <div className="min-w-0"><dt className="text-xs uppercase text-muted-foreground">{t("logistics.booking_request.new_value", "New value")}</dt><dd className="break-words font-medium">{amendmentValue(field, item.new_values?.[field])}</dd></div>
                </dl>
              </div>)}
            </div>
            {item.applied_at ? <p className="mt-3 text-xs text-muted-foreground">{t("logistics.booking_request.applied_at", "Applied")}: {fmt(item.applied_at)}</p> : null}
          </li>;
        })}</ol> : <p className="text-sm text-muted-foreground">{t("logistics.bookings.no_amendments")}</p>}
      </div></TabsContent>
    </Tabs>
  </main>;
}
