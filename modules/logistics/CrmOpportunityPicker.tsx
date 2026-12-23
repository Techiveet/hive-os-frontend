"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { crmApi } from "@/modules/crm/api";
import { useTranslation } from "@/store/use-translation";

export interface CrmLink { id: number; contactId: number | null; label: string }
type Row = { id: number; name?: string; title?: string; opportunity_number?: string; account?: { name?: string } | null; account_name?: string; contact?: { id?: number } | null; contact_id?: number | null };

/**
 * Optional link from a quotation to the CRM opportunity it answers, so sales can quote straight from the pipeline.
 * The customer stays a Sales Customer: only open opportunities on the CRM account linked to that customer are offered,
 * and nothing is offered until a customer is chosen. It needs CRM access; without it the quotation is unaffected.
 */
export default function CrmOpportunityPicker({ value, onChange, customerId }: { value: CrmLink | null; onChange: (value: CrmLink | null) => void; customerId: string }) {
  const { t } = useTranslation();
  const [term, setTerm] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => { const handle = setTimeout(() => setDebounced(term.trim()), 300); return () => clearTimeout(handle); }, [term]);
  const search = debounced.length >= 2 ? debounced : "";
  const query = useQuery({ queryKey: ["logistics", "crm-opportunities", customerId, search], enabled: Boolean(customerId) && !value, retry: false, queryFn: () => crmApi.listOpportunities({ sales_customer_id: Number(customerId), open_only: 1, limit: 8, ...(search ? { search } : {}) }).then((response) => (response.data.data ?? []) as Row[]) });
  const label = (row: Row) => [row.opportunity_number, row.name ?? row.title, row.account?.name ?? row.account_name].filter(Boolean).join(" · ") || `#${row.id}`;

  return <Field className="md:col-span-2 xl:col-span-3"><FieldLabel htmlFor="quote-crm">{t("logistics.quotations.crm_link", "CRM opportunity (optional)")}</FieldLabel>
    {value ? <div className="flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 text-sm"><span className="font-medium">{value.label}</span><Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} aria-label={t("logistics.quotations.crm_unlink", "Remove CRM link")}><X aria-hidden="true" /></Button></div>
      : <><Input id="quote-crm" value={term} onChange={(event) => setTerm(event.target.value)} disabled={!customerId} placeholder={t("logistics.quotations.crm_search", "Search open opportunities by name or number")} autoComplete="off" />
        {!customerId ? <FieldDescription>{t("logistics.quotations.crm_select_customer", "Choose the customer first to see its open CRM opportunities.")}</FieldDescription>
          : query.isError ? <FieldDescription>{t("logistics.quotations.crm_unavailable", "CRM opportunities are not available to you. You can still create the quotation.")}</FieldDescription>
          : query.data?.length ? <><FieldDescription>{t("logistics.quotations.crm_account_hint", "Only open opportunities on this customer's linked CRM account are listed.")}</FieldDescription><ul className="mt-1 divide-y rounded-lg border text-sm">{query.data.map((row) => <li key={row.id}><button type="button" className="min-h-11 w-full px-3 text-left hover:bg-muted" onClick={() => { onChange({ id: row.id, contactId: row.contact?.id ?? row.contact_id ?? null, label: label(row) }); setTerm(""); }}>{label(row)}</button></li>)}</ul></>
          : query.isSuccess ? <FieldDescription>{search ? t("logistics.quotations.crm_none", "No open opportunities match.") : t("logistics.quotations.crm_no_account", "No open opportunities for this customer's CRM account.")}</FieldDescription> : null}</>}
  </Field>;
}
