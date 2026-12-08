"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { SERVICE_TYPES, apiError } from "@/modules/logistics/constants";
import type { LogisticsReferences, MarginRule } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/**
 * "Buy + X%" pricing rules. A rate line set to "Buy + margin rule" takes its sell price from the most specific
 * active rule when a quote is priced; the result is frozen into the quote, so editing a rule never reprices a
 * quote that already exists.
 */
export default function LogisticsMarginRulesPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canManage = hasAnyPermission(["approve_logistics_rates", "manage_logistics"]);
  const [showCreate, setShowCreate] = React.useState(false);
  const [error, setError] = React.useState("");
  const rulesQuery = useQuery({ queryKey: ["logistics", "margin-rules"], queryFn: () => logisticsApi.marginRules({ per_page: 100 }).then((response) => response.data) });
  const refsQuery = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences) });
  const refresh = () => cache.invalidateQueries({ queryKey: ["logistics", "margin-rules"] });
  const create = useMutation({ mutationFn: (payload: Record<string, unknown>) => logisticsApi.createMarginRule(payload), onSuccess: async () => { setError(""); setShowCreate(false); await refresh(); toast.success(t("logistics.margin_rules.created", "Margin rule created.")); }, onError: (value) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))) });
  const toggle = useMutation({ mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) => logisticsApi.updateMarginRule(id, { is_active }), onSuccess: async () => { setError(""); await refresh(); }, onError: (value) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))) });
  const refs = refsQuery.data;
  const rules = (rulesQuery.data?.data ?? []) as MarginRule[];

  const scope = (rule: MarginRule) => {
    const parts = [
      rule.sales_customer_id ? refs?.customers.find((item) => item.id === rule.sales_customer_id)?.name ?? `#${rule.sales_customer_id}` : null,
      rule.charge_code_id ? refs?.charge_codes.find((item) => item.id === rule.charge_code_id)?.code ?? `#${rule.charge_code_id}` : null,
      rule.origin_node_id || rule.destination_node_id ? `${rule.origin_node_id ? refs?.nodes.find((item) => item.id === rule.origin_node_id)?.code ?? `#${rule.origin_node_id}` : "*"} → ${rule.destination_node_id ? refs?.nodes.find((item) => item.id === rule.destination_node_id)?.code ?? `#${rule.destination_node_id}` : "*"}` : null,
      rule.transport_mode_id ? refs?.modes.find((item) => item.id === rule.transport_mode_id)?.name ?? `#${rule.transport_mode_id}` : null,
      rule.service_type ? t(`logistics.service_type.${rule.service_type}`, rule.service_type.replaceAll("_", " ")) : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : t("logistics.margin_rules.scope_all", "All shipments");
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget);
    const num = (name: string) => (data.get(name) ? Number(data.get(name)) : null);
    const text = (name: string) => (String(data.get(name) ?? "").trim() || null);
    create.mutate({ name: text("name"), markup_percentage: text("markup_percentage"), sales_customer_id: num("sales_customer_id"), charge_code_id: num("charge_code_id"), origin_node_id: num("origin_node_id"), destination_node_id: num("destination_node_id"), transport_mode_id: num("transport_mode_id"), service_type: text("service_type"), valid_from: text("valid_from"), valid_until: text("valid_until"), notes: text("notes") });
  };

  return <main className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t("logistics.eyebrow")}</p><h1 className="text-3xl font-black tracking-tight">{t("logistics.margin_rules.title", "Margin rules")}</h1><p className="max-w-3xl text-sm text-muted-foreground">{t("logistics.margin_rules.subtitle", "Rate lines set to “Buy + margin rule” take their sell price from the most specific active rule: customer first, then charge code, then lane, mode and service. A quote keeps the price it was given, so changing a rule never reprices an existing quote.")}</p></div>
      {canManage ? <Button type="button" onClick={() => setShowCreate((value) => !value)}><Plus data-icon="inline-start" aria-hidden="true" />{showCreate ? t("common.cancel") : t("logistics.margin_rules.new", "New margin rule")}</Button> : null}
    </header>
    {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.validation_title")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}

    {showCreate ? <Card><CardHeader><CardTitle>{t("logistics.margin_rules.new", "New margin rule")}</CardTitle><CardDescription>{t("logistics.margin_rules.new_description", "Leave a scope field empty to match anything. More fields filled in means a more specific rule.")}</CardDescription></CardHeader><CardContent>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
          <Field><FieldLabel htmlFor="margin-name">{t("logistics.fields.name")}</FieldLabel><Input id="margin-name" name="name" required maxLength={120} /></Field>
          <Field><FieldLabel htmlFor="margin-markup">{t("logistics.margin_rules.markup", "Markup on buy rate (%)")}</FieldLabel><Input id="margin-markup" name="markup_percentage" inputMode="decimal" required /><FieldDescription>{t("logistics.margin_rules.markup_hint", "15 means the sell rate is the buy rate plus 15%.")}</FieldDescription></Field>
          <Field><FieldLabel htmlFor="margin-customer">{t("logistics.fields.customer")}</FieldLabel><NativeSelect id="margin-customer" name="sales_customer_id"><option value="">{t("logistics.margin_rules.any_customer", "Any customer")}</option>{refs?.customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="margin-charge">{t("logistics.fields.charge_code", "Charge code")}</FieldLabel><NativeSelect id="margin-charge" name="charge_code_id"><option value="">{t("logistics.margin_rules.any_charge", "Any charge")}</option>{refs?.charge_codes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="margin-origin">{t("logistics.fields.origin")}</FieldLabel><NativeSelect id="margin-origin" name="origin_node_id"><option value="">{t("logistics.optional.any_origin")}</option>{refs?.nodes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="margin-destination">{t("logistics.fields.destination")}</FieldLabel><NativeSelect id="margin-destination" name="destination_node_id"><option value="">{t("logistics.optional.any_destination")}</option>{refs?.nodes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="margin-mode">{t("logistics.fields.mode")}</FieldLabel><NativeSelect id="margin-mode" name="transport_mode_id"><option value="">{t("logistics.optional.any_mode")}</option>{refs?.modes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="margin-service">{t("logistics.fields.service")}</FieldLabel><NativeSelect id="margin-service" name="service_type"><option value="">{t("logistics.rates.all_services", "Any service")}</option>{SERVICE_TYPES.map((type) => <option key={type} value={type}>{t(`logistics.service_type.${type}`, type.replaceAll("_", " "))}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="margin-from">{t("logistics.margin_rules.valid_from", "Valid from")}</FieldLabel><Input id="margin-from" name="valid_from" type="date" /></Field>
          <Field><FieldLabel htmlFor="margin-until">{t("logistics.margin_rules.valid_until", "Valid until")}</FieldLabel><Input id="margin-until" name="valid_until" type="date" /></Field>
          <Field className="md:col-span-2 xl:col-span-3"><FieldLabel htmlFor="margin-notes">{t("logistics.fields.notes")}</FieldLabel><Input id="margin-notes" name="notes" maxLength={2000} /></Field>
        </FieldGroup>
        <div className="flex justify-end"><Button type="submit" disabled={create.isPending}>{create.isPending ? <Spinner data-icon="inline-start" /> : <Plus data-icon="inline-start" aria-hidden="true" />}{t("logistics.margin_rules.create", "Create margin rule")}</Button></div>
      </form></CardContent></Card> : null}

    <Card><CardHeader><CardTitle>{t("logistics.margin_rules.directory", "Rules")}</CardTitle><CardDescription>{t("logistics.margin_rules.directory_description", "Deactivate a rule instead of deleting it, so past pricing stays explainable.")}</CardDescription></CardHeader><CardContent>
      {rulesQuery.isLoading ? <div className="flex items-center gap-2" role="status"><Spinner />{t("logistics.loading")}</div>
        : rulesQuery.isError ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.margin_rules.load_error", "Margin rules could not be loaded.")}</AlertDescription></Alert>
        : rules.length === 0 ? <Empty><EmptyHeader><EmptyTitle>{t("logistics.margin_rules.empty_title", "No margin rules yet")}</EmptyTitle><EmptyDescription>{t("logistics.margin_rules.empty_description", "Create a rule, then set rate lines to “Buy + margin rule”.")}</EmptyDescription></EmptyHeader></Empty>
        : <div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.margin_rules.title", "Margin rules")}</caption><TableHeader><TableRow><TableHead scope="col">{t("logistics.fields.name")}</TableHead><TableHead scope="col">{t("logistics.margin_rules.applies_to", "Applies to")}</TableHead><TableHead scope="col">{t("logistics.margin_rules.markup_short", "Markup")}</TableHead><TableHead scope="col">{t("logistics.margin_rules.validity", "Validity")}</TableHead><TableHead scope="col">{t("logistics.fields.status")}</TableHead>{canManage ? <TableHead scope="col"><span className="sr-only">{t("logistics.margin_rules.actions", "Actions")}</span></TableHead> : null}</TableRow></TableHeader><TableBody>
          {rules.map((rule) => <TableRow key={rule.id}>
            <TableCell className="font-medium">{rule.name}{rule.notes ? <div className="text-xs font-normal text-muted-foreground">{rule.notes}</div> : null}</TableCell>
            <TableCell>{scope(rule)}</TableCell>
            <TableCell>{Number(rule.markup_percentage)}%</TableCell>
            <TableCell>{rule.valid_from || rule.valid_until ? `${rule.valid_from ?? "…"} → ${rule.valid_until ?? "…"}` : t("logistics.rates.open_ended")}</TableCell>
            <TableCell><Badge variant={rule.is_active ? "default" : "secondary"}>{rule.is_active ? t("logistics.margin_rules.active", "Active") : t("logistics.margin_rules.inactive", "Inactive")}</Badge></TableCell>
            {canManage ? <TableCell><Button type="button" variant="outline" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: rule.id, is_active: !rule.is_active })}>{rule.is_active ? t("logistics.margin_rules.deactivate", "Deactivate") : t("logistics.margin_rules.activate", "Activate")}</Button></TableCell> : null}
          </TableRow>)}</TableBody></Table></div>}
    </CardContent></Card>
  </main>;
}
