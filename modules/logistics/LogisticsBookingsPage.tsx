"use client";

import Link from "next/link";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Plus, Search } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { BOOKING_STATUSES } from "@/modules/logistics/constants";
import { LogisticsPagination } from "@/modules/logistics/LogisticsPagination";
import type { Booking } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

export default function LogisticsBookingsPage() {
  const { t } = useTranslation();
  const { hasAnyPermission } = usePermissions();
  const canCreate = hasAnyPermission(["create_logistics_bookings", "manage_logistics"]);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [page, setPage] = React.useState(1);
  const query = useQuery({ queryKey: ["logistics", "bookings", search, status, page], queryFn: () => logisticsApi.bookings({ search: search || undefined, status: status || undefined, page }).then((response) => response.data) });
  const bookings = (query.data?.data ?? []) as Booking[];
  const meta = query.data?.meta as { current_page?: number; last_page?: number; total?: number } | undefined;
  const fmt = (value?: string | null) => (value ? new Date(value).toLocaleString() : "—");

  return <main className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t("logistics.eyebrow")}</p><h1 className="text-3xl font-black tracking-tight">{t("logistics.bookings.title")}</h1><p className="text-sm text-muted-foreground">{t("logistics.bookings.subtitle")}</p></div>
      {canCreate ? <Button asChild><Link href="/dashboard/logistics/bookings/create"><Plus data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.new_booking", "New booking")}</Link></Button> : null}
    </header>
    <Card><CardHeader><CardTitle>{t("logistics.bookings.directory")}</CardTitle><CardDescription>{t("logistics.bookings.directory_description")}</CardDescription></CardHeader><CardContent className="flex flex-col gap-4">
      <FieldGroup className="grid md:grid-cols-[minmax(16rem,1fr)_14rem]">
        <Field><FieldLabel htmlFor="bookings-search">{t("logistics.fields.search")}</FieldLabel><div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 size-5 text-muted-foreground" aria-hidden="true" /><Input id="bookings-search" value={search} placeholder={t("logistics.bookings.search_placeholder", "Booking no., carrier reference or job")} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="pl-10" /></div></Field>
        <Field><FieldLabel htmlFor="bookings-status">{t("logistics.fields.status")}</FieldLabel><NativeSelect id="bookings-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">{t("logistics.status.all")}</option>{BOOKING_STATUSES.map((value) => <option key={value} value={value}>{t(`logistics.status.${value}`)}</option>)}</NativeSelect></Field>
      </FieldGroup>
      {query.isLoading ? <div className="flex items-center gap-2" role="status"><Spinner />{t("logistics.loading")}</div>
        : query.isError ? <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.bookings")}</AlertDescription></Alert>
        : bookings.length === 0 ? <Empty><EmptyHeader><EmptyMedia variant="icon"><CalendarCheck aria-hidden="true" /></EmptyMedia><EmptyTitle>{t("logistics.empty.bookings_title")}</EmptyTitle><EmptyDescription>{t("logistics.empty.bookings_description")}</EmptyDescription></EmptyHeader></Empty>
        : <div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.bookings.caption")}</caption><TableHeader><TableRow>
          <TableHead scope="col">{t("logistics.fields.booking")}</TableHead><TableHead scope="col">{t("logistics.fields.carrier_reference", "Carrier ref.")}</TableHead><TableHead scope="col">{t("logistics.fields.customer")}</TableHead><TableHead scope="col">{t("logistics.fields.provider")}</TableHead><TableHead scope="col">{t("logistics.fields.route")}</TableHead><TableHead scope="col">{t("logistics.fields.cargo_cutoff", "Cargo cut-off")}</TableHead><TableHead scope="col">{t("logistics.fields.documentation_cutoff", "Docs cut-off")}</TableHead><TableHead scope="col">{t("logistics.fields.status")}</TableHead></TableRow></TableHeader><TableBody>
          {bookings.map((booking) => <TableRow key={booking.id}>
            <TableCell><Button variant="link" asChild className="px-0"><Link href={`/dashboard/logistics/bookings/${booking.id}`}>{booking.booking_number}</Link></Button>{booking.forwarding_job ? <div className="text-xs text-muted-foreground">{booking.forwarding_job.job_number}</div> : null}</TableCell>
            <TableCell className="font-mono text-sm">{booking.carrier_booking_reference ?? "—"}</TableCell>
            <TableCell>{booking.customer?.name ?? "—"}</TableCell><TableCell>{booking.provider?.name ?? "—"}</TableCell>
            <TableCell>{booking.origin_node?.code ?? "—"} → {booking.destination_node?.code ?? "—"}</TableCell>
            <TableCell>{fmt(booking.cargo_cutoff_at)}</TableCell><TableCell>{fmt(booking.documentation_cutoff_at)}</TableCell>
            <TableCell><Badge variant={booking.status === "confirmed" ? "default" : "secondary"}>{t(`logistics.status.${booking.status}`)}</Badge></TableCell></TableRow>)}</TableBody></Table></div>}
      <LogisticsPagination meta={meta} page={page} onPage={setPage} busy={query.isFetching} label={t("logistics.bookings.pagination", "Bookings pagination")} />
    </CardContent></Card>
  </main>;
}
