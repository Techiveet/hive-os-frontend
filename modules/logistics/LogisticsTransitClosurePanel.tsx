"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Landmark } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError, toUtcTimestamp } from "@/modules/logistics/constants";
import type { CustomsCase } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/** Records the customs confirmation that a transit shipment arrived and the transit is closed. Shown for transit cases only. */
export default function LogisticsTransitClosurePanel({ item, canEdit }: { item: CustomsCase; canEdit: boolean }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const cleared = ["cleared", "released"].includes(item.status);

  const record = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.recordCustomsTransitClosure(item.id, payload),
    onSuccess: async () => {
      setError("");
      setMessage(t("logistics.transit_corridor.closure_done", "Transit closure recorded."));
      await cache.invalidateQueries({ queryKey: ["logistics", "customs"] });
    },
    onError: (failure) => setError(apiError(failure, t("logistics.errors.customs_save"))),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("logistics.transit_corridor.closure_title", "Transit closure")}</CardTitle>
        <CardDescription>{t("logistics.transit_corridor.closure_description", "Record the closure reference when customs confirms the cargo arrived at its destination.")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div aria-live="polite">
          {message ? <Alert><AlertTitle>{message}</AlertTitle></Alert> : null}
          {error ? <Alert variant="destructive"><AlertTitle>{error}</AlertTitle></Alert> : null}
        </div>
        {item.transit_closed_at ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <CheckCircle2 aria-hidden="true" className="size-4" />
            <span className="font-medium">{t("logistics.transit_corridor.closed", "Transit closed")}</span>
            <span className="font-mono">{item.transit_closure_reference}</span>
            <span className="text-muted-foreground">{new Date(item.transit_closed_at).toLocaleString()}</span>
          </p>
        ) : !cleared ? (
          <p className="text-sm text-muted-foreground">{t("logistics.transit_corridor.closure_waiting", "Once customs has cleared this case you can record the transit closure.")}</p>
        ) : canEdit ? (
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const closedAt = String(data.get("transit_closed_at") ?? "").trim();
              const notes = String(data.get("notes") ?? "").trim();
              setMessage("");
              setError("");
              record.mutate({
                transit_closure_reference: String(data.get("transit_closure_reference") ?? "").trim(),
                transit_closed_at: closedAt ? toUtcTimestamp(closedAt) : null,
                notes: notes || null,
              });
            }}
          >
            <Field>
              <FieldLabel htmlFor="transit-closure-ref">{t("logistics.transit_corridor.closure_reference", "Closure reference")}</FieldLabel>
              <Input id="transit-closure-ref" name="transit_closure_reference" required maxLength={120} />
            </Field>
            <Field>
              <FieldLabel htmlFor="transit-closed-at">{t("logistics.transit_corridor.closed_at", "Closed at")}</FieldLabel>
              <Input id="transit-closed-at" name="transit_closed_at" type="datetime-local" />
            </Field>
            <Field className="md:col-span-2">
              <FieldLabel htmlFor="transit-closure-notes">{t("logistics.transit_corridor.closure_notes", "Notes")}</FieldLabel>
              <Textarea id="transit-closure-notes" name="notes" maxLength={4000} rows={2} />
            </Field>
            <Button className="min-h-11 self-end md:col-span-2 md:w-fit" disabled={record.isPending}>
              {record.isPending ? <Spinner /> : <Landmark aria-hidden="true" />}
              {t("logistics.transit_corridor.closure_submit", "Record transit closure")}
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
