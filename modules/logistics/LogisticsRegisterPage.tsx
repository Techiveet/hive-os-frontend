"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { ContainerField, JobField } from "@/modules/logistics/DryPortPickers";
import { apiError, toUtcTimestamp } from "@/modules/logistics/constants";
import type { LogisticsOption, LogisticsReferences } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

export type Row = Record<string, unknown>;
export type RegisterField = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "date" | "datetime" | "number" | "select" | "tristate" | "node" | "supplier" | "employee" | "job" | "container";
  options?: readonly string[];
  required?: boolean;
  maxLength?: number;
  wide?: boolean;
  step?: string;
  /** Value shown when adding a row, before the user types anything. */
  defaultValue?: string;
  /** Shown only when adding (createOnly) or only when editing (editOnly). */
  createOnly?: boolean;
  editOnly?: boolean;
  /** Reads the form value from a row when it is not simply row[name] (for example a job number inside a related record). */
  valueFrom?: (row: Row) => unknown;
};
export type RegisterColumn = { key: string; label: string; render?: (row: Row) => React.ReactNode };
export type RegisterConfig = {
  queryKey: string;
  title: string;
  description: string;
  list: () => Promise<{ data: unknown }>;
  create: (payload: Record<string, unknown>) => Promise<unknown>;
  update: (id: number, payload: Record<string, unknown>) => Promise<unknown>;
  fields: RegisterField[];
  columns: RegisterColumn[];
  writePermissions: string[];
  newLabel?: string;
  renderSummary?: (summary: Record<string, number>) => React.ReactNode;
  rowActions?: (row: Row, refresh: () => Promise<void>) => React.ReactNode;
};

export const text = (value: unknown): string => (value === null || value === undefined ? "" : String(value));
export const nested = (row: Row, key: string, prop: string): string => text((row[key] as Row | null | undefined)?.[prop]);
export const humanize = (value: string): string => value.replaceAll("_", " ");

const toLocalInput = (value: unknown): string => {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A reusable list + add/edit form for the simple registers (agreements, licences, gate records, abandoned cargo). */
export default function LogisticsRegisterPage({ config }: { config: RegisterConfig }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canEdit = hasAnyPermission(config.writePermissions);
  const [editing, setEditing] = React.useState<Row | "new" | null>(null);
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const key = ["logistics", "mto", config.queryKey];

  const list = useQuery({ queryKey: key, queryFn: () => config.list().then((response) => response.data as { data?: Row[]; summary?: Record<string, number> }) });
  const refs = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences) });
  const rows = list.data?.data ?? [];
  const refresh = async () => { await cache.invalidateQueries({ queryKey: key }); };

  const save = useMutation({
    mutationFn: ({ id, payload }: { id: number | null; payload: Record<string, unknown> }) => (id ? config.update(id, payload) : config.create(payload)),
    onSuccess: async () => { setError(""); setMessage(t("logistics.mto.saved", "Saved.")); setEditing(null); await refresh(); },
    onError: (failure) => { setMessage(""); setError(apiError(failure, t("logistics.mto.save_failed", "Could not save. Check the fields and try again."))); },
  });

  const fields = config.fields.filter((field) => (editing === "new" ? !field.editOnly : !field.createOnly));
  const optionsFor = (type: RegisterField["type"]): LogisticsOption[] => (type === "node" ? refs.data?.nodes : type === "supplier" ? refs.data?.suppliers : refs.data?.employees) ?? [];
  const initial = (field: RegisterField): string => {
    if (editing === null || editing === "new") return field.defaultValue ?? "";
    const value = field.valueFrom ? field.valueFrom(editing) : editing[field.name];
    if (field.type === "tristate") return value === true ? "yes" : value === false ? "no" : "";
    if (field.type === "datetime") return toLocalInput(value);
    if (field.type === "date") return text(value).slice(0, 10);
    return text(value);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = String(data.get(field.name) ?? "").trim();
      if (["number", "node", "supplier", "employee", "job"].includes(field.type ?? "")) payload[field.name] = raw === "" ? null : Number(raw);
      else if (field.type === "tristate") payload[field.name] = raw === "" ? null : raw === "yes";
      else if (field.type === "datetime") payload[field.name] = raw === "" ? null : toUtcTimestamp(raw);
      else payload[field.name] = raw === "" ? null : raw;
    }
    setError(""); setMessage("");
    save.mutate({ id: editing !== "new" && editing ? Number(editing.id) : null, payload });
  };

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{config.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{config.description}</p>
        </div>
        {canEdit && editing === null ? <Button className="min-h-11" onClick={() => { setMessage(""); setError(""); setEditing("new"); }}><Plus aria-hidden="true" />{config.newLabel ?? t("logistics.mto.new", "New")}</Button> : null}
      </header>

      <div aria-live="polite">
        {message ? <Alert><AlertTitle>{message}</AlertTitle></Alert> : null}
        {error ? <Alert variant="destructive"><AlertTitle>{error}</AlertTitle></Alert> : null}
      </div>

      {config.renderSummary && list.data?.summary ? config.renderSummary(list.data.summary) : null}

      {editing !== null ? (
        <Card>
          <CardHeader><CardTitle>{editing === "new" ? (config.newLabel ?? t("logistics.mto.new", "New")) : t("logistics.mto.edit", "Edit")}</CardTitle></CardHeader>
          <CardContent>
            <form key={editing === "new" ? "new" : text(editing.id)} className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
              {fields.map((field) => {
                const id = `mto-${config.queryKey}-${field.name}`;
                const type = field.type ?? "text";
                return (
                  <Field key={field.name} className={field.wide || type === "textarea" ? "md:col-span-2" : undefined}>
                    <FieldLabel htmlFor={id}>{field.label}{field.required ? " *" : ""}</FieldLabel>
                    {type === "job" ? <JobField id={id} name={field.name} initial={initial(field)} required={field.required} />
                      : type === "container" ? <ContainerField id={id} name={field.name} initial={initial(field)} required={field.required} />
                      : type === "textarea" ? <Textarea id={id} name={field.name} rows={3} maxLength={field.maxLength ?? 8000} defaultValue={initial(field)} />
                      : type === "select" || type === "tristate" || type === "node" || type === "supplier" || type === "employee" ? (
                        <NativeSelect id={id} name={field.name} defaultValue={initial(field)} required={field.required} className="min-h-11 w-full">
                          <option value="">{t("logistics.mto.none", "None")}</option>
                          {type === "select" ? field.options?.map((value) => <option key={value} value={value}>{t(`logistics.mto.option.${value}`, humanize(value))}</option>) : null}
                          {type === "tristate" ? <><option value="yes">{t("logistics.mto.intact", "Intact")}</option><option value="no">{t("logistics.mto.broken", "Broken or tampered")}</option></> : null}
                          {["node", "supplier", "employee"].includes(type) ? optionsFor(type).map((option) => <option key={option.id} value={option.id}>{option.code ? `${option.code} · ${option.name}` : option.name}</option>) : null}
                        </NativeSelect>
                      ) : <Input id={id} name={field.name} type={type === "datetime" ? "datetime-local" : type === "date" ? "date" : type === "number" ? "number" : "text"} step={field.step} min={type === "number" ? 0 : undefined} maxLength={field.maxLength} required={field.required} defaultValue={initial(field)} className="min-h-11" />}
                  </Field>
                );
              })}
              <div className="flex flex-wrap gap-2 md:col-span-2">
                <Button className="min-h-11" disabled={save.isPending}>{save.isPending ? <Spinner /> : null}{t("common.save", "Save")}</Button>
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setEditing(null)}>{t("common.cancel", "Cancel")}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardDescription>{list.isLoading ? t("logistics.mto.loading", "Loading…") : list.isError ? null : t("logistics.mto.count", "{count} records").replace("{count}", String(rows.length))}</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          {list.isLoading ? <Spinner /> : list.isError ? <p role="alert" className="text-sm text-destructive">{apiError(list.error, t("logistics.mto.load_failed", "Could not load the records. Refresh to try again."))}</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("logistics.mto.empty", "Nothing here yet.")}</p> : (
            <Table>
              <TableHeader><TableRow>{config.columns.map((column) => <TableHead key={column.key}>{column.label}</TableHead>)}{canEdit ? <TableHead /> : null}</TableRow></TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={text(row.id)}>
                    {config.columns.map((column) => <TableCell key={column.key}>{column.render ? column.render(row) : text(row[column.key])}</TableCell>)}
                    {canEdit ? (
                      <TableCell className="whitespace-nowrap">
                        <Button variant="ghost" size="sm" className="min-h-11" onClick={() => { setMessage(""); setError(""); setEditing(row); }}><Pencil aria-hidden="true" />{t("logistics.mto.edit", "Edit")}</Button>
                        {config.rowActions ? config.rowActions(row, refresh) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
