"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import type { LogisticsException } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

type ExceptionClaimFields = {
  claim_party?: string | null;
  claim_reference?: string | null;
  claim_amount?: string | null;
  claim_currency?: string | null;
  claim_status?: string | null;
  customer_notified_at?: string | null;
};

function useExceptionAction(exceptionId: number) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  return {
    error, notice,
    done: async (message: string) => { setError(""); setNotice(message); await cache.invalidateQueries({ queryKey: ["logistics", "exception", exceptionId] }); },
    fail: (value: unknown) => {
      setNotice("");
      const errors = (value as { response?: { data?: { message?: string } } }).response?.data?.message;
      setError(errors ?? t("logistics.errors.exception_save"));
    },
  };
}

const Feedback = ({ error, notice }: { error: string; notice: string }) => (
  <div aria-live="polite" className="space-y-2">
    {notice ? <Alert><AlertDescription>{notice}</AlertDescription></Alert> : null}
    {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
  </div>
);

/** Recovery from whoever caused the loss: carrier, warehouse, insurer or supplier. */
export function ExceptionClaimPanel({ item, canEdit }: { item: LogisticsException & ExceptionClaimFields; canEdit: boolean }) {
  const { t } = useTranslation();
  const action = useExceptionAction(item.id);
  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.claimException(item.id, payload),
    onSuccess: () => action.done(t("logistics.exceptions.claim_saved")),
    onError: action.fail,
  });
  return (
    <div className="space-y-3">
      <Feedback error={action.error} notice={action.notice} />
      {item.claim_status ? (
        <p className="text-sm">
          <Badge>{t(`logistics.exceptions.claim_${item.claim_status}`, item.claim_status)}</Badge>{" "}
          {t(`logistics.exceptions.party_${item.claim_party}`, item.claim_party ?? "")} · {item.claim_reference ?? "—"}
          {item.claim_amount ? ` · ${item.claim_currency ?? ""} ${item.claim_amount}` : ""}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("logistics.exceptions.no_claim")}</p>
      )}
      {canEdit ? (
        <form
          className="grid gap-3 md:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const value = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());
            save.mutate({
              claim_party: data.get("claim_party"), claim_status: data.get("claim_status"), claim_reference: value("claim_reference"),
              claim_amount: value("claim_amount"), claim_currency: value("claim_currency")?.toUpperCase() ?? null,
            });
          }}
        >
          <Field>
            <FieldLabel htmlFor="claim-party">{t("logistics.exceptions.claim_party")}</FieldLabel>
            <NativeSelect id="claim-party" name="claim_party" defaultValue={item.claim_party ?? "carrier"}>
              {["carrier", "warehouse", "insurer", "supplier"].map((value) => <option key={value} value={value}>{t(`logistics.exceptions.party_${value}`)}</option>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="claim-status">{t("logistics.fields.status")}</FieldLabel>
            <NativeSelect id="claim-status" name="claim_status" defaultValue={item.claim_status ?? "raised"}>
              {["raised", "accepted", "rejected", "paid"].map((value) => <option key={value} value={value}>{t(`logistics.exceptions.claim_${value}`)}</option>)}
            </NativeSelect>
          </Field>
          <Field><FieldLabel htmlFor="claim-reference">{t("logistics.warehouse_handoffs.claim_reference")}</FieldLabel><Input id="claim-reference" name="claim_reference" maxLength={120} defaultValue={item.claim_reference ?? ""} /></Field>
          <Field><FieldLabel htmlFor="claim-amount">{t("logistics.fields.amount")}</FieldLabel><Input id="claim-amount" name="claim_amount" type="number" min="0" step="0.01" defaultValue={item.claim_amount ?? ""} /></Field>
          <Field><FieldLabel htmlFor="claim-currency">{t("logistics.fields.currency")}</FieldLabel><CurrencySelect id="claim-currency" name="claim_currency" allowEmpty defaultValue={item.claim_currency ?? ""} /></Field>
          <Button type="submit" className="min-h-11 md:col-span-5 md:justify-self-end" disabled={save.isPending}>{t("logistics.exceptions.claim_save")}</Button>
        </form>
      ) : null}
    </div>
  );
}

/** Emails the customer about the disruption, with a record on the exception of who was told and when. */
export function ExceptionCustomerNoticePanel({ item, canEdit }: { item: LogisticsException & ExceptionClaimFields; canEdit: boolean }) {
  const { t } = useTranslation();
  const action = useExceptionAction(item.id);
  const send = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.notifyExceptionCustomer(item.id, payload),
    onSuccess: () => action.done(t("logistics.exceptions.notice_sent")),
    onError: action.fail,
  });
  const cancelled = item.status === "cancelled";
  return (
    <div className="space-y-3">
      <Feedback error={action.error} notice={action.notice} />
      <p className="text-sm text-muted-foreground">
        {item.customer_notified_at ? `${t("logistics.exceptions.customer_notified")} ${new Date(item.customer_notified_at).toLocaleString()}` : t("logistics.exceptions.customer_not_notified")}
      </p>
      {canEdit && !cancelled ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const emails = String(data.get("emails") ?? "").split(/[\s,;]+/).filter(Boolean);
            send.mutate({ recipients: emails.map((email) => ({ email })), subject: data.get("subject"), message: data.get("message") }, { onSuccess: () => form.reset() });
          }}
        >
          <Field><FieldLabel htmlFor="notice-emails">{t("logistics.documents.share_to")}</FieldLabel><Input id="notice-emails" name="emails" required placeholder="name@example.com" /></Field>
          <Field><FieldLabel htmlFor="notice-subject">{t("logistics.documents.share_subject")}</FieldLabel><Input id="notice-subject" name="subject" required maxLength={255} defaultValue={`${item.exception_number} — ${t(`logistics.exception_labels.${item.category}`, item.category.replaceAll("_", " "))}`} /></Field>
          <Field><FieldLabel htmlFor="notice-message">{t("logistics.documents.share_message")}</FieldLabel><Textarea id="notice-message" name="message" required maxLength={5000} /></Field>
          <Button type="submit" className="min-h-11 md:justify-self-end" disabled={send.isPending}>{t("logistics.exceptions.notice_send")}</Button>
        </form>
      ) : null}
    </div>
  );
}
