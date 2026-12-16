"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CornerUpLeft } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import { useTranslation } from "@/store/use-translation";

/**
 * The native approve step. It only appears for a quotation that was submitted into the built-in approval (it has a
 * recorded submitter); approvals owned by a Workflow rule are handled in the Workflow module. The server refuses an
 * approval by the person who submitted the quotation unless they hold the override right.
 */
export default function QuotationApprovalPanel({ quotationId, revisionId, revisionStatus, submittedById, canApprove }: { quotationId: number; revisionId: number; revisionStatus: string; submittedById: number | null; canApprove: boolean }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const [returning, setReturning] = React.useState(false);
  const refresh = async () => { await cache.invalidateQueries({ queryKey: ["logistics", "quotation"] }); await cache.invalidateQueries({ queryKey: ["logistics", "quotations"] }); };
  const fail = (value: unknown) => setError(apiError(value, t("logistics.errors.action", "The action could not be completed.")));
  const approve = useMutation({ mutationFn: () => logisticsApi.approveQuotation(quotationId, revisionId), onSuccess: async () => { setError(""); await refresh(); toast.success(t("logistics.approval.approved", "Quotation approved.")); }, onError: fail });
  const sendBack = useMutation({ mutationFn: (reason: string) => logisticsApi.sendBackQuotation(quotationId, revisionId, reason), onSuccess: async () => { setError(""); setReturning(false); await refresh(); toast.success(t("logistics.approval.sent_back", "Quotation sent back to the preparer.")); }, onError: fail });

  if (revisionStatus !== "pending_approval" || submittedById == null) return null;

  return <Card className="mt-6">
    <CardHeader><CardTitle>{t("logistics.approval.title", "Waiting for approval")}</CardTitle><CardDescription>{t("logistics.approval.description", "This quotation was submitted for approval. Someone other than the person who submitted it must approve it.")}</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-4">
      {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title", "Action failed")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      {!canApprove ? <Alert><AlertDescription>{t("logistics.approval.no_permission", "You do not have permission to approve quotations. An approver has been asked to review it.")}</AlertDescription></Alert> : returning ? <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); setError(""); sendBack.mutate(String(new FormData(event.currentTarget).get("reason") ?? "")); }}>
        <Field><FieldLabel htmlFor="approval-reason">{t("logistics.approval.reason", "What needs to change?")}</FieldLabel><Textarea id="approval-reason" name="reason" rows={3} required maxLength={2000} /></Field>
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setReturning(false)}>{t("common.cancel")}</Button><Button type="submit" disabled={sendBack.isPending}>{sendBack.isPending ? <Spinner data-icon="inline-start" /> : <CornerUpLeft data-icon="inline-start" aria-hidden="true" />}{t("logistics.approval.send_back", "Send back")}</Button></div></form>
        : <div className="flex flex-wrap gap-2"><Button type="button" onClick={() => { setError(""); approve.mutate(); }} disabled={approve.isPending}>{approve.isPending ? <Spinner data-icon="inline-start" /> : <CheckCircle2 data-icon="inline-start" aria-hidden="true" />}{t("logistics.approval.approve", "Approve quotation")}</Button><Button type="button" variant="outline" onClick={() => setReturning(true)}>{t("logistics.approval.send_back", "Send back")}</Button></div>}
    </CardContent>
  </Card>;
}
