"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import { nested, text, type Row } from "@/modules/logistics/LogisticsRegisterPage";
import { useTranslation } from "@/store/use-translation";

/** Containers whose latest gate movement is an entry. */
export default function DryPortInsideTab() {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState("");
  const list = useQuery({
    queryKey: ["logistics", "mto", "containers-inside"],
    queryFn: () => logisticsApi.containersInside().then((response) => (response.data.data ?? []) as Row[]),
    refetchOnMount: "always",
  });
  const needle = search.trim().toLowerCase();
  const rows = (list.data ?? []).filter((row) => !needle || [text(row.container_number), nested(row, "node", "name"), text(row.vehicle_plate), nested(row, "job", "job_number")].join(" ").toLowerCase().includes(needle));
  const headings = [
    t("logistics.mto.container", "Container"), t("logistics.mto.place", "Place"), t("logistics.mto.yard", "Yard location"),
    t("logistics.mto.inside_since", "Inside since"), t("logistics.mto.days_inside", "Days"), t("logistics.mto.plate", "Truck plate"), t("logistics.mto.job", "Job"),
  ];

  return (
    <main className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">{t("logistics.mto.dry_port.inside_title", "Containers inside")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t("logistics.mto.dry_port.inside_description", "Every container that has entered a dry port or terminal and not yet left, with its latest movement.")}</p>
      </header>
      <Card>
        <CardHeader><Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t("logistics.mto.search", "Search")} placeholder={t("logistics.mto.search", "Search")} className="min-h-11 max-w-sm" /></CardHeader>
        <CardContent className="overflow-x-auto">
          {list.isLoading ? <Spinner />
            : list.isError ? <p role="alert" className="text-sm text-destructive">{apiError(list.error, t("logistics.mto.load_failed", "Could not load the records. Refresh to try again."))}</p>
            : rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("logistics.mto.empty", "Nothing here yet.")}</p> : (
              <Table>
                <TableHeader><TableRow>{headings.map((heading) => <TableHead key={heading}>{heading}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={text(row.id)}>
                      <TableCell className="font-mono">{text(row.container_number)}</TableCell>
                      <TableCell>{nested(row, "node", "name")}</TableCell>
                      <TableCell>{text(row.yard_location) || "—"}</TableCell>
                      <TableCell>{new Date(text(row.occurred_at)).toLocaleString()}</TableCell>
                      <TableCell>{Math.max(0, Math.floor((Date.now() - new Date(text(row.occurred_at)).getTime()) / 86_400_000))}</TableCell>
                      <TableCell>{text(row.vehicle_plate) || "—"}</TableCell>
                      <TableCell>{nested(row, "job", "job_number") || "—"}</TableCell>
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
