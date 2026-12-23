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
import { LogisticsCustomerPortalPanel } from "@/modules/logistics/LogisticsCustomerPortalPanel";
import { apiError } from "@/modules/logistics/constants";
import { LogisticsPagination } from "@/modules/logistics/LogisticsPagination";
import type { LogisticsCustomer } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const emptyForm = { code: "", name: "", segment: "", email: "", phone: "", city: "", address: "", tin: "", payment_terms_days: "0", notes: "", is_active: true };
type Form = typeof emptyForm;

/**
 * Customers for Logistics: create and maintain the companies freight is quoted and booked for. This works
 * under the Logistics licence on its own. Customers are never deleted, only deactivated, so every quotation,
 * booking and job that refers to one stays readable.
 */
export default function LogisticsCustomersPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission, isLoaded } = usePermissions();
  const canView = isLoaded && hasAnyPermission(["view_logistics_customers", "manage_logistics_customers", "manage_logistics"]);
  const canManage = isLoaded && hasAnyPermission(["manage_logistics_customers", "manage_logistics"]);
  const canManagePortal = isLoaded && hasAnyPermission(["manage_logistics_customer_portal", "manage_logistics"]);
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [editing, setEditing] = React.useState<LogisticsCustomer | "new" | null>(null);
  const [form, setForm] = React.useState<Form>(emptyForm);
  React.useEffect(() => { const handle = setTimeout(() => { setDebounced(search.trim()); setPage(1); }, 300); return () => clearTimeout(handle); }, [search]);

  const query = useQuery({
    queryKey: ["logistics", "customers", debounced, status, page],
    enabled: canView,
    queryFn: () => logisticsApi.customers({ search: debounced || undefined, is_active: status || undefined, page }).then((response) => response.data),
  });
  const rows = (query.data?.data ?? []) as LogisticsCustomer[];
  const meta = query.data?.meta as { current_page?: number; last_page?: number; total?: number } | undefined;

  const open = (customer: LogisticsCustomer | "new") => {
    setEditing(customer);
    setForm(customer === "new" ? emptyForm : {
      code: customer.code, name: customer.name, segment: customer.segment ?? "", email: customer.email ?? "", phone: customer.phone ?? "",
      city: customer.city ?? "", address: customer.address ?? "", tin: customer.tin ?? "", payment_terms_days: String(customer.payment_terms_days ?? 0),
      notes: customer.notes ?? "", is_active: customer.is_active,
    });
  };
  const set = (name: keyof Form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const refresh = () => cache.invalidateQueries({ queryKey: ["logistics"] });

  const save = useMutation({
    mutationFn: () => {
      const payload = { ...form, payment_terms_days: Number(form.payment_terms_days || 0), code: form.code.trim() || undefined };
      return editing === "new" || editing === null ? logisticsApi.createCustomer(payload) : logisticsApi.updateCustomer(editing.id, payload);
    },
    onSuccess: () => { toast.success(t("logistics.customers.saved", "Customer saved.")); setEditing(null); refresh(); },
    onError: (error) => toast.error(apiError(error, t("logistics.customers.save_failed", "Could not save the customer."))),
  });
  const toggle = useMutation({
    mutationFn: (customer: LogisticsCustomer) => logisticsApi.updateCustomer(customer.id, { is_active: !customer.is_active }),
    onSuccess: refresh,
    onError: (error) => toast.error(apiError(error, t("logistics.customers.save_failed", "Could not save the customer."))),
  });

  if (!isLoaded) return <div className="flex justify-center p-8"><Spinner /></div>;
  if (!canView) return <Alert><AlertTitle>{t("logistics.customers.title", "Customers")}</AlertTitle><AlertDescription>{t("logistics.customers.no_access", "You do not have access to customers.")}</AlertDescription></Alert>;

  return <div className="space-y-6">
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div><CardTitle>{t("logistics.customers.title", "Customers")}</CardTitle><CardDescription>{t("logistics.customers.description", "The companies freight is quoted and booked for. Customers created here are the same records other modules use, so nothing is duplicated.")}</CardDescription></div>
        {canManage ? <Button type="button" onClick={() => open("new")}><Plus aria-hidden="true" />{t("logistics.customers.add", "New customer")}</Button> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[1fr_12rem]">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("logistics.customers.search", "Search by name, code, phone or email")} aria-label={t("logistics.customers.search", "Search by name, code, phone or email")} autoComplete="off" />
          <NativeSelect value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label={t("logistics.customers.status", "Status")}>
            <option value="">{t("logistics.customers.status_all", "All")}</option>
            <option value="1">{t("logistics.customers.status_active", "Active")}</option>
            <option value="0">{t("logistics.customers.status_inactive", "Inactive")}</option>
          </NativeSelect>
        </div>
        {query.isLoading ? <div className="flex justify-center p-8"><Spinner /></div>
          : rows.length === 0 ? <Empty><EmptyHeader><EmptyTitle>{t("logistics.customers.empty", "No customers found")}</EmptyTitle><EmptyDescription>{t("logistics.customers.empty_hint", "Create a customer to start quoting freight.")}</EmptyDescription></EmptyHeader></Empty>
          : <div className="overflow-x-auto"><Table>
            <TableHeader><TableRow>
              <TableHead>{t("logistics.customers.code", "Code")}</TableHead><TableHead>{t("logistics.customers.name", "Name")}</TableHead><TableHead>{t("logistics.customers.contact", "Contact")}</TableHead>
              <TableHead>{t("logistics.customers.city", "City")}</TableHead><TableHead>{t("logistics.customers.terms", "Payment terms (days)")}</TableHead><TableHead>{t("logistics.customers.status", "Status")}</TableHead>
              {canManage ? <TableHead className="text-right">{t("logistics.customers.actions", "Actions")}</TableHead> : null}
            </TableRow></TableHeader>
            <TableBody>{rows.map((customer) => <TableRow key={customer.id}>
              <TableCell className="font-mono text-xs">{customer.code}</TableCell>
              <TableCell className="font-medium">{customer.name}</TableCell>
              <TableCell className="text-sm">{[customer.email, customer.phone].filter(Boolean).join(" · ") || "—"}</TableCell>
              <TableCell>{customer.city || "—"}</TableCell>
              <TableCell>{customer.payment_terms_days}</TableCell>
              <TableCell><Badge variant={customer.is_active ? "default" : "secondary"}>{customer.is_active ? t("logistics.customers.status_active", "Active") : t("logistics.customers.status_inactive", "Inactive")}</Badge></TableCell>
              {canManage ? <TableCell className="space-x-2 text-right">
                <Button type="button" size="sm" variant="outline" onClick={() => open(customer)}>{t("logistics.customers.edit", "Edit")}</Button>
                <Button type="button" size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate(customer)}>{customer.is_active ? t("logistics.customers.deactivate", "Deactivate") : t("logistics.customers.activate", "Activate")}</Button>
              </TableCell> : null}
            </TableRow>)}</TableBody>
          </Table></div>}
        <LogisticsPagination meta={meta} page={page} onPage={setPage} busy={query.isFetching} label={t("logistics.customers.pagination", "Customers pagination")} />
      </CardContent>
    </Card>

    {canManagePortal ? <LogisticsCustomerPortalPanel /> : null}
    {canManage && editing ? <Card>
      <CardHeader><CardTitle>{editing === "new" ? t("logistics.customers.add", "New customer") : t("logistics.customers.edit_title", "Edit customer")}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={(event) => { event.preventDefault(); save.mutate(); }} className="space-y-4">
          <FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
            <Field><FieldLabel htmlFor="cust-name">{t("logistics.customers.name", "Name")}</FieldLabel><Input id="cust-name" value={form.name} onChange={set("name")} required maxLength={220} /></Field>
            <Field><FieldLabel htmlFor="cust-code">{t("logistics.customers.code", "Code")}</FieldLabel><Input id="cust-code" value={form.code} onChange={set("code")} maxLength={60} />{editing === "new" ? <FieldDescription>{t("logistics.customers.code_hint", "Leave blank to generate a code.")}</FieldDescription> : null}</Field>
            <Field><FieldLabel htmlFor="cust-segment">{t("logistics.customers.segment", "Segment")}</FieldLabel><Input id="cust-segment" value={form.segment} onChange={set("segment")} maxLength={80} /></Field>
            <Field><FieldLabel htmlFor="cust-email">{t("logistics.customers.email", "Email")}</FieldLabel><Input id="cust-email" type="email" value={form.email} onChange={set("email")} maxLength={190} /></Field>
            <Field><FieldLabel htmlFor="cust-phone">{t("logistics.customers.phone", "Phone")}</FieldLabel><Input id="cust-phone" value={form.phone} onChange={set("phone")} maxLength={60} /></Field>
            <Field><FieldLabel htmlFor="cust-city">{t("logistics.customers.city", "City")}</FieldLabel><Input id="cust-city" value={form.city} onChange={set("city")} maxLength={120} /></Field>
            <Field><FieldLabel htmlFor="cust-tin">{t("logistics.customers.tin", "Tax ID (TIN)")}</FieldLabel><Input id="cust-tin" value={form.tin} onChange={set("tin")} maxLength={60} /></Field>
            <Field><FieldLabel htmlFor="cust-terms">{t("logistics.customers.terms", "Payment terms (days)")}</FieldLabel><Input id="cust-terms" type="number" min={0} max={365} value={form.payment_terms_days} onChange={set("payment_terms_days")} /></Field>
            <Field className="md:col-span-2 xl:col-span-3"><FieldLabel htmlFor="cust-address">{t("logistics.customers.address", "Address")}</FieldLabel><Input id="cust-address" value={form.address} onChange={set("address")} maxLength={2000} /></Field>
            <Field className="md:col-span-2 xl:col-span-3"><FieldLabel htmlFor="cust-notes">{t("logistics.customers.notes", "Notes")}</FieldLabel><Input id="cust-notes" value={form.notes} onChange={set("notes")} maxLength={2000} /></Field>
          </FieldGroup>
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>{save.isPending ? <Spinner /> : null}{t("logistics.customers.save", "Save customer")}</Button>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>{t("logistics.customers.cancel", "Cancel")}</Button>
          </div>
        </form>
      </CardContent>
    </Card> : null}
  </div>;
}
