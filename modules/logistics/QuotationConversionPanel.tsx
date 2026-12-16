"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Ship } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import type { ConversionPreview } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/**
 * Turns an accepted quotation into a job and bookings. When the route involves several carriers it shows the
 * bookings that will be created (truck -> ocean -> truck is three reservations) and defaults to one per carrier.
 */
export default function QuotationConversionPanel({ quotationId, revisionId, revisionStatus, converted, canConvert }: { quotationId: number; revisionId: number; revisionStatus: string; converted: boolean; canConvert: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [split, setSplit] = React.useState<boolean | null>(null);
  const [error, setError] = React.useState("");
  const active = canConvert && revisionStatus === "accepted" && !converted;
  const preview = useQuery({ queryKey: ["logistics", "conversion-preview", revisionId], enabled: active, queryFn: () => logisticsApi.quotationConversionPreview(quotationId, revisionId).then((response) => response.data.data as ConversionPreview) });
  const willSplit = preview.data?.will_split ?? false;
  const useSplit = split ?? willSplit;
  const convert = useMutation({
    mutationFn: () => logisticsApi.convertQuotation(quotationId, revisionId, useSplit),
    onSuccess: (response) => router.push(`/dashboard/logistics/bookings/${response.data.data.id}`),
    onError: (value) => setError(apiError(value, t("logistics.errors.action", "The action could not be completed."))),
  });

  if (!active) return null;

  return <Card className="mt-6">
    <CardHeader><CardTitle>{t("logistics.conversion.title", "Convert to job and booking")}</CardTitle><CardDescription>{t("logistics.conversion.description", "Creates the forwarding job and the carrier bookings from the accepted option.")}</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-4">
      {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title", "Action failed")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
      {preview.isLoading ? <p role="status" className="flex items-center gap-2 text-sm"><Spinner />{t("logistics.loading")}</p> : null}
      {preview.data?.bookings.length ? <ol className="flex flex-col gap-2" aria-label={t("logistics.conversion.planned", "Bookings that will be created")}>{(useSplit ? preview.data.bookings : [{ provider: null, mode: null, origin: preview.data.bookings[0].origin, destination: preview.data.bookings[preview.data.bookings.length - 1].destination, legs: preview.data.bookings.flatMap((booking) => booking.legs) }]).map((booking, index) => <li key={index} className="rounded-xl border p-3 text-sm">
        <p className="font-semibold">{t("logistics.conversion.booking", "Booking")} {index + 1}{booking.provider ? ` · ${booking.provider}` : ""}{booking.mode ? ` · ${booking.mode}` : ""}</p>
        <p className="text-muted-foreground">{booking.origin ?? "—"} → {booking.destination ?? "—"}</p>
        <ul className="mt-1 text-xs text-muted-foreground">{booking.legs.map((leg) => <li key={leg.sequence}>{leg.sequence}. {leg.origin} → {leg.destination}{leg.mode ? ` (${leg.mode})` : ""}</li>)}</ul>
      </li>)}</ol> : null}
      {willSplit ? <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={useSplit} onChange={(event) => setSplit(event.target.checked)} />{t("logistics.conversion.one_per_carrier", "Create one booking per carrier (recommended: each carrier needs its own reservation)")}</label> : preview.data ? <p className="text-sm text-muted-foreground">{t("logistics.conversion.single", "One booking will be created for the whole route.")}</p> : null}
      <div className="flex justify-end"><Button type="button" onClick={() => { setError(""); convert.mutate(); }} disabled={convert.isPending || preview.isLoading}>{convert.isPending ? <Spinner data-icon="inline-start" /> : <Ship data-icon="inline-start" aria-hidden="true" />}{t("logistics.actions.convert_booking")}</Button></div>
    </CardContent>
  </Card>;
}
