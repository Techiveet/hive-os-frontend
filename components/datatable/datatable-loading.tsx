// frontend/components/datatable/datatable-loading.tsx
import React from "react";

export default function DataTableLoading({
  titleWidth = "w-40",
  descWidth = "w-64",
  rows = 8,
  cols = 6,
}: {
  titleWidth?: string;
  descWidth?: string;
  rows?: number;
  cols?: number;
}) {
  return (
    <div role="status" className="min-w-0 w-full">
      <span className="sr-only">Loading table</span>
      <div aria-hidden="true" className="overflow-hidden rounded-2xl border bg-card shadow-sm motion-safe:animate-pulse">
        <div className="p-4 border-b">
          <div className={`h-6 max-w-full ${titleWidth} bg-muted rounded`} />
          <div className={`mt-2 h-4 max-w-full ${descWidth} bg-muted rounded`} />
        </div>
        <div className="p-4 border-b border-border/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="h-11 min-w-0 grow basis-40 max-w-sm bg-muted rounded-xl" />
            <div className="flex items-center gap-2">
              <div className="size-11 bg-muted rounded-xl" />
              <div className="size-11 bg-muted rounded-xl" />
            </div>
          </div>
        </div>
        <div className="h-11 bg-muted border-b" />
        <div className="max-h-[65dvh] overflow-hidden divide-y divide-border/60">
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="px-4 py-4 grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {Array.from({ length: cols }).map((_, c) => (
                <div key={c} className="h-4 bg-muted/60 rounded w-full" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
