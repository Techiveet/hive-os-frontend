"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, CopyPlus } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError, toDateInput } from "@/modules/logistics/constants";
import { RateLinesEditor, linesFromVersion, rateLinePayload, type RateLineDraft } from "@/modules/logistics/RateLinesEditor";
import type { LogisticsReferences, RateSheet } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

export default function LogisticsRateSheetDetailPage({ rateSheetId }: { rateSheetId: string }) {
  const { t } = useTranslation(); const cache = useQueryClient(); const id = Number(rateSheetId);
  const { hasAnyPermission } = usePermissions();
  const canRevise = hasAnyPermission(["update_logistics_rates", "manage_logistics"]);
  const canActivate = hasAnyPermission(["approve_logistics_rates", "manage_logistics"]);
  const canSeeBuy = hasAnyPermission(["view_logistics_buy_costs", "manage_logistics"]);
  const [error, setError] = React.useState("");
  const [lines, setLines] = React.useState<RateLineDraft[]>([]);
  const [seeded, setSeeded] = React.useState<number | null>(null);
  const query = useQuery({ queryKey: ["logistics", "rate", id], queryFn: () => logisticsApi.rateSheet(id).then((response) => response.data.data as RateSheet), enabled: Number.isInteger(id) });
  const refsQuery = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences) });
  const refresh = async () => { await cache.invalidateQueries({ queryKey: ["logistics", "rate", id] }); await cache.invalidateQueries({ queryKey: ["logistics", "rates"] }); };
  const activate = useMutation({ mutationFn: () => logisticsApi.activateRateSheet(id), onSuccess: async () => { setError(""); await refresh(); toast.success(t("logistics.rates.activated")); }, onError: (value) => setError(apiError(value, t("logistics.errors.action", "The action could not be completed."))) });
  const revise = useMutation({ mutationFn: (version: Record<string, unknown>) => logisticsApi.reviseRateSheet(id, version), onSuccess: async () => { setError(""); setSeeded(null); await refresh(); toast.success(t("logistics.rates.revised")); }, onError: (value) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))) });

  // Seed the editor from the newest version once per version, so the revision starts from the real current prices.
  const versions = React.useMemo(() => [...(query.data?.versions ?? [])].sort((a, b) => b.version - a.version), [query.data?.versions]);
  const latest = versions[0];
  React.useEffect(() => { if (latest && seeded !== latest.id) { setLines(linesFromVersion(latest.lines)); setSeeded(latest.id); } }, [latest, seeded]);

  if (query.isLoading) return <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div>;
  if (query.isError || !query.data) return <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.rate")}</AlertDescription></Alert>;
  const rate = query.data;
  const needsApproval = rate.status !== "active" || Boolean(rate.pending_version);
  const submitRevision = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); if (!latest) return;
    const data = new FormData(event.currentTarget);
    revise.mutate({ effective_date: data.get("effective_date"), expiry_date: data.get("expiry_date") || null, revision_notes: data.get("revision_notes"), lines: lines.map((line, index) => rateLinePayload(line, index, canSeeBuy)) });
  };
  return <main className="flex flex-col gap-6"><header className="flex flex-wrap items-end justify-between gap-4"><div className="flex flex-col gap-2"><Button variant="link" asChild className="h-auto justify-start p-0"><Link href="/dashboard/logistics/rates"><ArrowLeft data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.back_rates")}</Link></Button><div className="flex flex-wrap items-center gap-3"><h1 className="font-mono text-3xl font-black tracking-tight">{rate.rate_sheet_number}</h1><Badge variant={rate.status === "active" ? "default" : "secondary"}>{t(`logistics.status.${rate.status}`)}</Badge>{rate.pending_version ? <Badge variant="secondary">{t("logistics.rates.pending_revision", "Revision awaiting approval")} · v{rate.pending_version}</Badge> : null}</div><p className="text-sm text-muted-foreground">{rate.name}</p></div>{canActivate && needsApproval ? <Button onClick={() => activate.mutate()} disabled={activate.isPending}>{activate.isPending ? <Spinner data-icon="inline-start" /> : <CheckCircle2 data-icon="inline-start" aria-hidden="true" />}{rate.pending_version ? `${t("logistics.actions.approve_version", "Approve version")} ${rate.pending_version}` : t("logistics.actions.activate_rate")}</Button> : null}</header>
    {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title", "Action failed")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
    {rate.pending_version ? <Alert><AlertDescription>{t("logistics.rates.pending_notice", "The previous version keeps pricing quotations until the new version is approved.")}</AlertDescription></Alert> : null}
    <Card><CardHeader><CardTitle>{t("logistics.rates.scope")}</CardTitle><CardDescription>{rate.service_type ? t(`logistics.service_type.${rate.service_type}`, rate.service_type.replaceAll("_", " ")) : t("logistics.rates.all_services")}</CardDescription></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6"><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.rate_type", "Rate type")}</dt><dd className="font-semibold">{t(`logistics.rate_type.${rate.rate_type}`, rate.rate_type)}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.provider")}</dt><dd className="font-semibold">{rate.supplier?.name ?? "—"}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.route")}</dt><dd className="font-semibold">{rate.origin_node?.name ?? "*"} → {rate.destination_node?.name ?? "*"}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.mode")}</dt><dd className="font-semibold">{rate.transport_mode?.name ?? t("logistics.rates.all_modes")}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.equipment_type", "Container / equipment type")}</dt><dd className="font-semibold">{rate.equipment_type_id ? (refsQuery.data?.equipment_types.find((item) => item.id === rate.equipment_type_id)?.name ?? `#${rate.equipment_type_id}`) : t("logistics.rates.any_equipment", "Any / not container-specific")}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.currency")}</dt><dd className="font-semibold">{rate.currency}</dd></div></dl></CardContent></Card>
    {versions.map((version) => <Card key={version.id}><CardHeader><CardTitle>{t("logistics.fields.version")} {version.version} <Badge variant={version.status === "active" ? "default" : "secondary"}>{t(`logistics.status.${version.status}`)}</Badge></CardTitle><CardDescription>{version.effective_date} → {version.expiry_date ?? t("logistics.rates.open_ended")}{version.revision_notes ? ` · ${version.revision_notes}` : ""}</CardDescription></CardHeader><CardContent><div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.rates.lines_caption", undefined, { version: version.version })}</caption><TableHeader><TableRow><TableHead scope="col">{t("logistics.fields.charge_code")}</TableHead><TableHead scope="col">{t("logistics.fields.description")}</TableHead><TableHead scope="col">{t("logistics.fields.basis")}</TableHead>{version.lines.some((line) => line.buy_rate !== undefined) ? <TableHead scope="col">{t("logistics.fields.buy_rate")}</TableHead> : null}<TableHead scope="col">{t("logistics.fields.sell_rate")}</TableHead></TableRow></TableHeader><TableBody>{version.lines.map((line) => <TableRow key={line.id}><TableCell>{line.charge_code?.code ?? line.charge_code_id}</TableCell><TableCell>{line.description}{line.valid_from || line.valid_until ? <div className="text-xs text-muted-foreground">{line.valid_from ?? "…"} → {line.valid_until ?? "…"}</div> : null}{line.min_quantity || line.max_quantity ? <div className="text-xs text-muted-foreground">{t("logistics.rates.tier", "Tier")}: {line.min_quantity ? Number(line.min_quantity) : "0"} – {line.max_quantity ? Number(line.max_quantity) : "∞"}</div> : null}</TableCell><TableCell>{t(`logistics.rate_basis.${line.basis}`)}{line.basis === "percentage" && line.percentage_base ? ` (${line.percentage_base})` : ""}</TableCell>{line.buy_rate !== undefined ? <TableCell>{line.buy_rate}</TableCell> : null}<TableCell>{line.sell_rate}</TableCell></TableRow>)}</TableBody></Table></div></CardContent></Card>)}
    {canRevise && latest ? <Card><CardHeader><CardTitle>{t("logistics.rates.new_revision")}</CardTitle><CardDescription>{t("logistics.rates.new_revision_edit_description", "Change prices, add or remove charge lines, or import lines from a spreadsheet. The revision starts from the newest version and is saved as a draft.")}</CardDescription></CardHeader><CardContent><form onSubmit={submitRevision} className="flex flex-col gap-5"><FieldGroup className="grid md:grid-cols-3"><Field><FieldLabel htmlFor="revision-effective">{t("logistics.fields.effective_date")}</FieldLabel><Input id="revision-effective" name="effective_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></Field><Field><FieldLabel htmlFor="revision-expiry">{t("logistics.fields.expiry_date")}</FieldLabel><Input id="revision-expiry" name="expiry_date" type="date" defaultValue={toDateInput(latest.expiry_date)} /></Field><Field><FieldLabel htmlFor="revision-notes">{t("logistics.fields.revision_notes")}</FieldLabel><Input id="revision-notes" name="revision_notes" required /></Field></FieldGroup>
      <RateLinesEditor lines={lines} onChange={setLines} chargeCodes={refsQuery.data?.charge_codes ?? []} taxRates={refsQuery.data?.tax_rates ?? []} canSeeBuy={canSeeBuy} canAddLines={canSeeBuy} />
      <div className="flex justify-end"><Button type="submit" disabled={revise.isPending || lines.length === 0}>{revise.isPending ? <Spinner data-icon="inline-start" /> : <CopyPlus data-icon="inline-start" aria-hidden="true" />}{t("logistics.actions.create_revision")}</Button></div></form></CardContent></Card> : null}
  </main>;
}
