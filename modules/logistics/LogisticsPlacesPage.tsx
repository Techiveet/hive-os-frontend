"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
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
import { apiError } from "@/modules/logistics/constants";
import type { TransportNode } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const NODE_TYPES = ["port", "airport", "rail_terminal", "road_terminal", "inland_depot", "dry_port", "border_post", "warehouse", "city", "other"] as const;

/**
 * Places: the ports, airports, terminals, depots, warehouses and cities that quotations, bookings, jobs and rate
 * sheets use as origin and destination. Places are deactivated rather than deleted so past shipments keep their route.
 */
export default function LogisticsPlacesPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const canManage = hasAnyPermission(["manage_logistics_master_data", "manage_logistics"]);
  const [editing, setEditing] = React.useState<TransportNode | "new" | null>(null);
  const [error, setError] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const query = useQuery({ queryKey: ["logistics", "places"], queryFn: () => logisticsApi.transportNodes({ per_page: 100 }).then((response) => response.data) });
  const places = (query.data?.data ?? []) as TransportNode[];
  const typeLabel = (type: string) => t(`logistics.places.type.${type}`, type.replaceAll("_", " "));

  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["logistics", "places"] }),
      // Every origin / destination picker reads these lists, so they must show the new place straight away.
      cache.invalidateQueries({ queryKey: ["logistics", "references"] }),
      cache.invalidateQueries({ queryKey: ["logistics", "picker"] }),
    ]);
  };
  const onError = (value: unknown) => setError(apiError(value, t("logistics.errors.save", "The change could not be saved.")));
  const save = useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: Record<string, unknown> }) => (id ? logisticsApi.updateTransportNode(id, payload) : logisticsApi.createTransportNode(payload)),
    onSuccess: async (_data, variables) => { setError(""); setEditing(null); await refresh(); toast.success(variables.id ? t("logistics.places.updated", "Place updated.") : t("logistics.places.created", "Place created.")); },
    onError,
  });
  const toggle = useMutation({
    mutationFn: (place: TransportNode) => logisticsApi.updateTransportNode(place.id, { code: place.code, name: place.name, node_type: place.node_type, is_active: !place.is_active }),
    onSuccess: async () => { setError(""); await refresh(); },
    onError,
  });

  const visible = places.filter((place) => {
    const needle = search.trim().toLowerCase();
    const matches = !needle || [place.code, place.name, place.un_locode, place.iata_code, place.country_code].some((value) => String(value ?? "").toLowerCase().includes(needle));
    return matches && (!typeFilter || place.node_type === typeFilter);
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget);
    const text = (name: string) => (String(data.get(name) ?? "").trim() || null);
    const current = editing && editing !== "new" ? editing : null;
    save.mutate({
      id: current?.id,
      payload: {
        code: text("code"), name: text("name"), node_type: text("node_type"), country_code: text("country_code"), un_locode: text("un_locode"),
        iata_code: text("iata_code"), icao_code: text("icao_code"), operator_code: text("operator_code"), timezone: text("timezone"),
        latitude: text("latitude"), longitude: text("longitude"), address: text("address"), is_active: data.get("is_active") === "on",
      },
    });
  };

  const current = editing && editing !== "new" ? editing : null;
  return <main className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t("logistics.eyebrow")}</p><h1 className="text-3xl font-black tracking-tight">{t("logistics.places.title", "Places")}</h1><p className="max-w-3xl text-sm text-muted-foreground">{t("logistics.places.subtitle", "Ports, airports, terminals, depots, warehouses and cities used as the origin and destination of quotations, bookings, jobs and rate sheets.")}</p></div>
      {canManage ? <Button type="button" onClick={() => { setError(""); setEditing(editing ? null : "new"); }}><Plus data-icon="inline-start" aria-hidden="true" />{editing ? t("common.cancel") : t("logistics.places.new", "New place")}</Button> : null}
    </header>
    {error ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.validation_title")}</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}

    {editing ? <Card><CardHeader><CardTitle>{current ? t("logistics.places.edit", "Edit place") : t("logistics.places.new", "New place")}</CardTitle><CardDescription>{t("logistics.places.form_description", "Only the code, name and type are required. Add the UN/LOCODE or IATA code when you have it, so integrations and documents can match the place.")}</CardDescription></CardHeader><CardContent>
      <form key={current?.id ?? "new"} onSubmit={submit} className="flex flex-col gap-5">
        <FieldGroup className="grid md:grid-cols-2 xl:grid-cols-3">
          <Field><FieldLabel htmlFor="place-code">{t("logistics.places.code", "Code")}</FieldLabel><Input id="place-code" name="code" required maxLength={40} defaultValue={current?.code ?? ""} className="uppercase" /><FieldDescription>{t("logistics.places.code_hint", "Your own short, unique reference, for example ETADD.")}</FieldDescription></Field>
          <Field><FieldLabel htmlFor="place-name">{t("logistics.fields.name")}</FieldLabel><Input id="place-name" name="name" required maxLength={160} defaultValue={current?.name ?? ""} /></Field>
          <Field><FieldLabel htmlFor="place-type">{t("logistics.places.type_label", "Type")}</FieldLabel><NativeSelect id="place-type" name="node_type" required defaultValue={current?.node_type ?? "port"}>{NODE_TYPES.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}</NativeSelect></Field>
          <Field><FieldLabel htmlFor="place-country">{t("logistics.places.country", "Country code")}</FieldLabel><Input id="place-country" name="country_code" maxLength={2} minLength={2} defaultValue={current?.country_code ?? ""} className="uppercase" /><FieldDescription>{t("logistics.places.country_hint", "Two letters, for example ET.")}</FieldDescription></Field>
          <Field><FieldLabel htmlFor="place-locode">{t("logistics.places.un_locode", "UN/LOCODE")}</FieldLabel><Input id="place-locode" name="un_locode" maxLength={5} minLength={5} defaultValue={current?.un_locode ?? ""} className="uppercase" /><FieldDescription>{t("logistics.places.un_locode_hint", "Five characters, for example ETADD.")}</FieldDescription></Field>
          <Field><FieldLabel htmlFor="place-iata">{t("logistics.places.iata", "IATA code")}</FieldLabel><Input id="place-iata" name="iata_code" maxLength={3} minLength={3} defaultValue={current?.iata_code ?? ""} className="uppercase" /></Field>
          <Field><FieldLabel htmlFor="place-icao">{t("logistics.places.icao", "ICAO code")}</FieldLabel><Input id="place-icao" name="icao_code" maxLength={4} minLength={4} defaultValue={current?.icao_code ?? ""} className="uppercase" /></Field>
          <Field><FieldLabel htmlFor="place-operator">{t("logistics.places.operator", "Operator code")}</FieldLabel><Input id="place-operator" name="operator_code" maxLength={40} defaultValue={current?.operator_code ?? ""} /></Field>
          <Field><FieldLabel htmlFor="place-timezone">{t("logistics.places.timezone", "Time zone")}</FieldLabel><Input id="place-timezone" name="timezone" placeholder="Africa/Addis_Ababa" defaultValue={current?.timezone ?? ""} /></Field>
          <Field><FieldLabel htmlFor="place-lat">{t("logistics.places.latitude", "Latitude")}</FieldLabel><Input id="place-lat" name="latitude" type="number" step="any" min={-90} max={90} defaultValue={current?.latitude ?? ""} /></Field>
          <Field><FieldLabel htmlFor="place-lng">{t("logistics.places.longitude", "Longitude")}</FieldLabel><Input id="place-lng" name="longitude" type="number" step="any" min={-180} max={180} defaultValue={current?.longitude ?? ""} /></Field>
          <Field className="md:col-span-2 xl:col-span-3"><FieldLabel htmlFor="place-address">{t("logistics.places.address", "Address")}</FieldLabel><Input id="place-address" name="address" maxLength={2000} defaultValue={current?.address ?? ""} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={current ? current.is_active : true} />{t("logistics.places.active_checkbox", "Active (available in origin and destination lists)")}</label>
        </FieldGroup>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditing(null)}>{t("common.cancel")}</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? <Spinner data-icon="inline-start" /> : <Plus data-icon="inline-start" aria-hidden="true" />}{current ? t("logistics.places.save", "Save place") : t("logistics.places.create", "Create place")}</Button></div>
      </form></CardContent></Card> : null}

    <Card><CardHeader><CardTitle>{t("logistics.places.directory", "Place directory")}</CardTitle><CardDescription>{t("logistics.places.directory_description", "Deactivate a place instead of deleting it, so shipments that already use it keep their route.")}</CardDescription></CardHeader><CardContent className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <Input type="search" aria-label={t("logistics.places.search", "Search places")} placeholder={t("logistics.places.search", "Search places")} value={search} onChange={(event) => setSearch(event.target.value)} />
        <NativeSelect aria-label={t("logistics.places.type_label", "Type")} value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="">{t("logistics.places.all_types", "All types")}</option>{NODE_TYPES.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}</NativeSelect>
      </div>
      {query.isLoading ? <div className="flex items-center gap-2" role="status"><Spinner />{t("logistics.loading")}</div>
        : query.isError ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.places.load_error", "Places could not be loaded.")}</AlertDescription></Alert>
        : visible.length === 0 ? <Empty><EmptyHeader><EmptyTitle>{places.length === 0 ? t("logistics.places.empty_title", "No places yet") : t("logistics.places.no_match", "No place matches your search")}</EmptyTitle><EmptyDescription>{places.length === 0 ? t("logistics.places.empty_description", "Create your first port, airport, terminal or city, then pick it as an origin or destination.") : t("logistics.places.no_match_description", "Try a different search or type.")}</EmptyDescription></EmptyHeader></Empty>
        : <div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.places.title", "Places")}</caption><TableHeader><TableRow><TableHead scope="col">{t("logistics.places.code", "Code")}</TableHead><TableHead scope="col">{t("logistics.fields.name")}</TableHead><TableHead scope="col">{t("logistics.places.type_label", "Type")}</TableHead><TableHead scope="col">{t("logistics.places.country", "Country code")}</TableHead><TableHead scope="col">{t("logistics.places.identifiers", "Identifiers")}</TableHead><TableHead scope="col">{t("logistics.places.status", "Status")}</TableHead>{canManage ? <TableHead scope="col"><span className="sr-only">{t("logistics.margin_rules.actions", "Actions")}</span></TableHead> : null}</TableRow></TableHeader><TableBody>
          {visible.map((place) => <TableRow key={place.id}>
            <TableCell className="font-mono font-medium">{place.code}</TableCell>
            <TableCell>{place.name}{place.address ? <div className="text-xs text-muted-foreground">{place.address}</div> : null}</TableCell>
            <TableCell>{typeLabel(place.node_type)}</TableCell>
            <TableCell>{place.country_code ?? "—"}</TableCell>
            <TableCell className="text-xs text-muted-foreground">{[place.un_locode, place.iata_code, place.icao_code].filter(Boolean).join(" · ") || "—"}</TableCell>
            <TableCell><Badge variant={place.is_active ? "default" : "secondary"}>{place.is_active ? t("logistics.margin_rules.active", "Active") : t("logistics.margin_rules.inactive", "Inactive")}</Badge></TableCell>
            {canManage ? <TableCell><div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => { setError(""); setEditing(place); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Pencil data-icon="inline-start" aria-hidden="true" />{t("logistics.places.edit_short", "Edit")}</Button><Button type="button" variant="outline" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(place)}>{place.is_active ? t("logistics.margin_rules.deactivate", "Deactivate") : t("logistics.margin_rules.activate", "Activate")}</Button></div></TableCell> : null}
          </TableRow>)}</TableBody></Table></div>}
    </CardContent></Card>
  </main>;
}
