"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Ship, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError, toUtcTimestamp } from "@/modules/logistics/constants";
import type { PublicBookingRequest } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/**
 * The page a carrier opens from the booking-request email. No login: the private link is the credential. The carrier
 * sees the shipment facts only (never the customer or prices) and answers once: confirm with their booking reference
 * and dates, or decline with a reason. Our staff review the answer before it changes the booking.
 */
export default function CarrierBookingResponsePage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const token = useParams<{ token: string }>().token;
  const [mode, setMode] = React.useState<"confirm" | "decline">("confirm");
  const [error, setError] = React.useState("");
  const query = useQuery({ queryKey: ["public-booking-request", token], enabled: Boolean(token), retry: false, queryFn: () => logisticsApi.publicBookingRequest(token).then((response) => response.data.data as PublicBookingRequest) });
  const respond = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.respondPublicBookingRequest(token, payload),
    onSuccess: async () => { setError(""); await cache.invalidateQueries({ queryKey: ["public-booking-request", token] }); },
    onError: (value) => setError(apiError(value, t("logistics.carrier_page.error", "Your answer could not be saved. Please try again."))),
  });

  const booking = query.data;
  const when = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");
  const shell = (children: React.ReactNode) => <main className="min-h-screen bg-muted/40 px-4 py-8 sm:py-12"><div className="mx-auto flex max-w-2xl flex-col gap-6">{children}</div></main>;

  if (query.isLoading) return shell(<p role="status" className="flex items-center gap-2 rounded-2xl border bg-card p-6"><Spinner />{t("logistics.carrier_page.loading", "Opening the booking request…")}</p>);
  if (query.isError || !booking) {
    const gone = (query.error as { response?: { status?: number } } | null)?.response?.status === 410;
    return shell(<Alert variant="destructive"><XCircle aria-hidden="true" /><AlertTitle>{gone ? t("logistics.carrier_page.expired_title", "This link has expired") : t("logistics.carrier_page.invalid_title", "This link is not valid")}</AlertTitle><AlertDescription>{gone ? t("logistics.carrier_page.expired", "Please contact the forwarder who sent you the request.") : t("logistics.carrier_page.invalid", "The link may have been withdrawn or copied incompletely. Please contact the forwarder who sent you the request.")}</AlertDescription></Alert>);
  }

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget); const text = (name: string) => (String(data.get(name) ?? "").trim() || null);
    try {
      respond.mutate(mode === "confirm"
        ? { action: "confirm", carrier_booking_reference: text("reference"), confirmed_departure_at: toUtcTimestamp(text("departure")), confirmed_arrival_at: toUtcTimestamp(text("arrival")), cargo_cutoff_at: toUtcTimestamp(text("cargo_cutoff")), documentation_cutoff_at: toUtcTimestamp(text("documents_cutoff")), name: text("name"), note: text("note") }
        : { action: "decline", name: text("name"), note: text("note") });
    } catch { setError(t("logistics.carrier_page.bad_date", "One of the dates is not valid.")); }
  };

  return shell(<>
    <header className="rounded-2xl border bg-card p-6">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"><Ship className="size-4" aria-hidden="true" />{t("logistics.carrier_page.title", "Booking request")}</p>
      <h1 className="mt-1 font-mono text-3xl font-black">{booking.booking_number}</h1>
      {booking.carrier ? <p className="text-sm text-muted-foreground">{booking.carrier}</p> : null}
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.origin", "Origin")}</dt><dd className="font-semibold">{booking.origin ?? "—"}</dd></div>
        <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.destination", "Destination")}</dt><dd className="font-semibold">{booking.destination ?? "—"}</dd></div>
        {booking.mode ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.mode", "Mode")}</dt><dd className="font-semibold">{booking.mode}</dd></div> : null}
        {booking.service ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.service", "Service")}</dt><dd className="font-semibold">{booking.service}</dd></div> : null}
        <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.requested_departure", "Requested departure")}</dt><dd className="font-semibold">{when(booking.requested_departure_at)}</dd></div>
        <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.requested_arrival", "Requested arrival")}</dt><dd className="font-semibold">{when(booking.requested_arrival_at)}</dd></div>
        {booking.cargo_cutoff_at ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</dt><dd className="font-semibold">{when(booking.cargo_cutoff_at)}</dd></div> : null}
        {booking.documentation_cutoff_at ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.documentation_cutoff", "Documents cut-off")}</dt><dd className="font-semibold">{when(booking.documentation_cutoff_at)}</dd></div> : null}
      </dl>
      {booking.equipment.length ? <p className="mt-3 text-sm"><span className="font-semibold">{t("logistics.bookings.equipment_section", "Equipment request")}: </span>{booking.equipment.map((row) => `${row.quantity} × ${row.name}`).join(", ")}</p> : null}
      {booking.cargo ? <p className="mt-1 text-sm">{booking.cargo}</p> : null}
      {booking.legs.length ? <ol className="mt-3 text-sm text-muted-foreground">{booking.legs.map((leg) => <li key={leg.sequence}>{leg.sequence}. {leg.origin} → {leg.destination}{leg.mode ? ` (${leg.mode})` : ""}</li>)}</ol> : null}
      {booking.reference ? <p className="mt-3 text-xs text-muted-foreground">{t("logistics.carrier_page.reference", "Our reference")}: {booking.reference}</p> : null}
    </header>

    {booking.response ? <Alert><CheckCircle2 aria-hidden="true" /><AlertTitle>{booking.response.type === "declined" ? t("logistics.carrier_page.declined", "You declined this request") : t("logistics.carrier_page.confirmed", "Thank you: your confirmation has been recorded")}</AlertTitle><AlertDescription>{new Date(booking.response.at).toLocaleString()}{booking.response.carrier_booking_reference ? ` · ${booking.response.carrier_booking_reference}` : ""}</AlertDescription></Alert>
      : !booking.can_respond ? <Alert><AlertTitle>{t("logistics.carrier_page.closed_title", "This request is no longer open")}</AlertTitle><AlertDescription>{t("logistics.carrier_page.closed", "It may already have been handled. Please contact the forwarder if you need to change something.")}</AlertDescription></Alert> : null}

    {booking.can_respond && !booking.response ? <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
      <h2 className="font-bold">{t("logistics.carrier_page.your_answer", "Your answer")}</h2>
      <fieldset>
        <legend className="mb-2 text-sm text-muted-foreground">{t("logistics.carrier_page.response_prompt", "Choose one response")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${mode === "confirm" ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50"}`}><input type="radio" name="response" value="confirm" checked={mode === "confirm"} onChange={() => setMode("confirm")} className="mt-1" /><span><span className="block font-semibold">{t("logistics.carrier_page.confirm", "Confirm the booking")}</span><span className="block text-sm text-muted-foreground">{t("logistics.carrier_page.confirm_hint", "Confirm the request and provide your booking reference and confirmed dates.")}</span></span></label>
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${mode === "decline" ? "border-destructive bg-destructive/5 ring-1 ring-destructive" : "hover:bg-muted/50"}`}><input type="radio" name="response" value="decline" checked={mode === "decline"} onChange={() => setMode("decline")} className="mt-1" /><span><span className="block font-semibold">{t("logistics.carrier_page.decline", "Decline")}</span><span className="block text-sm text-muted-foreground">{t("logistics.carrier_page.decline_hint", "Decline the request and provide a reason.")}</span></span></label>
        </div>
      </fieldset>
      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      <FieldGroup className="grid md:grid-cols-2">
        {mode === "confirm" ? <>
          <Field className="md:col-span-2"><FieldLabel htmlFor="cr-reference">{t("logistics.fields.carrier_reference", "Carrier booking reference")}</FieldLabel><Input id="cr-reference" name="reference" required maxLength={120} /></Field>
          <Field><FieldLabel htmlFor="cr-departure">{t("logistics.fields.confirmed_departure", "Confirmed departure")}</FieldLabel><Input id="cr-departure" name="departure" type="datetime-local" /></Field>
          <Field><FieldLabel htmlFor="cr-arrival">{t("logistics.fields.confirmed_arrival", "Confirmed arrival")}</FieldLabel><Input id="cr-arrival" name="arrival" type="datetime-local" /></Field>
          <Field><FieldLabel htmlFor="cr-cargo">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</FieldLabel><Input id="cr-cargo" name="cargo_cutoff" type="datetime-local" /></Field>
          <Field><FieldLabel htmlFor="cr-docs">{t("logistics.fields.documentation_cutoff", "Documents cut-off")}</FieldLabel><Input id="cr-docs" name="documents_cutoff" type="datetime-local" /></Field>
        </> : null}
        <Field><FieldLabel htmlFor="cr-name">{t("logistics.carrier_page.name", "Your name")}</FieldLabel><Input id="cr-name" name="name" maxLength={160} autoComplete="name" /></Field>
        <Field className="md:col-span-2"><FieldLabel htmlFor="cr-note">{mode === "confirm" ? t("logistics.carrier_page.note", "Note (optional)") : t("logistics.carrier_page.reason", "Reason for declining")}</FieldLabel><Textarea id="cr-note" name="note" rows={3} maxLength={2000} required={mode === "decline"} /></Field>
      </FieldGroup>
      <div className="flex justify-end"><Button type="submit" disabled={respond.isPending}>{respond.isPending ? <Spinner data-icon="inline-start" /> : null}{mode === "confirm" ? t("logistics.carrier_page.send_confirmation", "Send confirmation") : t("logistics.carrier_page.send_decline", "Send decline")}</Button></div>
    </form> : null}
  </>);
}
