"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import { LogisticsPagination } from "@/modules/logistics/LogisticsPagination";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import { useTranslation } from "@/store/use-translation";

type PortalAccess = {
  id: number;
  user_name: string | null;
  user_email: string | null;
  sales_customer_id: number | null;
  customer_code: string | null;
  customer_name: string | null;
  capabilities: string[];
  is_active: boolean;
  expires_at: string | null;
  temporary_password?: string | null;
};

const CAPABILITIES = ["view_tracking", "download_documents"] as const;

export function LogisticsCustomerPortalPanel() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [customerId, setCustomerId] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [expiresAt, setExpiresAt] = React.useState("");
  const [capabilities, setCapabilities] = React.useState<string[]>([...CAPABILITIES]);
  const [issued, setIssued] = React.useState<{ email: string; password: string } | null>(null);

  const query = useQuery({
    queryKey: ["logistics", "portal-access", page],
    queryFn: () => logisticsApi.portalAccess({ page }).then((response) => response.data),
  });
  const rows = (query.data?.data ?? []) as PortalAccess[];
  const meta = query.data?.meta as { current_page?: number; last_page?: number; total?: number } | undefined;

  const refresh = () => cache.invalidateQueries({ queryKey: ["logistics", "portal-access"] });
  const invite = useMutation({
    mutationFn: () => logisticsApi.createPortalAccess({
      sales_customer_id: Number(customerId),
      email,
      name: name || undefined,
      expires_at: expiresAt || null,
      capabilities,
    }),
    onSuccess: (response) => {
      const data = response.data.data as PortalAccess;
      setIssued(data.temporary_password ? { email: data.user_email ?? email, password: data.temporary_password } : null);
      setEmail("");
      setName("");
      toast.success(t("logistics.portal.access_saved", "Customer portal access saved."));
      refresh();
    },
    onError: (error) => toast.error(apiError(error, t("logistics.portal.access_failed", "Could not save portal access."))),
  });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) => logisticsApi.updatePortalAccess(id, payload),
    onSuccess: () => { toast.success(t("logistics.portal.access_updated", "Portal access updated.")); refresh(); },
    onError: (error) => toast.error(apiError(error, t("logistics.portal.access_failed", "Could not save portal access."))),
  });

  const toggleCapability = (value: string) => setCapabilities((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("logistics.portal.manage_title", "Customer portal access")}</CardTitle>
        <CardDescription>{t("logistics.portal.manage_description", "Invite or link a login to an existing customer. Portal users only see their own shipments — they cannot open the internal dashboard.")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form
          className="space-y-4 rounded-xl border p-4"
          onSubmit={(event) => {
            event.preventDefault();
            invite.mutate();
          }}
        >
          <p className="font-semibold">{t("logistics.portal.invite", "Invite or link a login")}</p>
          <FieldGroup className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field>
              <FieldLabel htmlFor="portal-customer">{t("logistics.fields.customer")}</FieldLabel>
              <RecordPicker id="portal-customer" name="portal_customer" type="customers" value={customerId} onChange={setCustomerId} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="portal-email">{t("logistics.customers.email", "Email")}</FieldLabel>
              <Input id="portal-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} maxLength={190} />
              <FieldDescription>{t("logistics.portal.email_hint", "Creates a new portal login, or links an existing portal-only account. Internal staff emails are refused.")}</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="portal-name">{t("logistics.customers.name", "Name")}</FieldLabel>
              <Input id="portal-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={255} />
            </Field>
            <Field>
              <FieldLabel htmlFor="portal-expires">{t("logistics.portal.expires", "Access expires")}</FieldLabel>
              <Input id="portal-expires" type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
            </Field>
          </FieldGroup>
          <fieldset className="flex flex-wrap gap-4 text-sm">
            <legend className="mb-1 font-medium">{t("logistics.portal.capabilities", "Permitted capabilities")}</legend>
            {CAPABILITIES.map((capability) => (
              <label key={capability} className="flex items-center gap-2">
                <input type="checkbox" checked={capabilities.includes(capability)} onChange={() => toggleCapability(capability)} />
                {t(`logistics.portal.capability_${capability}`, capability.replaceAll("_", " "))}
              </label>
            ))}
          </fieldset>
          <Button type="submit" disabled={invite.isPending || !customerId}>{invite.isPending ? <Spinner /> : null}{t("logistics.portal.invite_submit", "Save portal access")}</Button>
        </form>
        {issued ? (
          <p role="status" className="rounded-xl border border-teal-700/40 bg-teal-50 p-4 text-sm dark:bg-teal-950/40">
            {t("logistics.portal.temporary_password", "Share this one-time password with the customer. They must change it on first sign-in.")}{" "}
            <span className="font-mono font-bold">{issued.email}</span> · <span className="font-mono font-bold">{issued.password}</span>
          </p>
        ) : null}
        {query.isLoading ? <div className="flex justify-center p-6"><Spinner /></div> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("logistics.portal.none", "No customer portal logins yet.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("logistics.portal.login", "Login")}</TableHead>
                  <TableHead>{t("logistics.fields.customer")}</TableHead>
                  <TableHead>{t("logistics.portal.capabilities", "Permitted capabilities")}</TableHead>
                  <TableHead>{t("logistics.portal.expires", "Access expires")}</TableHead>
                  <TableHead>{t("logistics.fields.status")}</TableHead>
                  <TableHead className="text-right">{t("logistics.customers.actions", "Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <p className="font-medium">{row.user_name ?? "—"}</p>
                      <p className="font-mono text-xs text-muted-foreground">{row.user_email}</p>
                    </TableCell>
                    <TableCell>{row.customer_code ? `${row.customer_code} — ${row.customer_name}` : row.customer_name ?? "—"}</TableCell>
                    <TableCell className="text-sm">{(row.capabilities ?? []).map((capability) => t(`logistics.portal.capability_${capability}`, capability.replaceAll("_", " "))).join(", ") || "—"}</TableCell>
                    <TableCell>{row.expires_at ? new Date(row.expires_at).toLocaleDateString() : t("logistics.portal.no_expiry", "No expiry")}</TableCell>
                    <TableCell><Badge variant={row.is_active ? "default" : "secondary"}>{row.is_active ? t("logistics.customers.status_active", "Active") : t("logistics.customers.status_inactive", "Inactive")}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button type="button" size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: row.id, payload: { is_active: !row.is_active } })}>
                        {row.is_active ? t("logistics.customers.deactivate", "Deactivate") : t("logistics.customers.activate", "Activate")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <LogisticsPagination meta={meta} page={page} onPage={setPage} busy={query.isFetching} label={t("logistics.portal.pagination", "Portal access pagination")} />
      </CardContent>
    </Card>
  );
}
