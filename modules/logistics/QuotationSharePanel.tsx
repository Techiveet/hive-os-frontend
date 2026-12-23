"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Link2, Send } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import type { QuotationShare } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const when = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");

/**
 * Sends a quotation to the customer as a private link and shows what happened to it: delivered, opened, accepted or
 * declined, with the proof the customer's answer leaves behind. The link itself is shown once, right after creation.
 */
export default function QuotationSharePanel({ quotationId, revisionId, revisionStatus, canSend }: { quotationId: number; revisionId: number; revisionStatus: string; canSend: boolean }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [delivery, setDelivery] = React.useState<"email" | "link">("email");
  const [created, setCreated] = React.useState<{ url: string; emailStatus: string | null; error: string | null } | null>(null);
  const [error, setError] = React.useState("");
  const sharesKey = ["logistics", "quotation-shares", revisionId] as const;
  const shares = useQuery({ queryKey: sharesKey, queryFn: () => logisticsApi.quotationShares(quotationId, revisionId).then((response) => response.data.data as QuotationShare[]) });
  const refresh = async () => { await cache.invalidateQueries({ queryKey: sharesKey }); await cache.invalidateQueries({ queryKey: ["logistics", "quotation"] }); };
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createQuotationShare(quotationId, revisionId, payload),
    onSuccess: async (response) => { const data = response.data.data as QuotationShare & { url: string }; setError(""); setCreated({ url: data.url, emailStatus: data.email_status, error: data.email_error }); await refresh(); if (data.delivery === "email" && data.email_status === "sent") toast.success(t("logistics.share.email_sent", "Quotation sent to the customer.")); },
    onError: (value) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))),
  });
  const revoke = useMutation({ mutationFn: (shareId: number) => logisticsApi.revokeQuotationShare(shareId), onSuccess: refresh, onError: (value) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))) });
  const canCreate = canSend && ["approved", "sent"].includes(revisionStatus);
  const items = shares.data ?? [];
  if (!canCreate && items.length === 0) return null;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setCreated(null);
    const data = new FormData(event.currentTarget); const text = (name: string) => (String(data.get(name) ?? "").trim() || null);
    create.mutate({
      delivery,
      recipient_name: text("recipient_name"),
      recipient_email: delivery === "email" ? text("recipient_email") : null,
      message: delivery === "email" ? text("message") : null,
    });
  };
  const copy = async (value: string) => { try { await navigator.clipboard.writeText(value); toast.success(t("logistics.share.copied", "Link copied.")); } catch { toast.error(t("logistics.share.copy_failed", "Copy failed. Select the link and copy it by hand.")); } };

  return <Card className="mt-6">
    <CardHeader><CardTitle>{t("logistics.share.title", "Customer link")}</CardTitle><CardDescription>{t("logistics.share.description", "Send the quotation as a private link. The customer can review the prices and accept or decline online, and their answer is recorded here with the time, name and address it came from.")}</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-5">
      {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title", "Action failed")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      {created ? <Alert><Link2 aria-hidden="true" /><AlertTitle>{created.emailStatus === "failed" ? t("logistics.share.email_failed", "The email could not be sent") : t("logistics.share.created", "Link created")}</AlertTitle><AlertDescription className="flex flex-col gap-2">
        {created.emailStatus === "failed" ? <span>{t("logistics.share.email_failed_hint", "The link exists. Copy it and send it yourself, then use “Mark sent” on the quotation.")}{created.error ? ` (${created.error})` : ""}</span> : <span>{t("logistics.share.link_once", "This link is shown only now. Copy it if you need to send it yourself.")}</span>}
        <span className="flex gap-2"><Input readOnly value={created.url} aria-label={t("logistics.share.link", "Customer link")} onFocus={(event) => event.currentTarget.select()} /><Button type="button" variant="outline" onClick={() => copy(created.url)}><Copy data-icon="inline-start" aria-hidden="true" />{t("logistics.share.copy", "Copy")}</Button></span></AlertDescription></Alert> : null}

      {canCreate ? <form onSubmit={submit} className="flex flex-col gap-4">
        <FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
          <Field><FieldLabel htmlFor="share-delivery">{t("logistics.share.delivery", "How to send")}</FieldLabel><NativeSelect id="share-delivery" value={delivery} onChange={(event) => setDelivery(event.target.value === "link" ? "link" : "email")}><option value="email">{t("logistics.share.delivery_email", "Email it to the customer")}</option><option value="link">{t("logistics.share.delivery_link", "Only create the link")}</option></NativeSelect></Field>
          <Field><FieldLabel htmlFor="share-name">{t("logistics.share.recipient_name", "Recipient name")}</FieldLabel><Input id="share-name" name="recipient_name" maxLength={160} /></Field>
          {delivery === "email" ? <Field><FieldLabel htmlFor="share-email">{t("logistics.share.recipient_email", "Recipient email")}</FieldLabel><Input id="share-email" name="recipient_email" type="email" required maxLength={190} /></Field> : null}
          {delivery === "email" ? <Field className="md:col-span-2 xl:col-span-3"><FieldLabel htmlFor="share-message">{t("logistics.share.message", "Message (optional)")}</FieldLabel><Textarea id="share-message" name="message" rows={3} maxLength={2000} /></Field> : null}
        </FieldGroup>
        <p className="text-sm text-muted-foreground">{t("logistics.share.expiry_hint", "The link works until the end of the day the quotation is valid until.")}</p>
        <div className="flex justify-end"><Button type="submit" disabled={create.isPending}>{create.isPending ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden="true" />}{delivery === "email" ? t("logistics.share.send_email", "Send to customer") : t("logistics.share.create_link", "Create link")}</Button></div>
      </form> : null}

      {items.length ? <ol className="flex flex-col gap-3" aria-label={t("logistics.share.history", "Sent links")}>{items.map((share) => <li key={share.id} className="rounded-xl border p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{share.recipient_name || share.recipient_email || t("logistics.share.link_only", "Link only")}{share.recipient_name && share.recipient_email ? <span className="font-normal text-muted-foreground"> · {share.recipient_email}</span> : null}</span>
          <Badge variant={share.status === "accepted" ? "default" : share.status === "open" ? "secondary" : "outline"}>{t(`logistics.share.status.${share.status}`, share.status)}</Badge></div>
        <p className="mt-1 text-muted-foreground">{t("logistics.share.created_at", "Created")} {when(share.created_at)} · {share.sent_at ? `${t("logistics.share.sent_at", "sent")} ${when(share.sent_at)}` : t("logistics.share.not_sent", "not sent")} · {t("logistics.share.opened", "opened")} {share.view_count}× {share.last_viewed_at ? `(${when(share.last_viewed_at)})` : ""}</p>
        {share.email_status === "failed" ? <p className="mt-1 text-destructive">{t("logistics.share.email_failed", "The email could not be sent")}</p> : null}
        {share.responded_at ? <p className="mt-2 rounded-lg bg-muted p-3">{share.response === "accepted" ? t("logistics.share.accepted_by", "Accepted by") : t("logistics.share.declined_by", "Declined by")} <strong>{share.response_name || t("logistics.share.unnamed", "an unnamed contact")}</strong>{share.response_email ? ` <${share.response_email}>` : ""} · {when(share.responded_at)}{share.response_ip ? ` · IP ${share.response_ip}` : ""}{share.response_note ? <span className="block text-muted-foreground">{share.response_note}</span> : null}</p> : null}
        {share.status === "open" && canSend ? <div className="mt-2"><Button type="button" variant="outline" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(share.id)}>{t("logistics.share.revoke", "Revoke link")}</Button></div> : null}
      </li>)}</ol> : null}
    </CardContent>
  </Card>;
}
