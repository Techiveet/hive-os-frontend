"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { crmApi } from "@/modules/crm/api";
import { useTranslation } from "@/store/use-translation";

type Candidate = { id: number; code: string | null; name: string; is_active: boolean; linked_account_id: number | null; linked_account_name: string | null };

/**
 * Links a CRM account to a Sales customer that already exists, so the same company is never created twice.
 * Customers already held by another account are shown but cannot be picked.
 */
export default function LinkExistingCustomerDialog({ open, onOpenChange, account, onLinked }: { open: boolean; onOpenChange: (open: boolean) => void; account: { id: number; name: string }; onLinked: () => void }) {
  const { t } = useTranslation();
  const [term, setTerm] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => { const handle = setTimeout(() => setDebounced(term.trim()), 300); return () => clearTimeout(handle); }, [term]);
  React.useEffect(() => { if (open) { setTerm(""); setDebounced(""); } }, [open]);

  const candidates = useQuery({
    queryKey: ["crm", "sales-customer-candidates", debounced],
    enabled: open,
    queryFn: () => crmApi.salesCustomerCandidates({ search: debounced || undefined, limit: 15 }).then((response) => (response.data.data ?? []) as Candidate[]),
  });

  const link = useMutation({
    mutationFn: (customerId: number) => crmApi.linkCustomer(account.id, customerId),
    onSuccess: (response: any) => {
      const data = response?.data?.data;
      if (data?.linked) {
        toast.success(t("crm.accounts.linked_existing", "Account linked to the existing customer."));
        onOpenChange(false);
        onLinked();
      } else {
        toast.info(data?.reason ?? t("crm.accounts.not_linked", "No customer was created."));
        candidates.refetch();
      }
    },
    onError: (error: any) => toast.error(error?.response?.status === 403
      ? t("crm.accounts.link_forbidden", "You need Sales conversion permission to create a customer from an account.")
      : (error?.response?.data?.message ?? t("crm.accounts.link_failed", "Could not link the account."))),
  });

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{t("crm.accounts.link_existing_title", "Link existing customer")}</DialogTitle>
        <DialogDescription>{t("crm.accounts.link_existing_description", "Choose the Sales customer that {name} already is. No new customer is created.").replace("{name}", account.name)}</DialogDescription>
      </DialogHeader>
      <Input value={term} onChange={(event) => setTerm(event.target.value)} placeholder={t("crm.accounts.link_existing_search", "Search customers by name or code")} autoComplete="off" aria-label={t("crm.accounts.link_existing_search", "Search customers by name or code")} />
      <div className="max-h-72 overflow-y-auto rounded-lg border">
        {candidates.isLoading ? <div className="flex items-center justify-center p-6"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /></div>
          : candidates.isError ? <p className="p-4 text-sm text-muted-foreground">{t("crm.accounts.link_existing_unavailable", "Sales customers are not available.")}</p>
          : candidates.data?.length ? <ul className="divide-y text-sm">{candidates.data.map((customer) => {
            const taken = customer.linked_account_id !== null;
            return <li key={customer.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0"><div className="truncate font-medium">{customer.name}</div><div className="truncate text-xs text-muted-foreground">{taken ? t("crm.accounts.link_existing_taken", "Already linked to {account}").replace("{account}", customer.linked_account_name ?? "") : (customer.code ?? "")}</div></div>
              <Button type="button" size="sm" variant="outline" disabled={taken || link.isPending} onClick={() => link.mutate(customer.id)}>{t("crm.accounts.link_existing_action", "Link")}</Button>
            </li>;
          })}</ul>
          : <p className="p-4 text-sm text-muted-foreground">{t("crm.accounts.link_existing_none", "No matching customers.")}</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
