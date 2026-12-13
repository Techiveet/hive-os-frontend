"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertOctagon, ArrowRight, Boxes, CheckCircle2, Clock3, Landmark, PackageCheck, PlaneLanding, PlaneTakeoff, Route, TimerOff, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { useLogisticsOperationsRealtime } from "@/modules/logistics/use-logistics-operations-realtime";
import type { LogisticsOverview } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

interface Metric {
  key: string;
  value: number;
  Icon: LucideIcon;
  href: string;
  danger?: boolean;
}

export default function LogisticsOverviewPage() {
  const { t } = useTranslation();
  const { hasAnyPermission, isLoaded } = usePermissions();
  const canCreate = isLoaded && hasAnyPermission(["create_logistics_jobs", "manage_logistics"]);
  const query = useQuery({
    queryKey: ["logistics", "overview"],
    queryFn: () => logisticsApi.overview().then((response) => response.data.data as LogisticsOverview),
    refetchInterval: 60_000,
  });
  useLogisticsOperationsRealtime(() => { void query.refetch(); });
  const data = query.data;
  const tower = "/dashboard/logistics/control-tower";
  const jobs = "/dashboard/logistics/jobs";

  const attention: Metric[] = data
    ? [
        { key: "delayed_jobs", value: data.delayed_jobs, Icon: TimerOff, href: `${tower}?filter=delayed`, danger: data.delayed_jobs > 0 },
        { key: "arriving_today", value: data.arriving_today, Icon: PlaneLanding, href: `${tower}?filter=arriving_today` },
        { key: "departing_today", value: data.departing_today, Icon: PlaneTakeoff, href: `${tower}?filter=departing_today` },
        { key: "open_exceptions", value: data.open_exceptions, Icon: TriangleAlert, href: "/dashboard/logistics/exceptions", danger: data.open_exceptions > 0 },
        { key: "critical_exceptions", value: data.critical_exceptions, Icon: AlertOctagon, href: "/dashboard/logistics/exceptions?severity=critical", danger: data.critical_exceptions > 0 },
      ]
    : [];
  const counts: Metric[] = data
    ? [
        { key: "total", value: data.total_jobs, Icon: Boxes, href: jobs },
        { key: "draft", value: data.draft_jobs, Icon: Clock3, href: `${jobs}?status=draft` },
        { key: "active", value: data.active_jobs, Icon: Route, href: tower },
        { key: "customs_clearance", value: data.customs_clearance_jobs, Icon: Landmark, href: `${tower}?status=customs_clearance` },
        { key: "ready_for_delivery", value: data.ready_for_delivery_jobs, Icon: PackageCheck, href: `${tower}?status=ready_for_delivery` },
        { key: "delivered", value: data.delivered_jobs, Icon: CheckCircle2, href: `${tower}?status=delivered` },
      ]
    : [];

  const card = ({ key, value, Icon, href, danger }: Metric, group: string) => (
    <Link
      key={key}
      href={href}
      className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon aria-hidden="true" className={`h-5 w-5 ${danger ? "text-red-700 dark:text-red-300" : "text-teal-700 dark:text-teal-300"}`} />
      <p className="mt-5 text-3xl font-black tabular-nums">{value}</p>
      <h3 className="mt-1 text-sm font-medium text-muted-foreground">{t(`logistics.overview.${group}.${key}`)}</h3>
    </Link>
  );

  return (
    <main className="space-y-6" data-tour="logistics-overview">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">{t("logistics.eyebrow", "Forwarding control desk")}</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">{t("logistics.overview.title", "Logistics overview")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("logistics.overview.subtitle", "One operational record for every customer movement, from origin to destination.")}</p>
          {query.dataUpdatedAt ? <p className="mt-1 text-xs text-muted-foreground">{t("logistics.overview.updated")} {new Date(query.dataUpdatedAt).toLocaleTimeString()}</p> : null}
        </div>
        {canCreate ? (
          <Button asChild className="min-h-11 bg-teal-700 text-white hover:bg-teal-800">
            <Link href="/dashboard/logistics/jobs/create">{t("logistics.actions.new_job", "New forwarding job")}<ArrowRight aria-hidden="true" /></Link>
          </Button>
        ) : null}
      </header>
      {query.isLoading ? (
        <p role="status">{t("logistics.loading", "Loading logistics operations…")}</p>
      ) : query.isError ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4">{t("logistics.errors.overview", "Logistics metrics could not be loaded.")}</p>
      ) : data ? (
        <>
          <section aria-labelledby="logistics-attention" className="space-y-3">
            <h2 id="logistics-attention" className="text-lg font-bold">{t("logistics.overview.attention_title")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{attention.map((metric) => card(metric, "attention"))}</div>
          </section>
          <section aria-labelledby="logistics-kpis" className="space-y-3">
            <h2 id="logistics-kpis" className="text-lg font-bold">{t("logistics.overview.kpis", "Job counts")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">{counts.map((metric) => card(metric, "counts"))}</div>
          </section>
          <section aria-labelledby="recent-logistics-jobs" className="rounded-2xl border border-border/70 bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id="recent-logistics-jobs" className="text-lg font-bold">{t("logistics.overview.recent", "Recent forwarding jobs")}</h2>
              <Link className="min-h-11 content-center text-sm font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300" href={jobs}>{t("logistics.actions.view_all", "View all jobs")}</Link>
            </div>
            {data.recent_jobs.length === 0 ? (
              <p className="mt-5 rounded-xl bg-muted/50 p-5 text-sm text-muted-foreground">{t("logistics.empty.no_jobs", "No forwarding jobs yet. Create the first job to begin planning its route.")}</p>
            ) : (
              <ul className="mt-4 divide-y divide-border/60">
                {data.recent_jobs.map((job) => (
                  <li key={job.id}>
                    <Link href={`/dashboard/logistics/jobs/${job.id}`} className="flex min-h-14 items-center justify-between gap-4 rounded-lg px-2 py-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span><span className="font-mono text-sm font-bold">{job.job_number}</span><span className="ml-3 text-sm text-muted-foreground">{job.customer?.name}</span></span>
                      <span className="rounded-full bg-teal-950 px-3 py-1 text-xs font-semibold text-teal-50">{t(`logistics.status.${job.status}`, job.status.replaceAll("_", " "))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}
