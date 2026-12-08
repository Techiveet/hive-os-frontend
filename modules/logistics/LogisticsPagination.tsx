"use client";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/store/use-translation";

export interface PaginationMeta { current_page?: number; last_page?: number; total?: number }

/** Shared pager for list screens. The API returns 20 rows per page, so without this older records are unreachable. */
export function LogisticsPagination({ meta, page, onPage, busy, label }: { meta?: PaginationMeta; page: number; onPage: (page: number) => void; busy?: boolean; label: string }) {
  const { t } = useTranslation();
  const current = meta?.current_page ?? page;
  const last = meta?.last_page ?? 1;
  if (last <= 1 && current <= 1) return null;
  return <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
    <p className="text-sm text-muted-foreground">{t("logistics.jobs.page", "Page")} {current} {t("logistics.jobs.of", "of")} {last}{meta?.total !== undefined ? ` · ${meta.total} ${t("logistics.jobs.records", "records")}` : ""}</p>
    <div className="flex gap-2">
      <Button type="button" variant="outline" disabled={current <= 1 || busy} onClick={() => onPage(Math.max(1, current - 1))}>{t("common.previous", "Previous")}</Button>
      <Button type="button" variant="outline" disabled={current >= last || busy} onClick={() => onPage(Math.min(last, current + 1))}>{t("common.next", "Next")}</Button>
    </div>
  </nav>;
}
