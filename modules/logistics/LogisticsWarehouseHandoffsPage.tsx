"use client";

import Link from "next/link";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Warehouse } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import { withLocalOffset } from "@/modules/logistics/local-datetime";
import { LogisticsFinalMileHandoff } from "@/modules/logistics/LogisticsFinalMileHandoff";
import { LogisticsPagination } from "@/modules/logistics/LogisticsPagination";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import type { ForwardingJob, WarehouseHandoff } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

interface DraftLine {
  cargo_id: string;
  good_id: string;
  good_name: string;
  good_uom: string;
  good_purchase_uom: string;
  from_location_id: string;
  to_location_id: string;
  expected_quantity: string;
  uom: string;
  batch_number: string;
}

const emptyLine = (): DraftLine => ({ cargo_id: "", good_id: "", good_name: "", good_uom: "", good_purchase_uom: "", from_location_id: "", to_location_id: "", expected_quantity: "", uom: "packages", batch_number: "" });
const STATUSES = ["draft", "requested", "in_progress", "blocked", "completed", "reversed", "cancelled"];
const PURPOSES = ["receive", "strip", "stuff", "cross_dock", "temporary_storage", "release", "move"];
const failure = (value: unknown, fallback: string) =>
  (value as { response?: { data?: { message?: string } } }).response?.data?.message ?? fallback;

export default function LogisticsWarehouseHandoffsPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canCreate = hasAnyPermission(["create_logistics_warehouse_handoffs", "manage_logistics"]);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [direction, setDirection] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [openOnly, setOpenOnly] = React.useState(false);
  const [appointmentDate, setAppointmentDate] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [message, setMessage] = React.useState("");
  const [jobId, setJobId] = React.useState("");
  const [warehouseId, setWarehouseId] = React.useState("");
  const [treatment, setTreatment] = React.useState("transit_only");
  const [lines, setLines] = React.useState<DraftLine[]>([emptyLine()]);

  const query = useQuery({
    queryKey: ["logistics", "warehouse-handoffs", search, status, direction, purpose, openOnly, appointmentDate, page],
    queryFn: () =>
      logisticsApi
        .warehouseHandoffs({ search: search || undefined, status: status || undefined, direction: direction || undefined, purpose: purpose || undefined, open_discrepancies: openOnly || undefined, appointment_date: appointmentDate || undefined, page })
        .then((r) => r.data),
  });
  const job = useQuery({
    queryKey: ["logistics", "jobs", jobId, "handoff-lines"],
    queryFn: () => logisticsApi.job(jobId).then((r) => r.data.data as ForwardingJob),
    enabled: Boolean(jobId),
  });
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createWarehouseHandoff(payload),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["logistics", "warehouse-handoffs"] });
      setLines([emptyLine()]);
      setMessage(t("logistics.messages.handoff_created"));
    },
    onError: (value) => setMessage(failure(value, t("logistics.errors.handoff_save"))),
  });

  const stockTreatment = ["receive_into_inventory", "outbound_inventory"].includes(treatment);
  const cargo = (job.data?.cargo ?? []) as Array<Record<string, unknown>>;
  const setLine = (index: number, key: keyof DraftLine, value: string) =>
    setLines(lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  const fillFromCargo = () =>
    setLines(
      cargo.map((row) => ({
        ...emptyLine(),
        cargo_id: String(row.id),
        expected_quantity: String(row.pieces ?? ""),
        uom: String(row.package_type ?? "packages"),
      })),
    );

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const d = new FormData(event.currentTarget);
    const optional = (key: string) => (String(d.get(key) ?? "").trim() === "" ? null : String(d.get(key)).trim());
    create.mutate({
      forwarding_job_id: Number(jobId),
      warehouse_id: Number(warehouseId),
      transport_leg_id: optional("transport_leg_id") ? Number(optional("transport_leg_id")) : null,
      direction: d.get("direction"),
      purpose: d.get("purpose"),
      inventory_treatment: treatment,
      source_key: `ui:${crypto.randomUUID()}`,
      scheduled_at: withLocalOffset(optional("scheduled_at")),
      warehouse_reference: optional("warehouse_reference"),
      free_storage_days: optional("free_storage_days") ? Number(optional("free_storage_days")) : null,
      storage_daily_rate: optional("storage_daily_rate"),
      storage_rate_currency: optional("storage_rate_currency")?.toUpperCase() ?? null,
      lines: lines.map((line) => ({
        cargo_id: line.cargo_id ? Number(line.cargo_id) : null,
        good_id: line.good_id ? Number(line.good_id) : null,
        from_location_id: line.from_location_id ? Number(line.from_location_id) : null,
        to_location_id: line.to_location_id ? Number(line.to_location_id) : null,
        expected_quantity: line.expected_quantity,
        uom: line.uom,
        batch_number: line.batch_number || null,
      })),
    });
  };

  const items = (query.data?.data ?? []) as WarehouseHandoff[];
  const meta = query.data?.meta as { current_page?: number; last_page?: number; total?: number } | undefined;

  return (
    <main className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">{t("logistics.eyebrow")}</p>
        <h1 className="text-3xl font-black tracking-tight">{t("logistics.warehouse_handoffs.title")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("logistics.warehouse_handoffs.subtitle")}</p>
      </header>
      <div aria-live="polite">{message ? <Alert><AlertTitle>{message}</AlertTitle></Alert> : null}</div>
      {canCreate ? (
        <details className="rounded-2xl border bg-card p-5">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
            <Plus aria-hidden="true" />
            {t("logistics.warehouse_handoffs.create")}
          </summary>
          <p className="mt-2 text-sm text-muted-foreground">{t("logistics.warehouse_handoffs.create_description")}</p>
          <form onSubmit={submit} className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field>
              <FieldLabel htmlFor="handoff-job">{t("logistics.fields.job")}</FieldLabel>
              <RecordPicker id="handoff-job" name="forwarding_job_id" type="jobs" required value={jobId} onChange={setJobId} />
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-warehouse">{t("logistics.fields.warehouse")}</FieldLabel>
              <RecordPicker id="handoff-warehouse" name="warehouse_id" type="warehouses" required value={warehouseId} onChange={setWarehouseId} />
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-leg">{t("logistics.warehouse_handoffs.link_leg")}</FieldLabel>
              <NativeSelect id="handoff-leg" name="transport_leg_id" defaultValue="">
                <option value="">{t("logistics.optional.none")}</option>
                {(job.data?.legs ?? []).map((leg) => (
                  <option key={leg.id} value={leg.id}>#{leg.sequence} {leg.origin_node?.name} → {leg.destination_node?.name}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-direction">{t("logistics.fields.direction")}</FieldLabel>
              <NativeSelect id="handoff-direction" name="direction" defaultValue="inbound">
                {["inbound", "outbound", "internal"].map((value) => <option key={value} value={value}>{t(`logistics.direction.${value}`)}</option>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-purpose">{t("logistics.fields.purpose")}</FieldLabel>
              <NativeSelect id="handoff-purpose" name="purpose" defaultValue="temporary_storage">
                {PURPOSES.map((value) => <option key={value} value={value}>{t(`logistics.handoff_purpose.${value}`)}</option>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-treatment">{t("logistics.fields.inventory_treatment")}</FieldLabel>
              <NativeSelect id="handoff-treatment" value={treatment} onChange={(e) => setTreatment(e.target.value)}>
                {["transit_only", "temporary_storage", "receive_into_inventory", "outbound_inventory"].map((value) => <option key={value} value={value}>{t(`logistics.inventory_treatment.${value}`)}</option>)}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">{stockTreatment ? t("logistics.warehouse_handoffs.stock_hint") : t("logistics.warehouse_handoffs.transit_hint")}</p>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-reference">{t("logistics.fields.warehouse_reference")}</FieldLabel>
              <Input id="handoff-reference" name="warehouse_reference" maxLength={120} />
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-scheduled">{t("logistics.warehouse_handoffs.scheduled_at")}</FieldLabel>
              <Input id="handoff-scheduled" name="scheduled_at" type="datetime-local" />
            </Field>
            <fieldset className="grid gap-4 md:col-span-2 xl:col-span-4 md:grid-cols-3">
              <legend className="text-sm font-semibold">{t("logistics.warehouse_handoffs.storage_terms")}</legend>
              <Field><FieldLabel htmlFor="handoff-free-days">{t("logistics.fields.free_days")}</FieldLabel><Input id="handoff-free-days" name="free_storage_days" type="number" min={0} max={365} step={1} /></Field>
              <Field><FieldLabel htmlFor="handoff-rate">{t("logistics.warehouse_handoffs.daily_rate")}</FieldLabel><Input id="handoff-rate" name="storage_daily_rate" type="number" min={0} step="0.0001" /></Field>
              <Field><FieldLabel htmlFor="handoff-rate-cur">{t("logistics.fields.currency")}</FieldLabel><CurrencySelect id="handoff-rate-cur" name="storage_rate_currency" allowEmpty /></Field>
            </fieldset>
            <fieldset className="space-y-3 md:col-span-2 xl:col-span-4">
              <legend className="text-sm font-semibold">{t("logistics.warehouse_handoffs.lines")}</legend>
              {cargo.length > 0 ? (
                <Button type="button" variant="outline" size="sm" onClick={fillFromCargo}>{t("logistics.warehouse_handoffs.fill_from_cargo")}</Button>
              ) : null}
              {lines.map((line, index) => (
                <div key={index} className="grid gap-3 rounded-xl border p-3 md:grid-cols-4">
                  <Field>
                    <FieldLabel htmlFor={`line-cargo-${index}`}>{t("logistics.warehouse_handoffs.cargo_line")}</FieldLabel>
                    <NativeSelect id={`line-cargo-${index}`} value={line.cargo_id} onChange={(e) => setLine(index, "cargo_id", e.target.value)}>
                      <option value="">{t("logistics.optional.none")}</option>
                      {cargo.map((row) => <option key={String(row.id)} value={String(row.id)}>{String(row.description ?? row.id)}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`line-qty-${index}`}>{t("logistics.fields.expected_quantity")}</FieldLabel>
                    <Input id={`line-qty-${index}`} type="number" min="0.0001" step="0.0001" required value={line.expected_quantity} onChange={(e) => setLine(index, "expected_quantity", e.target.value)} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`line-uom-${index}`}>{t("logistics.fields.uom")}</FieldLabel>
                    <Input id={`line-uom-${index}`} required maxLength={32} value={line.uom} onChange={(e) => setLine(index, "uom", e.target.value)} />
                    {stockTreatment && line.good_uom ? (
                      <p className={`text-xs ${line.uom.toLowerCase() !== line.good_uom.toLowerCase() && line.uom.toLowerCase() !== line.good_purchase_uom.toLowerCase() ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                        {line.good_name ? `${line.good_name}: ` : ""}
                        {t("logistics.warehouse_handoffs.good_base_uom", "Stock unit")} {line.good_uom}
                        {line.good_purchase_uom ? ` · ${t("logistics.warehouse_handoffs.purchase_uom", "Purchase unit")} ${line.good_purchase_uom}` : ""}
                      </p>
                    ) : null}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`line-batch-${index}`}>{t("logistics.warehouse_handoffs.batch")}</FieldLabel>
                    <Input id={`line-batch-${index}`} maxLength={100} value={line.batch_number} onChange={(e) => setLine(index, "batch_number", e.target.value)} />
                  </Field>
                  {stockTreatment ? (
                    <>
                      <Field>
                        <FieldLabel htmlFor={`line-good-${index}`}>{t("logistics.warehouse_handoffs.good")}</FieldLabel>
                        <RecordPicker id={`line-good-${index}`} name={`good-${index}`} type="goods" required value={line.good_id} onChange={(value, record) => {
                          const meta = record?.meta ?? {};
                          setLines((current) => current.map((row, i) => i === index ? { ...row, good_id: value, good_name: record?.name ?? "", good_uom: String(meta.uom ?? ""), good_purchase_uom: String(meta.purchase_uom ?? "") } : row));
                        }} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`line-loc-${index}`}>{treatment === "receive_into_inventory" ? t("logistics.warehouse_handoffs.to_location") : t("logistics.warehouse_handoffs.from_location")}</FieldLabel>
                        <RecordPicker
                          id={`line-loc-${index}`}
                          name={`loc-${index}`}
                          type="warehouse_locations"
                          required
                          extra={warehouseId ? { warehouse_id: Number(warehouseId) } : undefined}
                          value={treatment === "receive_into_inventory" ? line.to_location_id : line.from_location_id}
                          onChange={(value) => setLine(index, treatment === "receive_into_inventory" ? "to_location_id" : "from_location_id", value)}
                        />
                      </Field>
                    </>
                  ) : null}
                  <Button type="button" variant="outline" size="sm" className="self-end md:justify-self-start" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== index))}>
                    {t("logistics.customs.remove_line")}
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" disabled={lines.length >= 500} onClick={() => setLines([...lines, emptyLine()])}>{t("logistics.warehouse_handoffs.add_line")}</Button>
            </fieldset>
            <Button type="submit" className="min-h-11 md:col-span-2 xl:col-span-4 md:justify-self-end" disabled={create.isPending || !jobId || !warehouseId}>
              {create.isPending ? <Spinner /> : <Warehouse aria-hidden="true" />}
              {t("logistics.actions.create_handoff")}
            </Button>
          </form>
        </details>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("logistics.warehouse_handoffs.directory")}</CardTitle>
          <CardDescription>{t("logistics.warehouse_handoffs.directory_description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <Field className="xl:col-span-2">
              <FieldLabel htmlFor="handoff-search">{t("logistics.fields.search")}</FieldLabel>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-5 text-muted-foreground" aria-hidden="true" />
                <Input id="handoff-search" className="pl-10" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-filter-status">{t("logistics.fields.status")}</FieldLabel>
              <NativeSelect id="handoff-filter-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="">{t("logistics.status.all")}</option>
                {STATUSES.map((value) => <option key={value} value={value}>{t(`logistics.status.${value}`)}</option>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-filter-direction">{t("logistics.fields.direction")}</FieldLabel>
              <NativeSelect id="handoff-filter-direction" value={direction} onChange={(e) => { setDirection(e.target.value); setPage(1); }}>
                <option value="">{t("logistics.status.all")}</option>
                {["inbound", "outbound", "internal"].map((value) => <option key={value} value={value}>{t(`logistics.direction.${value}`)}</option>)}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="handoff-filter-purpose">{t("logistics.fields.purpose")}</FieldLabel>
              <NativeSelect id="handoff-filter-purpose" value={purpose} onChange={(e) => { setPurpose(e.target.value); setPage(1); }}>
                <option value="">{t("logistics.status.all")}</option>
                {PURPOSES.map((value) => <option key={value} value={value}>{t(`logistics.handoff_purpose.${value}`)}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <Field className="max-w-xs">
            <FieldLabel htmlFor="handoff-filter-date">{t("logistics.warehouse_handoffs.appointment_date")}</FieldLabel>
            <Input id="handoff-filter-date" type="date" value={appointmentDate} onChange={(e) => { setAppointmentDate(e.target.value); setPage(1); }} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={openOnly} onChange={(e) => { setOpenOnly(e.target.checked); setPage(1); }} />
            {t("logistics.warehouse_handoffs.open_discrepancies_only")}
          </label>
          {query.isLoading ? (
            <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div>
          ) : query.isError ? (
            <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.warehouse_handoffs")}</AlertDescription></Alert>
          ) : items.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><Warehouse aria-hidden="true" /></EmptyMedia>
                <EmptyTitle>{t("logistics.empty.handoffs_title")}</EmptyTitle>
                <EmptyDescription>{t("logistics.empty.handoffs_description")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <caption className="sr-only">{t("logistics.warehouse_handoffs.caption")}</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{t("logistics.fields.handoff")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.job")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.purpose")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.inventory_treatment")}</TableHead>
                    <TableHead scope="col">{t("logistics.warehouse_handoffs.appointment")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell><Button variant="link" asChild className="px-0 font-mono"><Link href={`/dashboard/logistics/warehouse-handoffs/${item.id}`}>{item.handoff_number}</Link></Button></TableCell>
                      <TableCell>{item.job?.job_number ?? "—"}</TableCell>
                      <TableCell>{t(`logistics.handoff_purpose.${item.purpose}`)}</TableCell>
                      <TableCell>{t(`logistics.inventory_treatment.${item.inventory_treatment}`)}</TableCell>
                      <TableCell>{item.appointment_at ? `${new Date(item.appointment_at).toLocaleString()}${item.dock_door ? ` · ${item.dock_door}` : ""}` : "—"}</TableCell>
                      <TableCell>
                        <Badge variant={item.status === "blocked" ? "destructive" : item.status === "completed" ? "default" : "secondary"}>{t(`logistics.status.${item.status}`)}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <LogisticsPagination meta={meta} page={page} onPage={setPage} busy={query.isFetching} label={t("logistics.warehouse_handoffs.pagination")} />
        </CardContent>
      </Card>
      {hasAnyPermission(["create_logistics_supply_chain_handoffs", "manage_logistics"]) ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.final_mile.title")}</CardTitle>
            <CardDescription>{t("logistics.final_mile.description")}</CardDescription>
          </CardHeader>
          <CardContent><LogisticsFinalMileHandoff /></CardContent>
        </Card>
      ) : null}
    </main>
  );
}
