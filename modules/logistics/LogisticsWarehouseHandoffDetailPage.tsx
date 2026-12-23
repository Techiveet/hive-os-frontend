"use client";

import Link from "next/link";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, PackageCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import { withLocalOffset } from "@/modules/logistics/local-datetime";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import type { WarehouseHandoff } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const CONDITIONS = ["good", "damaged", "wet", "opened", "short_packed", "contaminated", "other"] as const;
const SERVICES = ["receiving", "storage", "stuffing", "stripping", "handling", "cross_dock", "release", "special_handling"] as const;
const BASES = ["flat", "per_cbm_day", "per_tonne_day", "per_pallet_day", "per_package_day"] as const;

export default function LogisticsWarehouseHandoffDetailPage({ handoffId }: { handoffId: string }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canComplete = hasAnyPermission(["complete_logistics_warehouse_handoffs", "manage_logistics"]);
  const canWork = hasAnyPermission(["create_logistics_warehouse_handoffs", "complete_logistics_warehouse_handoffs", "manage_logistics"]);
  const canCharge = hasAnyPermission(["create_logistics_costs", "create_logistics_charges", "manage_logistics"]);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [receiptId, setReceiptId] = React.useState<number | null>(null);
  const [pending, setPending] = React.useState<"blocked" | "cancelled" | "reversed" | null>(null);

  const query = useQuery({
    queryKey: ["logistics", "warehouse-handoffs", handoffId],
    queryFn: () => logisticsApi.warehouseHandoff(handoffId).then((r) => r.data.data as WarehouseHandoff),
  });
  const fail = (value: unknown) => {
    setMessage("");
    const data = (value as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } }).response?.data;
    const first = data?.errors ? Object.values(data.errors).flat()[0] : undefined;
    setError(first || data?.message || t("logistics.errors.handoff_save"));
  };
  const refresh = async (text: string) => {
    await cache.invalidateQueries({ queryKey: ["logistics", "warehouse-handoffs"] });
    setError("");
    setMessage(text);
  };
  const complete = useMutation({
    mutationFn: ({ lines, signedBy }: { lines: Array<Record<string, unknown>>; signedBy: string }) => logisticsApi.completeWarehouseHandoff(handoffId, lines, signedBy),
    onSuccess: () => refresh(t("logistics.messages.handoff_completed")),
    onError: fail,
  });
  const transition = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.transitionWarehouseHandoff(handoffId, payload),
    onSuccess: () => { setPending(null); return refresh(t("logistics.warehouse_handoffs.status_updated")); },
    onError: fail,
  });
  const resolve = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) => logisticsApi.resolveCargoDiscrepancy(handoffId, id, payload),
    onSuccess: () => refresh(t("logistics.warehouse_handoffs.discrepancy_resolved")),
    onError: fail,
  });
  const gate = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.recordWarehouseGate(handoffId, payload),
    onSuccess: () => refresh(t("logistics.warehouse_handoffs.gate_saved")),
    onError: fail,
  });
  const receipt = useMutation({
    mutationFn: () => logisticsApi.createWarehouseReceipt(handoffId).then((r) => r.data.data as { document_id: number }),
    onSuccess: (data) => { setReceiptId(data.document_id); return refresh(t("logistics.warehouse_handoffs.receipt_created")); },
    onError: fail,
  });
  const photo = useMutation({
    mutationFn: ({ lineId, file }: { lineId: number; file: File }) => logisticsApi.uploadHandoffLinePhoto(handoffId, lineId, file),
    onSuccess: () => refresh(t("logistics.warehouse_handoffs.photo_saved")),
    onError: fail,
  });
  const openPhoto = async (lineId: number) => {
    const response = await logisticsApi.handoffLinePhoto(handoffId, lineId);
    const url = URL.createObjectURL(response.data as Blob);
    window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const charge = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.financializeWarehouseHandoff(handoffId, payload),
    onSuccess: () => refresh(t("logistics.warehouse_handoffs.charge_created")),
    onError: fail,
  });

  if (query.isLoading) return <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div>;
  if (query.isError || !query.data) {
    return <Alert variant="destructive"><AlertTitle>{t("logistics.errors.handoff_load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.warehouse_handoffs")}</AlertDescription></Alert>;
  }
  const item = query.data;
  const open = ["draft", "requested", "in_progress"].includes(item.status);
  const storage = item.storage;
  const send = (status: string) => transition.mutate({ status });

  return (
    <main className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Button variant="ghost" asChild className="-ml-3 min-h-11">
            <Link href="/dashboard/logistics/warehouse-handoffs"><ArrowLeft aria-hidden="true" />{t("logistics.actions.back_handoffs")}</Link>
          </Button>
          <p className="mt-2 font-mono text-sm text-muted-foreground">{item.handoff_number}</p>
          <h1 className="text-3xl font-black tracking-tight">{t("logistics.warehouse_handoffs.overview")}</h1>
        </div>
        <Badge className="mt-3" variant={item.status === "blocked" ? "destructive" : item.status === "completed" ? "default" : "secondary"}>{t(`logistics.status.${item.status}`)}</Badge>
      </header>
      <div aria-live="polite" className="space-y-2">
        {message ? <Alert><AlertTitle>{message}</AlertTitle></Alert> : null}
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        {item.status === "blocked" && item.blocked_reason ? <Alert variant="destructive"><AlertTitle>{t("logistics.warehouse_handoffs.blocked_title")}</AlertTitle><AlertDescription>{item.blocked_reason}</AlertDescription></Alert> : null}
        {item.status === "cancelled" && item.cancel_reason ? <Alert><AlertTitle>{t("logistics.warehouse_handoffs.cancelled_title")}</AlertTitle><AlertDescription>{item.cancel_reason}</AlertDescription></Alert> : null}
        {item.status === "reversed" && item.reversal_reason ? <Alert><AlertTitle>{t("logistics.warehouse_handoffs.reversed_title")}</AlertTitle><AlertDescription>{item.reversal_reason}</AlertDescription></Alert> : null}
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <Datum label={t("logistics.fields.job")} value={item.job?.job_number} />
          <Datum label={t("logistics.fields.direction")} value={t(`logistics.direction.${item.direction}`)} />
          <Datum label={t("logistics.fields.purpose")} value={t(`logistics.handoff_purpose.${item.purpose}`)} />
          <Datum label={t("logistics.fields.inventory_treatment")} value={t(`logistics.inventory_treatment.${item.inventory_treatment}`)} />
          <Datum label={t("logistics.fields.warehouse_reference")} value={item.warehouse_reference} />
          <Datum label={t("logistics.warehouse_handoffs.scheduled_at")} value={(item.scheduled_at ?? item.appointment_at) ? new Date(item.scheduled_at ?? item.appointment_at ?? "").toLocaleString() : null} />
          <Datum label={t("logistics.warehouse_handoffs.started_at")} value={item.started_at ? new Date(item.started_at).toLocaleString() : null} />
          <Datum label={t("logistics.warehouse_handoffs.completed_at")} value={item.completed_at ? new Date(item.completed_at).toLocaleString() : null} />
        </CardContent>
      </Card>

      {!["cancelled", "reversed"].includes(item.status) ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.warehouse_handoffs.gate_title")}</CardTitle>
            <CardDescription>{t("logistics.warehouse_handoffs.gate_description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
              key={`${item.gate_in_at}-${item.gate_out_at}-${item.appointment_at}`}
              onSubmit={(event) => {
                event.preventDefault();
                const d = new FormData(event.currentTarget);
                const value = (key: string) => (String(d.get(key) ?? "").trim() === "" ? null : String(d.get(key)).trim());
                gate.mutate({ appointment_at: withLocalOffset(value("appointment_at")), dock_door: value("dock_door"), gate_in_at: withLocalOffset(value("gate_in_at")), gate_out_at: withLocalOffset(value("gate_out_at")), vehicle_reference: value("vehicle_reference"), driver_name: value("driver_name") });
              }}
            >
              <Field><FieldLabel htmlFor="gate-appointment">{t("logistics.warehouse_handoffs.appointment")}</FieldLabel><Input id="gate-appointment" name="appointment_at" type="datetime-local" defaultValue={toLocal(item.appointment_at)} disabled={!canWork} /></Field>
              <Field><FieldLabel htmlFor="gate-dock">{t("logistics.warehouse_handoffs.dock_door")}</FieldLabel><Input id="gate-dock" name="dock_door" maxLength={40} defaultValue={item.dock_door ?? ""} disabled={!canWork} /></Field>
              <Field><FieldLabel htmlFor="gate-vehicle">{t("logistics.warehouse_handoffs.vehicle")}</FieldLabel><Input id="gate-vehicle" name="vehicle_reference" maxLength={80} defaultValue={item.vehicle_reference ?? ""} disabled={!canWork} /></Field>
              <Field><FieldLabel htmlFor="gate-driver">{t("logistics.warehouse_handoffs.driver")}</FieldLabel><Input id="gate-driver" name="driver_name" maxLength={120} defaultValue={item.driver_name ?? ""} disabled={!canWork} /></Field>
              <Field><FieldLabel htmlFor="gate-in">{t("logistics.warehouse_handoffs.gate_in")}</FieldLabel><Input id="gate-in" name="gate_in_at" type="datetime-local" defaultValue={toLocal(item.gate_in_at)} disabled={!canWork} /></Field>
              <Field><FieldLabel htmlFor="gate-out">{t("logistics.warehouse_handoffs.gate_out")}</FieldLabel><Input id="gate-out" name="gate_out_at" type="datetime-local" defaultValue={toLocal(item.gate_out_at)} disabled={!canWork} /></Field>
              <Datum label={t("logistics.warehouse_handoffs.dwell")} value={item.dwell_minutes !== null && item.dwell_minutes !== undefined ? `${Math.floor(item.dwell_minutes / 60)} h ${item.dwell_minutes % 60} min` : null} />
              {canWork ? <Button type="submit" className="min-h-11 self-end" disabled={gate.isPending}>{t("logistics.warehouse_handoffs.gate_save")}</Button> : null}
            </form>
          </CardContent>
        </Card>
      ) : null}

      {item.status === "completed" && canComplete ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.warehouse_handoffs.receipt_title")}</CardTitle>
            <CardDescription>{t("logistics.warehouse_handoffs.receipt_description")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={receipt.isPending} onClick={() => receipt.mutate()}>
              {item.direction === "outbound" ? t("logistics.warehouse_handoffs.receipt_delivery_order") : t("logistics.warehouse_handoffs.receipt_warehouse")}
            </Button>
            {(receiptId ?? item.receipt_document_id) ? (
              <Button variant="link" asChild><Link href={`/dashboard/logistics/documents/${receiptId ?? item.receipt_document_id}`}>{t("logistics.warehouse_handoffs.receipt_open")}</Link></Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {canWork && ["draft", "requested", "in_progress", "blocked", "completed"].includes(item.status) ? (
        <Card>
          <CardHeader><CardTitle>{t("logistics.warehouse_handoffs.actions_title")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {item.status === "draft" ? <Button type="button" disabled={transition.isPending} onClick={() => send("requested")}>{t("logistics.warehouse_handoffs.action_request")}</Button> : null}
              {item.status === "requested" ? <Button type="button" disabled={transition.isPending} onClick={() => send("in_progress")}>{t("logistics.warehouse_handoffs.action_start")}</Button> : null}
              {item.status === "blocked" ? <Button type="button" disabled={transition.isPending} onClick={() => send("in_progress")}>{t("logistics.warehouse_handoffs.action_resume")}</Button> : null}
              {["requested", "in_progress"].includes(item.status) ? <Button type="button" variant="outline" onClick={() => setPending("blocked")}>{t("logistics.warehouse_handoffs.action_block")}</Button> : null}
              {["draft", "requested", "in_progress", "blocked"].includes(item.status) ? <Button type="button" variant="outline" className="text-destructive" onClick={() => setPending("cancelled")}>{t("logistics.warehouse_handoffs.action_cancel")}</Button> : null}
              {item.status === "completed" && canComplete ? <Button type="button" variant="outline" className="text-destructive" onClick={() => setPending("reversed")}>{t("logistics.warehouse_handoffs.action_reverse")}</Button> : null}
            </div>
            {pending ? (
              <form
                className="grid gap-3 md:grid-cols-[1fr_auto_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  transition.mutate({ status: pending, reason: String(data.get("reason") ?? "").trim() });
                }}
              >
                <Field>
                  <FieldLabel htmlFor="handoff-reason">{t(`logistics.warehouse_handoffs.reason_${pending}`)}</FieldLabel>
                  <Input id="handoff-reason" name="reason" required maxLength={2000} />
                </Field>
                <Button type="submit" className="min-h-11 self-end" disabled={transition.isPending}>{t("logistics.warehouse_handoffs.confirm")}</Button>
                <Button type="button" variant="ghost" className="min-h-11 self-end" onClick={() => setPending(null)}>{t("logistics.warehouse_handoffs.dismiss")}</Button>
              </form>
            ) : null}
            {pending === "reversed" ? <p className="text-xs text-muted-foreground">{t("logistics.warehouse_handoffs.reverse_hint")}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("logistics.warehouse_handoffs.lines")}</CardTitle>
          <CardDescription>{t("logistics.warehouse_handoffs.lines_description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {item.lines?.length ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const num = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());
                complete.mutate({
                  signedBy: String(data.get("signed_by_name") ?? "").trim(),
                  lines: item.lines!.map((line) => ({
                    id: line.id,
                    actual_quantity: data.get(`quantity-${line.id}`),
                    condition: data.get(`condition-${line.id}`) || null,
                    condition_notes: String(data.get(`notes-${line.id}`) ?? "").trim() || null,
                    actual_weight_kg: num(`weight-${line.id}`), actual_cbm: num(`cbm-${line.id}`),
                    pallets: num(`pallets-${line.id}`) === null ? null : Number(num(`pallets-${line.id}`)),
                    dimensions: num(`dimensions-${line.id}`),
                  })),
                });
              }}
            >
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">{t("logistics.warehouse_handoffs.cargo_line")}</TableHead>
                      <TableHead scope="col">{t("logistics.fields.expected_quantity")}</TableHead>
                      <TableHead scope="col">{t("logistics.fields.actual_quantity")}</TableHead>
                      <TableHead scope="col">{t("logistics.fields.uom")}</TableHead>
                      <TableHead scope="col">{t("logistics.fields.condition")}</TableHead>
                      <TableHead scope="col">{t("logistics.fields.notes")}</TableHead>
                      <TableHead scope="col">{t("logistics.warehouse_handoffs.tally_weight")}</TableHead>
                      <TableHead scope="col">{t("logistics.warehouse_handoffs.tally_cbm")}</TableHead>
                      <TableHead scope="col">{t("logistics.warehouse_handoffs.tally_pallets")}</TableHead>
                      <TableHead scope="col">{t("logistics.warehouse_handoffs.tally_dimensions")}</TableHead>
                      <TableHead scope="col">{t("logistics.warehouse_handoffs.tally_photo")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {item.lines.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell>{line.cargo?.description ?? "—"}</TableCell>
                        <TableCell>{line.expected_quantity}</TableCell>
                        <TableCell>
                          <Field>
                            <FieldLabel className="sr-only" htmlFor={`quantity-${line.id}`}>{t("logistics.fields.actual_quantity")}</FieldLabel>
                            <Input id={`quantity-${line.id}`} name={`quantity-${line.id}`} type="number" min="0" step="0.0001" defaultValue={line.actual_quantity ?? line.expected_quantity} required disabled={!open} />
                          </Field>
                        </TableCell>
                        <TableCell>{line.uom}</TableCell>
                        <TableCell>
                          <Field>
                            <FieldLabel className="sr-only" htmlFor={`condition-${line.id}`}>{t("logistics.fields.condition")}</FieldLabel>
                            <NativeSelect id={`condition-${line.id}`} name={`condition-${line.id}`} defaultValue={line.condition ?? "good"} disabled={!open}>
                              {CONDITIONS.map((value) => <option key={value} value={value}>{t(`logistics.warehouse_handoffs.condition_${value}`)}</option>)}
                            </NativeSelect>
                          </Field>
                        </TableCell>
                        <TableCell>
                          <Field>
                            <FieldLabel className="sr-only" htmlFor={`notes-${line.id}`}>{t("logistics.fields.notes")}</FieldLabel>
                            <Input id={`notes-${line.id}`} name={`notes-${line.id}`} maxLength={2000} defaultValue={line.condition_notes ?? ""} disabled={!open} />
                          </Field>
                        </TableCell>
                        <TableCell><Input aria-label={t("logistics.warehouse_handoffs.tally_weight")} name={`weight-${line.id}`} type="number" min="0" step="0.001" defaultValue={line.actual_weight_kg ?? ""} disabled={!open} className="w-28" /></TableCell>
                        <TableCell><Input aria-label={t("logistics.warehouse_handoffs.tally_cbm")} name={`cbm-${line.id}`} type="number" min="0" step="0.001" defaultValue={line.actual_cbm ?? ""} disabled={!open} className="w-24" /></TableCell>
                        <TableCell><Input aria-label={t("logistics.warehouse_handoffs.tally_pallets")} name={`pallets-${line.id}`} type="number" min="0" step="1" defaultValue={line.pallets ?? ""} disabled={!open} className="w-20" /></TableCell>
                        <TableCell><Input aria-label={t("logistics.warehouse_handoffs.tally_dimensions")} name={`dimensions-${line.id}`} maxLength={120} defaultValue={line.dimensions ?? ""} disabled={!open} className="w-32" /></TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            {item.status !== "cancelled" && item.status !== "reversed" && canWork ? (
                              <input aria-label={t("logistics.warehouse_handoffs.tally_photo")} type="file" accept="image/jpeg,image/png,image/webp" className="w-40 text-xs"
                                onChange={(e) => { const file = e.target.files?.[0]; if (file) photo.mutate({ lineId: line.id, file }); }} />
                            ) : null}
                            {line.photo_file_entry_id ? <Button type="button" size="sm" variant="outline" onClick={() => openPhoto(line.id)}>{t("logistics.warehouse_handoffs.view_photo")}</Button> : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {item.lines.some((line) => line.stock?.affects_stock || line.stock?.good) ? (
                <div className="mt-4 space-y-2">
                  {item.lines.map((line) => {
                    const stock = line.stock;
                    if (!stock?.affects_stock && !stock?.good) return null;
                    const goodLabel = stock.good ? `${stock.good.name}${stock.good.sku ? ` (${stock.good.sku})` : ""}` : t("logistics.warehouse_handoffs.good_missing", "No good linked");
                    const locationLabel = stock.location ? [stock.location.code, stock.location.name].filter(Boolean).join(" — ") : t("logistics.warehouse_handoffs.location_missing", "No location");
                    return (
                      <div key={`stock-${line.id}`} className={`rounded-lg border p-3 text-sm ${stock.unit_mismatch || stock.insufficient ? "border-amber-500/50 bg-amber-500/5" : ""}`}>
                        <p className="font-medium">{line.cargo?.description ?? goodLabel}</p>
                        <p className="mt-1 text-muted-foreground">
                          {t("logistics.warehouse_handoffs.good", "Good")}: {goodLabel}
                          {" · "}
                          {t("logistics.warehouse_handoffs.location", "Location")}: {locationLabel}
                        </p>
                        <p className="mt-1">
                          {t("logistics.warehouse_handoffs.requested", "Requested")}: {stock.requested_quantity} {line.uom}
                          {stock.available !== null ? ` · ${t("logistics.warehouse_handoffs.available", "Available")}: ${stock.available} ${stock.inventory_uom ?? ""}` : ""}
                          {stock.inventory_quantity && stock.inventory_uom && stock.inventory_uom.toLowerCase() !== line.uom.toLowerCase()
                            ? ` · ${t("logistics.warehouse_handoffs.posts_as", "Posts as")} ${stock.inventory_quantity} ${stock.inventory_uom}`
                            : ""}
                        </p>
                        {stock.unit_mismatch ? <p className="mt-1 font-medium text-amber-700 dark:text-amber-400">{t("logistics.warehouse_handoffs.unit_mismatch", "This unit does not match the good's base unit and cannot be posted to stock.")}</p> : null}
                        {stock.insufficient ? <p className="mt-1 font-medium text-amber-700 dark:text-amber-400">{t("logistics.warehouse_handoffs.insufficient", "Available stock is less than the quantity that would be issued.")}</p> : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {canComplete && open ? (
                <Field className="mt-4 max-w-sm">
                  <FieldLabel htmlFor="handoff-signed-by">{t("logistics.warehouse_handoffs.signed_by")}</FieldLabel>
                  <Input id="handoff-signed-by" name="signed_by_name" maxLength={160} required defaultValue={item.signed_by_name ?? ""} />
                  <p className="text-xs text-muted-foreground">{t("logistics.warehouse_handoffs.signed_by_hint", "This name is printed on the warehouse receipt.")}</p>
                </Field>
              ) : item.signed_by_name ? (
                <p className="mt-4 text-sm">{t("logistics.warehouse_handoffs.signed_by")}: <strong>{item.signed_by_name}</strong>{item.signed_at ? ` · ${new Date(item.signed_at).toLocaleString()}` : ""}</p>
              ) : null}
              {canComplete && open ? (
                <Button className="mt-4 min-h-11" disabled={complete.isPending}>
                  {complete.isPending ? <Spinner /> : <PackageCheck aria-hidden="true" />}
                  {t("logistics.actions.complete_handoff")}
                </Button>
              ) : null}
              {item.status === "blocked" ? <p className="mt-3 text-sm text-muted-foreground">{t("logistics.warehouse_handoffs.resume_first")}</p> : null}
            </form>
          ) : (
            <Empty><EmptyHeader><EmptyTitle>{t("logistics.empty.handoff_lines")}</EmptyTitle></EmptyHeader></Empty>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("logistics.warehouse_handoffs.discrepancies")}</CardTitle></CardHeader>
        <CardContent>
          {item.discrepancies?.length ? (
            <div className="space-y-3">
              {item.discrepancies.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <strong>{t(`logistics.warehouse_handoffs.discrepancy_${entry.discrepancy_type}`, entry.discrepancy_type)}</strong>
                    <Badge variant={entry.status === "resolved" ? "default" : "outline"}>{t(`logistics.warehouse_handoffs.discrepancy_status_${entry.status}`, entry.status)}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{entry.description}</p>
                  {entry.status === "resolved" ? (
                    <p className="mt-2 text-sm">
                      <Badge variant="secondary">{t(`logistics.warehouse_handoffs.resolution_${entry.resolution_type}`, entry.resolution_type ?? "")}</Badge>{" "}
                      {entry.resolution}{entry.claim_reference ? ` · ${entry.claim_reference}` : ""}
                    </p>
                  ) : canComplete ? (
                    <form
                      className="mt-3 grid gap-3 md:grid-cols-4"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        resolve.mutate({ id: entry.id, payload: { resolution_type: data.get("resolution_type"), resolution: data.get("resolution"), claim_reference: String(data.get("claim_reference") ?? "").trim() || null } });
                      }}
                    >
                      <Field>
                        <FieldLabel htmlFor={`res-type-${entry.id}`}>{t("logistics.warehouse_handoffs.resolution_type")}</FieldLabel>
                        <NativeSelect id={`res-type-${entry.id}`} name="resolution_type" defaultValue="accepted">
                          {["accepted", "adjusted", "returned", "claim_raised"].map((value) => <option key={value} value={value}>{t(`logistics.warehouse_handoffs.resolution_${value}`)}</option>)}
                        </NativeSelect>
                      </Field>
                      <Field className="md:col-span-2">
                        <FieldLabel htmlFor={`res-note-${entry.id}`}>{t("logistics.warehouse_handoffs.resolution_note")}</FieldLabel>
                        <Input id={`res-note-${entry.id}`} name="resolution" required maxLength={2000} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`res-claim-${entry.id}`}>{t("logistics.warehouse_handoffs.claim_reference")}</FieldLabel>
                        <Input id={`res-claim-${entry.id}`} name="claim_reference" maxLength={120} />
                      </Field>
                      <Button type="submit" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={resolve.isPending}>{t("logistics.warehouse_handoffs.resolve")}</Button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <Empty><EmptyHeader><EmptyTitle>{t("logistics.empty.discrepancies")}</EmptyTitle></EmptyHeader></Empty>
          )}
        </CardContent>
      </Card>

      {item.status === "completed" && storage ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.warehouse_handoffs.storage_title")}</CardTitle>
            <CardDescription>{t("logistics.warehouse_handoffs.storage_description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Datum label={t("logistics.warehouse_handoffs.storage_days")} value={String(storage.days)} />
              <Datum label={t("logistics.fields.free_days")} value={String(storage.free_days)} />
              <Datum label={t("logistics.warehouse_handoffs.chargeable_days")} value={String(storage.chargeable_days)} />
              <Datum label={t("logistics.warehouse_handoffs.daily_rate")} value={storage.daily_rate ? `${storage.currency ?? ""} ${storage.daily_rate}` : null} />
              <Datum label={t("logistics.warehouse_handoffs.storage_amount")} value={storage.amount ? `${storage.currency ?? ""} ${storage.amount}` : null} />
            </dl>
            <p className="text-xs text-muted-foreground">{storage.released ? t("logistics.warehouse_handoffs.storage_released") : t("logistics.warehouse_handoffs.storage_running")}</p>
          </CardContent>
        </Card>
      ) : null}

      {item.status === "completed" && (item.financials?.length || canCharge) ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.warehouse_handoffs.charge_title")}</CardTitle>
            <CardDescription>{t("logistics.warehouse_handoffs.charge_description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {item.financials?.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{t("logistics.warehouse_handoffs.charge_kind", "Type")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.description")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.status")}</TableHead>
                    <TableHead scope="col">{t("logistics.fields.quantity")}</TableHead>
                    <TableHead scope="col">{t("logistics.warehouse_handoffs.charge_amount", "Amount")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {item.financials.map((entry) => (
                    <TableRow key={`${entry.kind}-${entry.id}`}>
                      <TableCell>{entry.kind === "cost" ? t("logistics.warehouse_handoffs.kind_cost", "Cost") : t("logistics.warehouse_handoffs.kind_charge", "Charge")}</TableCell>
                      <TableCell>{entry.description || "—"}</TableCell>
                      <TableCell>{entry.status || "—"}</TableCell>
                      <TableCell>{entry.quantity ?? "—"}</TableCell>
                      <TableCell>{entry.amount ? `${entry.currency ?? ""} ${entry.amount}` : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">{t("logistics.warehouse_handoffs.charges_empty", "No warehouse charge or cost has been posted for this handoff yet.")}</p>
            )}
            {canCharge ? (
            <form
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
              key={`${storage?.amount ?? "none"}`}
              onSubmit={(event) => {
                event.preventDefault();
                const d = new FormData(event.currentTarget);
                const value = (key: string) => (String(d.get(key) ?? "").trim() === "" ? null : String(d.get(key)).trim());
                charge.mutate({
                  service: d.get("service"), charge_code_id: Number(d.get("charge_code_id")), basis: d.get("basis"),
                  quantity: d.get("quantity"), currency: String(d.get("currency") ?? "").toUpperCase(),
                  supplier_id: value("supplier_id") ? Number(value("supplier_id")) : null,
                  cost_unit_rate: value("cost_unit_rate"), sell_unit_rate: value("sell_unit_rate"), description: value("description"),
                });
              }}
            >
              <Field>
                <FieldLabel htmlFor="charge-service">{t("logistics.warehouse_handoffs.charge_service")}</FieldLabel>
                <NativeSelect id="charge-service" name="service" defaultValue={item.purpose === "temporary_storage" ? "storage" : "handling"}>
                  {SERVICES.map((value) => <option key={value} value={value}>{t(`logistics.warehouse_handoffs.service_${value}`)}</option>)}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-code">{t("logistics.warehouse_handoffs.charge_code")}</FieldLabel>
                <RecordPicker id="charge-code" name="charge_code_id" type="charge_codes" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-basis">{t("logistics.warehouse_handoffs.charge_basis")}</FieldLabel>
                <NativeSelect id="charge-basis" name="basis" defaultValue="flat">
                  {BASES.map((value) => <option key={value} value={value}>{t(`logistics.warehouse_handoffs.basis_${value}`)}</option>)}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-qty">{t("logistics.fields.quantity")}</FieldLabel>
                <Input id="charge-qty" name="quantity" type="number" min="0.000001" step="0.000001" required defaultValue="1" />
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-cur">{t("logistics.fields.currency")}</FieldLabel>
                <CurrencySelect id="charge-cur" name="currency" required defaultValue={storage?.currency ?? ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-cost">{t("logistics.warehouse_handoffs.cost_rate")}</FieldLabel>
                <Input id="charge-cost" name="cost_unit_rate" type="number" min="0" step="0.000001" defaultValue={storage?.amount ?? ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-sell">{t("logistics.warehouse_handoffs.sell_rate")}</FieldLabel>
                <Input id="charge-sell" name="sell_unit_rate" type="number" min="0" step="0.000001" />
              </Field>
              <Field>
                <FieldLabel htmlFor="charge-supplier">{t("logistics.fields.supplier")}</FieldLabel>
                <RecordPicker id="charge-supplier" name="supplier_id" type="suppliers" emptyLabel={t("logistics.optional.none")} />
              </Field>
              <Field className="md:col-span-2 xl:col-span-3">
                <FieldLabel htmlFor="charge-desc">{t("logistics.fields.description")}</FieldLabel>
                <Input id="charge-desc" name="description" maxLength={255} />
              </Field>
              <Button type="submit" className="min-h-11 self-end" disabled={charge.isPending}>{t("logistics.warehouse_handoffs.charge_create")}</Button>
            </form>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}

const toLocal = (iso?: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

function Datum({ label, value }: { label: string; value?: string | null }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{value || "—"}</dd></div>;
}
