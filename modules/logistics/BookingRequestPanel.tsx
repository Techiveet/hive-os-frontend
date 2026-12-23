"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Link2, Mail, MessageSquarePlus, Send } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import type { BookingCarrierLink, BookingMessage } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const when = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");

const bookingEmailFields = new Set([
  "Carrier", "Mode", "Route", "Service", "Requested departure", "Requested arrival",
  "Cargo cut-off", "Documents cut-off", "Equipment", "Cargo", "Our reference",
]);

function parseBookingRequestEmail(body: string) {
  const [title = "Booking request", ...lines] = body.split(/\r?\n/);
  const fields: Array<{ label: string; value: string }> = [];
  const legs: string[] = [];
  const paragraphs: string[] = [];
  const closing: string[] = [];
  let hasResponseLink = false;
  let readingLegs = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      readingLegs = false;
      continue;
    }
    if (line === "Legs:") {
      readingLegs = true;
      continue;
    }
    if (readingLegs && line.startsWith("-")) {
      legs.push(line.replace(/^-\s*/, ""));
      continue;
    }
    readingLegs = false;
    if (line.startsWith("Confirm or decline online:")) {
      hasResponseLink = line.slice("Confirm or decline online:".length).trim().length > 0;
      continue;
    }
    if (line.startsWith("Please confirm availability")) {
      closing.push(line);
      continue;
    }
    const separator = line.indexOf(":");
    const label = separator > 0 ? line.slice(0, separator) : "";
    if (bookingEmailFields.has(label)) {
      fields.push({ label, value: line.slice(separator + 1).trim() });
      continue;
    }
    if (/^(©|SYSTEM_OPTIMALv|LBK-\d{4}-\d+)/.test(line)) continue;
    paragraphs.push(line);
  }

  return { title: title.trim(), fields, legs, paragraphs, closing, hasResponseLink };
}

/** The conversation with the carrier about this booking: send the request by email, and record what the carrier says. */
export default function BookingRequestPanel({ bookingId, status, currentReference, canSend }: { bookingId: number; status: string; currentReference: string | null; canSend: boolean }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const key = ["logistics", "booking-messages", bookingId] as const;
  const messages = useQuery({ queryKey: key, queryFn: () => logisticsApi.bookingMessages(bookingId).then((response) => response.data.data as BookingMessage[]) });
  const linksKey = ["logistics", "booking-carrier-links", bookingId] as const;
  const links = useQuery({ queryKey: linksKey, queryFn: () => logisticsApi.bookingCarrierLinks(bookingId).then((response) => response.data.data as BookingCarrierLink[]) });
  const refresh = async () => { await cache.invalidateQueries({ queryKey: key }); await cache.invalidateQueries({ queryKey: linksKey }); await cache.invalidateQueries({ queryKey: ["logistics", "booking"] }); await cache.invalidateQueries({ queryKey: ["logistics", "bookings"] }); };
  const fail = (value: unknown) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved.")));
  const send = useMutation({ mutationFn: (payload: Record<string, unknown>) => logisticsApi.sendBookingRequest(bookingId, payload), onSuccess: async (response) => { setError(""); await refresh(); const sent = (response.data.data as BookingMessage).status === "sent"; if (sent) toast.success(t("logistics.booking_request.sent_toast", "Request sent to the carrier.")); else setError(t("logistics.booking_request.failed", "The email could not be sent. Check the mail settings, or contact the carrier another way and record it below.")); }, onError: fail });
  const log = useMutation({ mutationFn: (body: string) => logisticsApi.logBookingMessage(bookingId, { body }), onSuccess: async (response) => { setError(""); const saved = response.data.data as BookingMessage; cache.setQueryData<BookingMessage[]>(key, (current) => [saved, ...(current ?? []).filter((message) => message.id !== saved.id)].sort((left, right) => right.id - left.id)); await refresh(); toast.success(t("logistics.booking_request.recorded", "Recorded.")); }, onError: fail });
  const apply = useMutation({ mutationFn: (linkId: number) => logisticsApi.applyCarrierLink(linkId), onSuccess: async () => { setError(""); await refresh(); toast.success(t("logistics.booking_request.applied", "The carrier's answer was applied to the booking.")); }, onError: fail });
  const revokeLink = useMutation({ mutationFn: (linkId: number) => logisticsApi.revokeCarrierLink(linkId), onSuccess: refresh, onError: fail });
  const carrierLinks = links.data ?? [];
  const items = messages.data ?? [];
  const internalNotes = items.filter((message) => message.channel === "note");
  const messageHistory = items.filter((message) => message.channel !== "carrier_link" && message.channel !== "note");
  const hasSentRequest = items.some((message) => message.direction === "out" && message.channel === "email" && message.status === "sent");
  const hasAppliedResponse = carrierLinks.some((link) => link.applied_at !== null);
  const canApplyResponse = canSend && ["requested", "pending_confirmation"].includes(status);
  const historyLoaded = messages.isSuccess && links.isSuccess;
  const requestable = canSend && historyLoaded && ["draft", "requested", "pending_confirmation"].includes(status) && !hasSentRequest && !hasAppliedResponse;
  const historyFailed = messages.isError || links.isError;
  if (historyLoaded && !canSend && !items.length && !carrierLinks.length) return null;

  return <Card className="mt-6">
    <CardHeader><CardTitle>{t("logistics.booking_request.title", "Carrier communication")}</CardTitle><CardDescription>{t("logistics.booking_request.description", "Send the booking request, review the carrier's answer, and keep the conversation history together.")}</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-5">
      {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title", "Action failed")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      {historyFailed ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title", "Could not load carrier history")}</AlertTitle><AlertDescription>{t("logistics.booking_request.history_error", "Refresh the page to try loading carrier communication again.")}</AlertDescription></Alert> : null}
      {!historyLoaded && !historyFailed ? <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner />{t("logistics.loading", "Loading")}</div> : null}
      {requestable ? <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); setError(""); const data = new FormData(event.currentTarget); const text = (name: string) => (String(data.get(name) ?? "").trim() || null); send.mutate({ to_email: text("to_email"), to_name: text("to_name"), message: text("message") }); }}>
        <FieldGroup className="grid md:grid-cols-2">
          <Field><FieldLabel htmlFor="request-email">{t("logistics.booking_request.to_email", "Carrier email")}</FieldLabel><Input id="request-email" name="to_email" type="email" required maxLength={190} /></Field>
          <Field><FieldLabel htmlFor="request-name">{t("logistics.booking_request.to_name", "Contact name (optional)")}</FieldLabel><Input id="request-name" name="to_name" maxLength={160} /></Field>
          <Field className="md:col-span-2"><FieldLabel htmlFor="request-message">{t("logistics.booking_request.message", "Note to the carrier (optional)")}</FieldLabel><Textarea id="request-message" name="message" rows={3} maxLength={2000} /></Field>
        </FieldGroup>
        <div className="flex justify-end"><Button type="submit" disabled={send.isPending}>{send.isPending ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden="true" />}{t("logistics.booking_request.send", "Send booking request")}</Button></div>
      </form> : null}
      {hasSentRequest ? <Alert><AlertTitle>{t("logistics.booking_request.sent_toast", "Booking request sent")}</AlertTitle><AlertDescription>{t("logistics.booking_request.sent_history", "The sent request and its delivery status are shown in the communication history below.")}</AlertDescription></Alert> : null}
      {hasAppliedResponse ? <Alert><AlertTitle>{t("logistics.booking_request.response_applied_title", "Carrier response applied")}</AlertTitle><AlertDescription>{t("logistics.booking_request.applied_history", "The initial request is complete. You can still record future calls or replies and manage booking amendments.")}</AlertDescription></Alert> : null}
      {canSend ? <form className="flex flex-col gap-3 border-t pt-4" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const body = String(new FormData(form).get("body") ?? "").trim(); if (body) { setError(""); log.mutate(body, { onSuccess: () => form.reset() }); } }}>
        <Field><FieldLabel htmlFor="carrier-note">{t("logistics.booking_request.record_label", "Record the carrier's reply or a call")}</FieldLabel><Textarea id="carrier-note" name="body" rows={3} required maxLength={4000} /></Field>
        <div className="flex justify-end"><Button type="submit" variant="outline" disabled={log.isPending}>{log.isPending ? <Spinner data-icon="inline-start" /> : <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />}{t("logistics.booking_request.record", "Record")}</Button></div>
      </form> : null}
      {internalNotes.length ? <section aria-labelledby="internal-notes" className="flex flex-col gap-3"><h3 id="internal-notes" className="font-semibold">{t("logistics.booking_request.internal_notes", "Internal notes")}</h3>
        <ol className="flex flex-col gap-3">{internalNotes.map((note) => <li key={note.id} className="rounded-xl border bg-muted/20 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{t("logistics.booking_request.internal_note", "Internal note")}</span>
            <Badge variant="secondary">{t("logistics.booking_request.recorded", "Recorded")}</Badge>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("logistics.booking_request.recorded_at", "Recorded")}: {when(note.created_at)}</p>
          <p className="mt-3 break-words whitespace-pre-wrap leading-7">{note.body}</p>
        </li>)}</ol>
      </section> : null}
      {carrierLinks.length ? <section aria-labelledby="carrier-answers" className="flex flex-col gap-3"><h3 id="carrier-answers" className="font-semibold">{t("logistics.booking_request.carrier_answers", "Carrier requests and answers")}</h3>
        <ul className="flex flex-col gap-3">{carrierLinks.map((link) => <li key={link.id} className="rounded-xl border p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{link.recipient_email ?? t("logistics.booking_request.carrier", "Carrier")}</span><Badge variant={link.status === "declined" ? "destructive" : link.status === "applied" || link.status === "confirmed" ? "default" : "secondary"}>{t(`logistics.booking_request.link_status.${link.status}`, link.status)}</Badge></div>
          {link.created_at ? <p className="mt-1 text-xs text-muted-foreground">{t("logistics.booking_request.created", "Request created")}: {when(link.created_at)}</p> : null}
          {link.response ? <div className="mt-2 rounded-lg bg-muted p-3">
            {link.applied_at ? <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("logistics.booking_request.original_response", "Original carrier response")} · {t("logistics.booking_request.applied_at", "Applied")}: {when(link.applied_at)}</p> : null}
            <p className="font-medium">{link.response === "confirmed" ? t("logistics.booking_request.carrier_confirmed", "Carrier confirmed") : t("logistics.booking_request.carrier_declined", "Carrier declined")}{link.responder_name ? ` · ${link.responder_name}` : ""} · {when(link.responded_at)}</p>
            {link.carrier_booking_reference ? <div className="mt-2">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{link.applied_at ? t("logistics.booking_request.original_response_reference", "Original carrier response reference") : t("logistics.booking_request.response_reference", "Carrier response reference")}</p>
              <p className="font-mono font-semibold">{link.carrier_booking_reference}{link.applied_at && link.carrier_booking_reference !== currentReference ? <Badge className="ml-2" variant="outline">{t("logistics.booking_request.superseded_reference", "Superseded reference")}</Badge> : null}</p>
            </div> : null}
            {link.confirmed_departure_at || link.confirmed_arrival_at ? <p>{when(link.confirmed_departure_at)} → {when(link.confirmed_arrival_at)}</p> : null}
            {link.cargo_cutoff_at || link.documentation_cutoff_at ? <p className="text-muted-foreground">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")} {when(link.cargo_cutoff_at)} · {t("logistics.fields.documentation_cutoff", "Documents cut-off")} {when(link.documentation_cutoff_at)}</p> : null}
            {link.response_note ? <p className="text-muted-foreground">{link.response_note}</p> : null}
            {link.applied_at && link.carrier_booking_reference !== currentReference && currentReference ? <p className="mt-2">{t("logistics.booking_request.current_reference", "Current amended reference")}: <strong className="font-mono">{currentReference}</strong></p> : null}
          </div> : link.status === "open" ? <p className="mt-1 text-muted-foreground">{t("logistics.booking_request.waiting", "Waiting for the carrier to answer.")} {t("logistics.booking_request.link_expires", "The link works until")} {when(link.expires_at)}.</p> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            {canApplyResponse && (link.status === "confirmed" || link.status === "declined") ? <Button type="button" size="sm" disabled={apply.isPending} onClick={() => { setError(""); apply.mutate(link.id); }}>{apply.isPending ? <Spinner data-icon="inline-start" /> : null}{link.status === "confirmed" ? t("logistics.booking_request.apply_confirm", "Confirm the booking with these details") : t("logistics.booking_request.apply_decline", "Reject the booking")}</Button> : null}
            {canSend && link.status === "open" ? <Button type="button" variant="outline" size="sm" disabled={revokeLink.isPending} onClick={() => revokeLink.mutate(link.id)}>{t("logistics.booking_request.revoke_link", "Withdraw link")}</Button> : null}
          </div>
        </li>)}</ul></section> : null}
      {messageHistory.length ? <section aria-labelledby="carrier-message-history" className="flex flex-col gap-3"><h3 id="carrier-message-history" className="font-semibold">{t("logistics.booking_request.history", "Communication history")}</h3>
        <ul className="flex flex-col gap-3">{messageHistory.map((message) => {
          const recipient = [message.to_name, message.to_email].filter(Boolean).join(" · ") || t("logistics.booking_request.carrier", "Carrier");
          const sender = message.direction === "out"
            ? t("logistics.booking_request.operations", "Operations")
            : message.to_name || t("logistics.booking_request.carrier_recorded", "Carrier (recorded by staff)");
          const title = message.subject || (message.direction === "in"
            ? t("logistics.booking_request.carrier_reply", "Carrier reply (recorded)")
            : t("logistics.booking_request.message", "Booking request"));
          const dateLabel = message.sent_at ? t("logistics.booking_request.sent_at", "Sent") : t("logistics.booking_request.recorded_at", "Recorded");
          const emailContent = message.direction === "out" && message.channel === "email" ? parseBookingRequestEmail(message.body) : null;
          return <li key={message.id} className="rounded-xl border p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="break-words font-semibold">{title}</h4>
                <p className="mt-1 break-words text-muted-foreground">{t("logistics.booking_request.from", "From")}: {sender}</p>
                <p className="break-words text-muted-foreground">{t("logistics.booking_request.to", "To")}: {message.direction === "out" ? recipient : t("logistics.booking_request.operations", "Operations")}</p>
              </div>
              <Badge variant={message.status === "failed" ? "destructive" : "secondary"}>{t(`logistics.booking_request.status.${message.status}`, message.status)}</Badge>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{dateLabel}: {when(message.sent_at ?? message.created_at)}</p>
            {message.error ? <p className="mt-1 break-words text-destructive">{message.error}</p> : null}
            <details className="group mt-4 overflow-hidden rounded-xl border bg-background shadow-sm">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 bg-muted/30 px-4 py-3 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Mail aria-hidden="true" size={18} /></span>
                  <span className="min-w-0">
                    <span className="block">{t("logistics.booking_request.view_message", emailContent ? "View email" : "View message")}</span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">{emailContent ? t("logistics.booking_request.email_content", "Booking details and original message") : t("logistics.booking_request.recorded_details", "Recorded details")}</span>
                  </span>
                </span>
                <ChevronDown aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" size={18} />
              </summary>
              {emailContent ? <div className="space-y-5 border-t p-4 sm:p-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("logistics.booking_request.request_summary", "Booking request")}</p>
                  <h5 className="mt-1 text-base font-semibold">{emailContent.title}</h5>
                </div>
                {emailContent.fields.find((field) => field.label === "Route") ? <div className="rounded-xl border bg-muted/30 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("logistics.fields.route", "Route")}</p>
                  <p className="mt-2 break-words text-base font-semibold">{emailContent.fields.find((field) => field.label === "Route")?.value.split(" -> ").join(" → ")}</p>
                </div> : null}
                {emailContent.fields.some((field) => field.label !== "Route") ? <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {emailContent.fields.filter((field) => field.label !== "Route").map((field) => <div key={field.label} className="min-w-0 rounded-lg border p-3">
                    <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
                    <dd className="mt-1 break-words font-medium">{field.value || "—"}</dd>
                  </div>)}
                </dl> : null}
                {emailContent.legs.length ? <div>
                  <h6 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("logistics.bookings.legs_covered", "Shipment legs")}</h6>
                  <ol className="mt-2 flex flex-col gap-2">{emailContent.legs.map((leg, index) => <li key={`${leg}-${index}`} className="rounded-lg bg-muted/30 px-3 py-2">{leg}</li>)}</ol>
                </div> : null}
                {emailContent.paragraphs.map((paragraph, index) => <p key={`${paragraph}-${index}`} className="break-words whitespace-pre-wrap leading-7">{paragraph}</p>)}
                {emailContent.hasResponseLink ? <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <Link2 aria-hidden="true" className="mt-0.5 shrink-0 text-primary" size={18} />
                  <div><p className="font-medium">{t("logistics.booking_request.response_link_included", "Carrier response link included")}</p><p className="mt-1 text-sm text-muted-foreground">{t("logistics.booking_request.response_link_description", "The original email contains the private confirm-or-decline link.")}</p></div>
                </div> : null}
                {emailContent.closing.map((paragraph, index) => <p key={`${paragraph}-${index}`} className="border-t pt-4 font-medium leading-7">{paragraph}</p>)}
                <details className="border-t pt-4">
                  <summary className="min-h-11 cursor-pointer content-center font-medium text-muted-foreground">{t("logistics.booking_request.view_original_text", "View original email text")}</summary>
                  <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted/40 p-4 font-sans text-sm leading-6">{message.body}</pre>
                </details>
              </div> : <div className="border-t p-4 sm:p-6">
                <p className="break-words whitespace-pre-wrap leading-7">{message.body}</p>
              </div>}
            </details>
          </li>;
        })}</ul>
      </section> : null}
    </CardContent>
  </Card>;
}
