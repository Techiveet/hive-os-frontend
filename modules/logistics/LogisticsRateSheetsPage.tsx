"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import { RATE_TYPES, SERVICE_TYPES, apiError } from "@/modules/logistics/constants";
import { LogisticsPagination } from "@/modules/logistics/LogisticsPagination";
import { RateLinesEditor, emptyRateLine, rateLinePayload, type RateLineDraft } from "@/modules/logistics/RateLinesEditor";
import type { LogisticsReferences, RateSheet } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

export default function LogisticsRateSheetsPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission, isLoaded } = usePermissions();
  const canCreate = isLoaded && hasAnyPermission(["create_logistics_rates", "manage_logistics"]);
  const canSeeBuy = hasAnyPermission(["view_logistics_buy_costs", "manage_logistics"]);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [showCreate, setShowCreate] = React.useState(false);
  const [formError, setFormError] = React.useState("");
  const [lines, setLines] = React.useState<RateLineDraft[]>([emptyRateLine()]);
  const ratesQuery = useQuery({ queryKey: ["logistics", "rates", search, status, page], queryFn: () => logisticsApi.rateSheets({ search: search || undefined, status: status || undefined, page }).then((response) => response.data) });
  const refsQuery = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences), enabled: showCreate });
  const createRate = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createRateSheet(payload),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: ["logistics", "rates"] }); setShowCreate(false); setLines([emptyRateLine()]); toast.success(t("logistics.rates.created", "Rate sheet created.")); },
    onError: (error) => setFormError(apiError(error, t("logistics.errors.save", "The change could not be saved."))),
  });
  const rates = (ratesQuery.data?.data ?? []) as RateSheet[];
  const meta = ratesQuery.data?.meta as { current_page?: number; last_page?: number; total?: number } | undefined;
  const refs = refsQuery.data;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFormError("");
    const values = new FormData(event.currentTarget);
    const numberOrNull = (name: string) => values.get(name) ? Number(values.get(name)) : null;
    createRate.mutate({
      name: values.get("name"), rate_type: values.get("rate_type") || "carrier", supplier_id: numberOrNull("supplier_id"),
      sales_customer_id: numberOrNull("sales_customer_id"), transport_mode_id: numberOrNull("transport_mode_id"),
      origin_node_id: numberOrNull("origin_node_id"), destination_node_id: numberOrNull("destination_node_id"),
      service_type: values.get("service_type") || null, equipment_type_id: numberOrNull("equipment_type_id"), currency: values.get("currency"), notes: values.get("notes") || null,
      version: { effective_date: values.get("effective_date"), expiry_date: values.get("expiry_date") || null, lines: lines.map((line, index) => rateLinePayload(line, index, true)) },
    });
  };

  return <main className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t("logistics.eyebrow")}</p><h1 className="text-3xl font-black tracking-tight">{t("logistics.rates.title")}</h1><p className="text-sm text-muted-foreground">{t("logistics.rates.subtitle")}</p></div>
      {canCreate ? <Button type="button" onClick={() => setShowCreate((value) => !value)}><Plus data-icon="inline-start" aria-hidden="true" />{showCreate ? t("common.cancel") : t("logistics.actions.new_rate")}</Button> : null}
    </header>

    {showCreate ? <Card>
      <CardHeader><CardTitle>{t("logistics.rates.create_title")}</CardTitle><CardDescription>{t("logistics.rates.create_description")}</CardDescription></CardHeader>
      <CardContent><form onSubmit={submit} className="flex flex-col gap-6">
        {formError ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.validation_title")}</AlertTitle><AlertDescription>{formError}</AlertDescription></Alert> : null}
        {!canSeeBuy ? <Alert variant="destructive"><AlertDescription>{t("logistics.rates.create_needs_buy_access", "Creating a rate sheet requires buy-cost access, because every line needs a buy rate.")}</AlertDescription></Alert> : null}
        <FieldSet><FieldLegend>{t("logistics.rates.scope")}</FieldLegend><FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
          <Field><FieldLabel htmlFor="rate-name">{t("logistics.fields.name")}</FieldLabel><Input id="rate-name" name="name" required maxLength={180} /></Field>
          <Field><FieldLabel htmlFor="rate-type">{t("logistics.fields.rate_type", "Rate type")}</FieldLabel><NativeSelect id="rate-type" name="rate_type" defaultValue="carrier">{RATE_TYPES.map((type) => <option key={type} value={type}>{t(`logistics.rate_type.${type}`, type)}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-provider">{t("logistics.fields.provider")}</FieldLabel><NativeSelect id="rate-provider" name="supplier_id"><option value="">{t("logistics.optional.any_provider")}</option>{refs?.suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-customer">{t("logistics.fields.customer")}</FieldLabel><NativeSelect id="rate-customer" name="sales_customer_id"><option value="">{t("logistics.rates.general_rate")}</option>{refs?.customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-mode">{t("logistics.fields.mode")}</FieldLabel><NativeSelect id="rate-mode" name="transport_mode_id"><option value="">{t("logistics.optional.any_mode")}</option>{refs?.modes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-origin">{t("logistics.fields.origin")}</FieldLabel><NativeSelect id="rate-origin" name="origin_node_id"><option value="">{t("logistics.optional.any_origin")}</option>{refs?.nodes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-destination">{t("logistics.fields.destination")}</FieldLabel><NativeSelect id="rate-destination" name="destination_node_id"><option value="">{t("logistics.optional.any_destination")}</option>{refs?.nodes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-service">{t("logistics.fields.service")}</FieldLabel><NativeSelect id="rate-service" name="service_type"><option value="">{t("logistics.rates.all_services", "Any service")}</option>{SERVICE_TYPES.map((type) => <option key={type} value={type}>{t(`logistics.service_type.${type}`, type.replaceAll("_", " "))}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-equipment">{t("logistics.fields.equipment_type", "Container / equipment type")}</FieldLabel><NativeSelect id="rate-equipment" name="equipment_type_id"><option value="">{t("logistics.rates.any_equipment", "Any / not container-specific")}</option>{refs?.equipment_types.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="rate-currency">{t("logistics.fields.currency")}</FieldLabel><CurrencySelect id="rate-currency" name="currency" defaultValue="USD" required /></Field>
          <Field><FieldLabel htmlFor="rate-effective">{t("logistics.fields.effective_date")}</FieldLabel><Input id="rate-effective" name="effective_date" type="date" required /></Field>
          <Field><FieldLabel htmlFor="rate-expiry">{t("logistics.fields.expiry_date")}</FieldLabel><Input id="rate-expiry" name="expiry_date" type="date" /></Field>
        </FieldGroup></FieldSet>
        <FieldSet><FieldLegend>{t("logistics.rates.charge_lines", "Charge lines")}</FieldLegend>
          <RateLinesEditor lines={lines} onChange={setLines} chargeCodes={refs?.charge_codes ?? []} taxRates={refs?.tax_rates ?? []} canSeeBuy />
        </FieldSet>
        <div className="flex justify-end"><Button type="submit" disabled={createRate.isPending || refsQuery.isLoading || !canSeeBuy}>{createRate.isPending ? <Spinner data-icon="inline-start" /> : <Plus data-icon="inline-start" aria-hidden="true" />}{createRate.isPending ? t("common.saving") : t("logistics.actions.create_rate")}</Button></div>
      </form></CardContent>
    </Card> : null}

    <Card><CardHeader><CardTitle>{t("logistics.rates.directory")}</CardTitle><CardDescription>{t("logistics.rates.directory_description")}</CardDescription></CardHeader><CardContent className="flex flex-col gap-4">
      <FieldGroup className="grid md:grid-cols-[minmax(16rem,1fr)_14rem]"><Field><FieldLabel htmlFor="rates-search">{t("logistics.fields.search")}</FieldLabel><div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 size-5 text-muted-foreground" aria-hidden="true" /><Input id="rates-search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="pl-10" /></div></Field><Field><FieldLabel htmlFor="rates-status">{t("logistics.fields.status")}</FieldLabel><NativeSelect id="rates-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">{t("logistics.status.all")}</option>{["draft", "active", "expired", "superseded"].map((value) => <option key={value} value={value}>{t(`logistics.status.${value}`)}</option>)}</NativeSelect></Field></FieldGroup>
      {ratesQuery.isLoading ? <div className="flex items-center gap-2" role="status"><Spinner />{t("logistics.loading")}</div> : ratesQuery.isError ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.rates")}</AlertDescription></Alert> : rates.length === 0 ? <Empty><EmptyHeader><EmptyMedia variant="icon"><Search aria-hidden="true" /></EmptyMedia><EmptyTitle>{t("logistics.empty.rates_title")}</EmptyTitle><EmptyDescription>{t("logistics.empty.rates_description")}</EmptyDescription></EmptyHeader></Empty> : <div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.rates.caption")}</caption><TableHeader><TableRow><TableHead scope="col">{t("logistics.fields.rate_sheet")}</TableHead><TableHead scope="col">{t("logistics.fields.provider")}</TableHead><TableHead scope="col">{t("logistics.fields.route")}</TableHead><TableHead scope="col">{t("logistics.fields.mode")}</TableHead><TableHead scope="col">{t("logistics.fields.currency")}</TableHead><TableHead scope="col">{t("logistics.fields.version")}</TableHead><TableHead scope="col">{t("logistics.fields.status")}</TableHead></TableRow></TableHeader><TableBody>{rates.map((rate) => <TableRow key={rate.id}><TableCell><Button variant="link" asChild className="px-0"><Link href={`/dashboard/logistics/rates/${rate.id}`}>{rate.rate_sheet_number}<span className="sr-only"> — {rate.name}</span></Link></Button><div className="text-xs text-muted-foreground">{rate.name}</div></TableCell><TableCell>{rate.supplier?.name ?? t("logistics.rates.general_provider")}</TableCell><TableCell>{rate.origin_node?.code ?? "*"} → {rate.destination_node?.code ?? "*"}</TableCell><TableCell>{rate.transport_mode?.name ?? t("logistics.rates.all_modes")}</TableCell><TableCell>{rate.currency}</TableCell><TableCell>{rate.current_version}</TableCell><TableCell><Badge variant={rate.status === "active" ? "default" : "secondary"}>{t(`logistics.status.${rate.status}`)}</Badge></TableCell></TableRow>)}</TableBody></Table></div>}
      <LogisticsPagination meta={meta} page={page} onPage={setPage} busy={ratesQuery.isFetching} label={t("logistics.rates.pagination", "Rate sheets pagination")} />
    </CardContent></Card>
  </main>;
}
