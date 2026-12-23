"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import { useTranslation } from "@/store/use-translation";

type Invoice = { id: number; request_number: string; status: string };
type Line = { id: number; description: string; billed: string; credited: string; remaining: string };
type Note = { id: number; number: string; date: string; total: string; reason: string };
type Summary = { currency: string; lines: Line[]; credit_notes: Note[] };

/** Issue full or partial customer credit notes against posted Logistics invoices. */
export function LogisticsCreditNotes({ requests }: { requests: Invoice[] }) {
  const { t } = useTranslation();
  const [selected, setSelected] = React.useState("");
  const posted = requests.filter((request) => request.status === "posted");
  if (posted.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("logistics.finance.credit_notes", "Customer credit notes")}</CardTitle>
        <CardDescription>{t("logistics.finance.credit_notes_help", "Credit all or part of a posted invoice. It posts to Finance and reduces revenue for the business area.")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <NativeSelect aria-label={t("logistics.finance.credit_invoice", "Invoice to credit")} value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">{t("logistics.finance.credit_choose", "Choose a posted invoice")}</option>
          {posted.map((request) => <option key={request.id} value={request.id}>{request.request_number}</option>)}
        </NativeSelect>
        {selected ? <CreditForm key={selected} requestId={Number(selected)} /> : null}
      </CardContent>
    </Card>
  );
}

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function CreditForm({ requestId }: { requestId: number }) {
  const { t } = useTranslation();
  const { hasAnyPermission } = usePermissions();
  const client = useQueryClient();
  const [amounts, setAmounts] = React.useState<Record<number, string>>({});
  const [reason, setReason] = React.useState("");
  const [date, setDate] = React.useState(() => new Date().toLocaleDateString("en-CA"));
  // One key per credit note, so a double click or a retry cannot credit twice.
  const [key, setKey] = React.useState(newKey);

  const summary = useQuery({
    queryKey: ["logistics", "credit-notes", requestId],
    queryFn: () => logisticsApi.creditNotes(requestId).then((response) => response.data.data as Summary),
  });
  const issue = useMutation({
    mutationFn: () => logisticsApi.createCreditNote(requestId, {
      idempotency_key: key, date, reason,
      lines: Object.entries(amounts).filter(([, amount]) => Number(amount) > 0).map(([id, amount]) => ({ billing_line_id: Number(id), amount })),
    }),
    onSuccess: () => {
      setAmounts({});
      setReason("");
      setKey(newKey());
      return client.invalidateQueries({ queryKey: ["logistics"] });
    },
  });

  if (summary.isLoading) return <Spinner />;
  if (!summary.data) return <p role="alert" className="text-sm text-destructive">{apiError(summary.error, t("logistics.mto.load_failed", "Could not load the records. Refresh to try again."))}</p>;

  const { currency, lines, credit_notes: notes } = summary.data;
  const allowed = hasAnyPermission(["approve_logistics_charges", "manage_logistics"]);
  const open = lines.some((line) => Number(line.remaining) > 0);
  const ready = reason.trim() !== "" && date !== "" && Object.values(amounts).some((amount) => Number(amount) > 0);

  return (
    <div className="space-y-4">
      {lines.map((line) => (
        <div key={line.id} className="grid gap-2 sm:grid-cols-[1fr_12rem] sm:items-center">
          <div className="text-sm">
            <p className="font-medium">{line.description}</p>
            <p className="text-muted-foreground">
              {t("logistics.finance.billed", "Billed")} {line.billed} {currency} · {t("logistics.finance.credited", "Credited")} {line.credited} · {t("logistics.finance.remaining", "Remaining")} {line.remaining}
            </p>
          </div>
          {allowed && Number(line.remaining) > 0 ? (
            <Input type="number" min="0" max={line.remaining} step="0.01" aria-label={`${t("logistics.finance.credit_amount", "Credit amount before tax")}: ${line.description}`} placeholder={t("logistics.finance.credit_amount", "Credit amount before tax")} value={amounts[line.id] ?? ""} onChange={(event) => setAmounts((current) => ({ ...current, [line.id]: event.target.value }))} />
          ) : null}
        </div>
      ))}
      {allowed && open ? (
        <div className="space-y-2">
          <Button type="button" variant="outline" onClick={() => setAmounts(Object.fromEntries(lines.map((line) => [line.id, line.remaining])))}>{t("logistics.finance.credit_full", "Credit everything remaining")}</Button>
          <Input type="date" aria-label={t("logistics.finance.credit_date", "Credit note date")} value={date} onChange={(event) => setDate(event.target.value)} />
          <Input aria-label={t("logistics.finance.credit_reason", "Reason")} placeholder={t("logistics.finance.credit_reason", "Reason")} value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} />
          <Button type="button" disabled={!ready || issue.isPending} onClick={() => issue.mutate()}>{t("logistics.finance.credit_issue", "Issue credit note")}</Button>
        </div>
      ) : null}
      {issue.isError ? <p role="alert" className="text-sm text-destructive">{apiError(issue.error, t("logistics.finance.credit_failed", "Could not issue the credit note."))}</p> : null}
      {notes.map((note) => <p key={note.id} className="text-sm">{note.number} · {note.date} · {note.total} {currency} · {note.reason}</p>)}
    </div>
  );
}
