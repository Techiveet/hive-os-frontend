"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { payrollFetch } from "@/modules/payroll/api";
import type { PayrollProfile, PayrollSettingsResponse } from "@/modules/payroll/types";

export const today = () => new Date().toLocaleDateString("en-CA");

export function money(value: number | string | null | undefined) {
  return Number(value ?? 0).toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const textOf = (values: FormData, name: string) => ((values.get(name) as string | null) ?? "").trim() || null;
export const numberOf = (values: FormData, name: string) => {
  const value = textOf(values, name);
  return value === null ? null : Number(value);
};

/** Every payroll list starts with this key, so one change refreshes all of them. */
export const payrollKey = (...rest: unknown[]) => ["payroll", getWorkspaceScopeKey(), ...rest];

export function usePayrollSettings() {
  return useQuery({ queryKey: payrollKey("settings"), queryFn: () => payrollFetch<PayrollSettingsResponse>("/settings") });
}

export function usePayrollPeople() {
  return useQuery({ queryKey: payrollKey("profiles"), queryFn: () => payrollFetch<{ data: PayrollProfile[] }>("/profiles") });
}

type Change = { path: string; method?: string; body?: unknown };

export function usePayrollChange<T = unknown>(done: string | ((result: T) => string), after?: (result: T) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method = "POST", body }: Change) => payrollFetch<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) }),
    onSuccess: (result) => {
      toast.success(typeof done === "string" ? done : done(result));
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      after?.(result);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function Busy({ busy, children }: { busy: boolean; children: ReactNode }) {
  return <>{busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}{children}</>;
}

export function SectionHead({ title, description, children }: { title: string; description: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl"><h2 className="text-lg font-semibold">{title}</h2><p className="text-sm text-muted-foreground">{description}</p></div>
      {children ? <div className="flex flex-wrap gap-2 md:shrink-0">{children}</div> : null}
    </div>
  );
}

export function FormDialog({ title, description, submit, busy, onClose, onSubmit, children }: { title: string; description?: ReactNode; submit: string; busy: boolean; onClose: () => void; onSubmit: (values: FormData) => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form className="flex min-w-0 flex-col gap-5" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onSubmit(new FormData(event.currentTarget)); }}>
          <DialogHeader><DialogTitle>{title}</DialogTitle>{description ? <DialogDescription>{description}</DialogDescription> : null}</DialogHeader>
          <FieldGroup>{children}</FieldGroup>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}><Busy busy={busy}>{submit}</Busy></Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Tick one person or everyone, with a search box for long lists. */
export function PeoplePicker({ people, value, onChange }: { people: PayrollProfile[]; value: number[]; onChange: (ids: number[]) => void }) {
  const [search, setSearch] = useState("");
  const found = people.filter((person) => `${person.name} ${person.number}`.toLowerCase().includes(search.toLowerCase()));
  const allTicked = found.length > 0 && found.every((person) => value.includes(person.employee_id));
  return (
    <div className="rounded-lg border">
      <div className="flex items-center gap-3 border-b p-2">
        <Input aria-label="Search employees" placeholder="Search employees" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Button type="button" size="sm" variant="outline" onClick={() => onChange(allTicked ? [] : [...new Set([...value, ...found.map((person) => person.employee_id)])])}>{allTicked ? "Clear" : "Select all"}</Button>
      </div>
      <div className="max-h-48 overflow-y-auto p-1">
        {found.map((person) => (
          <label key={person.employee_id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted">
            <Checkbox checked={value.includes(person.employee_id)} onCheckedChange={(ticked) => onChange(ticked ? [...value, person.employee_id] : value.filter((id) => id !== person.employee_id))} />
            <span className="min-w-0 flex-1 truncate">{person.name}</span><span className="text-xs text-muted-foreground">{person.number}</span>
          </label>
        ))}
        {found.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No employee matches.</p> : null}
      </div>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">{value.length} selected</p>
    </div>
  );
}

export type Column<T> = { label: string; end?: boolean; render: (row: T) => ReactNode };

/** A table from tablet size up, and a list of labelled cards on a phone. */
export function PayTable<T>({ columns, rows, getKey, empty, actions, loading }: { columns: Column<T>[]; rows: T[]; getKey: (row: T) => string | number; empty: string; actions?: (row: T) => ReactNode; loading?: boolean }) {
  if (loading) return <div role="status" aria-label="Loading" className="space-y-2">{[0, 1, 2, 3].map((row) => <div key={row} className="h-12 animate-pulse rounded-lg bg-muted" />)}</div>;
  if (rows.length === 0) return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader><TableRow>{columns.map((column) => <TableHead key={column.label} scope="col" className={column.end ? "text-right" : undefined}>{column.label}</TableHead>)}{actions ? <TableHead><span className="sr-only">Actions</span></TableHead> : null}</TableRow></TableHeader>
          <TableBody>{rows.map((row) => <TableRow key={getKey(row)}>{columns.map((column) => <TableCell key={column.label} className={column.end ? "text-right tabular-nums" : undefined}>{column.render(row)}</TableCell>)}{actions ? <TableCell><div className="flex justify-end gap-1">{actions(row)}</div></TableCell> : null}</TableRow>)}</TableBody>
        </Table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li key={getKey(row)} className="rounded-lg border p-4">
            <dl className="space-y-1.5 text-sm">{columns.map((column, index) => index === 0
              ? <div key={column.label}><dt className="sr-only">{column.label}</dt><dd className="pb-1 font-medium">{column.render(row)}</dd></div>
              : <div key={column.label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{column.label}</dt><dd className="min-w-0 text-right tabular-nums">{column.render(row)}</dd></div>)}</dl>
            {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions(row)}</div> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
