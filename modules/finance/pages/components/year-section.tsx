"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import { financeApi } from "@/modules/finance/api";
import type { FinanceYear } from "@/modules/finance/types";
import { BusyLabel, FinanceError, FinanceTableSkeleton, Money } from "@/modules/finance/pages/components/finance-shell";
import { OrganizationSectorSetting } from "@/modules/organization/sector-setting";

/** The first things a new business settles, and the last things it does with a year. */
export function YearSection({ canManage, canPeriods, canReopen }: { canManage: boolean; canPeriods: boolean; canReopen: boolean }) {
  const client = useQueryClient();
  const [dialog, setDialog] = useState<"opening" | "close" | null>(null);
  const query = useQuery({ queryKey: ["finance", "year"], queryFn: financeApi.year });
  const run = useMutation({
    mutationFn: ({ task }: { task: () => Promise<unknown>; done: string | ((data: unknown) => string) }) => task(),
    onSuccess: async (data, { done }) => { await client.invalidateQueries({ queryKey: ["finance"] }); setDialog(null); toast.success(typeof done === "string" ? done : done(data)); },
    onError: (error) => toast.error(getErrorMessage(error, "This could not be saved.")),
  });
  if (query.isPending) return <FinanceTableSkeleton rows={4} cols={3} />;
  if (query.isError) return <FinanceError error={query.error} />;
  const year = query.data;
  const range = `${year.fiscal_year.from} to ${year.fiscal_year.to}`;

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-2 *:min-w-0">
      <Card>
        <CardHeader><CardTitle><h2 className="text-base font-semibold">Organization and taxes</h2></CardTitle><CardDescription>These answers decide the chart of accounts, the tax calendar and how profit tax is worked out.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-6">
          <OrganizationSectorSetting canChange={canManage} />
          <TaxSettingsForm key={JSON.stringify(year.tax_settings)} year={year} disabled={!canManage || run.isPending} busy={run.isPending} onSave={(payload) => run.mutate({ task: () => financeApi.saveTaxSettings(payload), done: "Tax settings saved." })} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle><h2 className="text-base font-semibold">Starting and closing the year</h2></CardTitle><CardDescription>This fiscal year runs from {range}.</CardDescription></CardHeader>
        <CardContent className="flex flex-col divide-y">
          <Step title="Accounts for your kind of business" text="Adds the usual income and cost accounts. Accounts you already have stay as they are.">
            {year.sector === "private" ? <Button variant="outline" disabled={!canManage || run.isPending} onClick={() => run.mutate({ task: financeApi.addBusinessAccounts, done: (data) => { const added = (data as { added: number }).added; return added ? `${added} accounts added.` : "You already have all of them."; } })}>Add accounts</Button> : null}
          </Step>
          <Step title="Opening balances" text="What every account held on the day you start using Hive.">
            <Button variant="outline" disabled={!canPeriods} onClick={() => setDialog("opening")}>Enter balances</Button>
          </Step>
          <Step title="Months of the year" text={year.tax_settings.fiscal_calendar === "ethiopian" ? "Creates the twelve periods from Hamle to Sene. Pagume goes with Nehase." : "Creates the twelve periods from January to December."}>
            <Button variant="outline" disabled={!canPeriods || run.isPending} onClick={() => run.mutate({ task: () => financeApi.createYearPeriods(year.fiscal_year.from), done: (data) => { const { created } = data as { created: number }; return created ? `${created} periods created.` : "This year already has its periods."; } })}>Create periods</Button>
          </Step>
          <Step title="Close the year" text={year.sector === "government" ? "Moves the surplus or deficit into net assets and closes the periods." : "Moves the profit or loss into retained earnings and closes the periods."}>
            <Button variant="outline" disabled={!canPeriods} onClick={() => setDialog("close")}>Close year</Button>
          </Step>
          {year.closed_years.map((closing, index) => (
            <Step key={closing.id} title={`Closed on ${closing.entry_date.slice(0, 10)}`} text={closing.number}>
              {index === 0 && canReopen ? <Button variant="ghost" disabled={run.isPending} onClick={() => run.mutate({ task: () => financeApi.reopenYear(closing.id), done: "The year is open again." })}>Open again</Button> : null}
            </Step>
          ))}
        </CardContent>
      </Card>

      {dialog === "opening" ? <OpeningBalancesDialog year={year} busy={run.isPending} onClose={() => setDialog(null)} onSave={(lines) => run.mutate({ task: () => financeApi.saveOpeningBalances(lines), done: "Opening balances saved." })} /> : null}
      <Dialog open={dialog === "close"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); const endsOn = String(new FormData(event.currentTarget).get("ends_on")); run.mutate({ task: () => financeApi.closeYear(endsOn), done: "The year is closed." }); }}>
            <DialogHeader><DialogTitle>Close the year</DialogTitle><DialogDescription>Income and expenses up to this day go back to zero for the new year. No more entries can be posted before it. The last closed year can be opened again.</DialogDescription></DialogHeader>
            <Field><FieldLabel htmlFor="close-date">Last day of the year (required)</FieldLabel><Input id="close-date" name="ends_on" type="date" required max={new Date().toLocaleDateString("en-CA")} defaultValue={dayBefore(year.fiscal_year.from)} /></Field>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button type="submit" disabled={run.isPending}><BusyLabel busy={run.isPending}>Close year</BusyLabel></Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function dayBefore(date: string) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

function Step({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"><div className="min-w-0 flex-1 basis-56"><div className="text-sm font-medium">{title}</div><p className="text-sm text-muted-foreground">{text}</p></div>{children}</div>;
}

function TaxSettingsForm({ year, disabled, busy, onSave }: { year: FinanceYear; disabled: boolean; busy: boolean; onSave: (payload: Record<string, unknown>) => void }) {
  const settings = year.tax_settings;
  const isPrivate = year.sector === "private";
  const [person, setPerson] = useState(settings.taxpayer_type);
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const number = (name: string) => Number(values.get(name) || 0);
      onSave({
        fiscal_calendar: values.get("fiscal_calendar"), is_vat_withholding_agent: values.get("agent") === "yes",
        ...(isPrivate ? { taxpayer_type: values.get("taxpayer_type"), activity: values.get("activity") ?? "general", is_vat_registered: values.get("vat") === "yes", prior_year_tax: number("prior_year_tax"), loss_carried_forward: number("loss_carried_forward"), minimum_tax_credit: number("minimum_tax_credit") } : {}),
      });
    }}>
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field><FieldLabel htmlFor="year-calendar">Fiscal year</FieldLabel><NativeSelect id="year-calendar" name="fiscal_calendar" disabled={disabled} defaultValue={settings.fiscal_calendar}><NativeSelectOption value="ethiopian">Hamle to Sene</NativeSelectOption><NativeSelectOption value="gregorian">January to December</NativeSelectOption></NativeSelect></Field>
          {isPrivate ? <>
            <Field><FieldLabel htmlFor="year-person">Taxpayer</FieldLabel><NativeSelect id="year-person" name="taxpayer_type" disabled={disabled} value={person} onChange={(event) => setPerson(event.target.value as "body" | "individual")}><NativeSelectOption value="body">Company (PLC, share company, NGO)</NativeSelectOption><NativeSelectOption value="individual">Sole trader</NativeSelectOption></NativeSelect></Field>
            {person === "individual" ? <Field><FieldLabel htmlFor="year-activity">Kind of work</FieldLabel><NativeSelect id="year-activity" name="activity" disabled={disabled} defaultValue={settings.activity}><NativeSelectOption value="general">Trade or service</NativeSelectOption><NativeSelectOption value="professional">Profession, such as law or accounting</NativeSelectOption></NativeSelect></Field> : null}
            <Field><FieldLabel htmlFor="year-vat">Registered for VAT</FieldLabel><NativeSelect id="year-vat" name="vat" disabled={disabled} defaultValue={settings.is_vat_registered ? "yes" : "no"}><NativeSelectOption value="yes">Yes</NativeSelectOption><NativeSelectOption value="no">No</NativeSelectOption></NativeSelect></Field>
          </> : null}
          <Field><FieldLabel htmlFor="year-agent">Withholds half of the VAT when paying</FieldLabel><NativeSelect id="year-agent" name="agent" disabled={disabled} defaultValue={year.withholds_vat ? "yes" : "no"}><NativeSelectOption value="yes">Yes</NativeSelectOption><NativeSelectOption value="no">No</NativeSelectOption></NativeSelect><FieldDescription>Government bodies do. Others only when the Ministry of Revenues appoints them.</FieldDescription></Field>
        </div>
        {isPrivate ? <div className="grid gap-4 sm:grid-cols-3">
          <Field><FieldLabel htmlFor="year-prior">Profit tax of last year</FieldLabel><Input id="year-prior" name="prior_year_tax" type="number" min="0" step="0.01" disabled={disabled} defaultValue={Number(settings.prior_year_tax)} /></Field>
          <Field><FieldLabel htmlFor="year-loss">Loss from earlier years</FieldLabel><Input id="year-loss" name="loss_carried_forward" type="number" min="0" step="0.01" disabled={disabled} defaultValue={Number(settings.loss_carried_forward)} /></Field>
          <Field><FieldLabel htmlFor="year-credit">Minimum tax credit</FieldLabel><Input id="year-credit" name="minimum_tax_credit" type="number" min="0" step="0.01" disabled={disabled} defaultValue={Number(settings.minimum_tax_credit)} /></Field>
        </div> : null}
        <Button type="submit" className="self-start" disabled={disabled}><BusyLabel busy={busy}>Save tax settings</BusyLabel></Button>
      </FieldGroup>
    </form>
  );
}

function OpeningBalancesDialog({ year, busy, onClose, onSave }: { year: FinanceYear; busy: boolean; onClose: () => void; onSave: (lines: Array<{ account_id: number; debit: number; credit: number }>) => void }) {
  const [values, setValues] = useState(() => Object.fromEntries(year.opening_balances.map((account) => [account.id, { debit: Number(account.opening_debit) ? String(Number(account.opening_debit)) : "", credit: Number(account.opening_credit) ? String(Number(account.opening_credit)) : "" }])));
  const [search, setSearch] = useState("");
  const sum = (side: "debit" | "credit") => Math.round(Object.values(values).reduce((total, row) => total + Number(row[side] || 0), 0) * 100) / 100;
  const difference = Math.round((sum("debit") - sum("credit")) * 100) / 100;
  const shown = year.opening_balances.filter((account) => !["revenue", "expense"].includes(account.type) || values[account.id].debit || values[account.id].credit).filter((account) => `${account.code} ${account.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
        <DialogHeader><DialogTitle>Opening balances</DialogTitle><DialogDescription>Enter what each account held. Both sides have to be equal.</DialogDescription></DialogHeader>
        <Input type="search" aria-label="Find an account" placeholder="Find an account" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="min-h-0 flex-1 divide-y overflow-y-auto rounded-md border">
          {shown.map((account) => (
            <div key={account.id} className="grid grid-cols-2 items-center gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem]">
              <div className="col-span-2 text-sm sm:col-span-1"><span className="font-mono">{account.code}</span> {account.name}</div>
              {(["debit", "credit"] as const).map((side) => <Input key={side} type="number" min="0" step="0.01" aria-label={`${account.name} ${side}`} placeholder={side === "debit" ? "Debit" : "Credit"} value={values[account.id][side]} onChange={(event) => setValues((current) => ({ ...current, [account.id]: { debit: "", credit: "", [side]: event.target.value } }))} />)}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span>Debit <Money value={sum("debit")} /></span><span>Credit <Money value={sum("credit")} /></span><span className={difference === 0 ? "text-muted-foreground" : "font-medium text-destructive"}>Difference <Money value={difference} /></span></div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={busy || difference !== 0} onClick={() => onSave(Object.entries(values).filter(([, row]) => Number(row.debit) || Number(row.credit)).map(([id, row]) => ({ account_id: Number(id), debit: Number(row.debit || 0), credit: Number(row.credit || 0) })))}><BusyLabel busy={busy}>Save balances</BusyLabel></Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
