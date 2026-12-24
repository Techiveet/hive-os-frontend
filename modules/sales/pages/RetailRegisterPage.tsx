"use client";

import { useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { cn } from "@/lib/utils";
import { pos, type SyncAnswer } from "../pos/api";
import { kept, noConnection, useOnline, useSending } from "../pos/offline";
import { Problem } from "../pos/parts";
import { Receipts } from "../pos/receipts";
import { Sell } from "../pos/sell";
import { Setup } from "../pos/setup";
import { OpenShift, Shifts } from "../pos/shifts";

const views = { sell: "Sell", receipts: "Receipts", shifts: "Shift and cash", setup: "Tills" } as const;
type View = keyof typeof views;

export default function RetailRegisterPage() {
  const router = useRouter(), client = useQueryClient(), online = useOnline();
  const asked = useSearchParams().get("view") as View | null, view: View = asked && asked in views ? asked : "sell";
  const options = useQuery({
    queryKey: ["pos", getWorkspaceScopeKey(), "options"], retry: 1, networkMode: "always",
    queryFn: async () => {
      try { const fresh = await pos.options(); kept.write({ options: fresh }); return fresh; } catch (failure) { const old = kept.read()?.options; if (noConnection(failure) && old?.shift) return old; throw failure; }
    },
  });
  const sent = useCallback((answers: SyncAnswer[]) => {
    const booked = answers.filter((one) => one.status === "booked").length, waiting = answers.filter((one) => one.status === "waiting").length;
    if (booked) toast.success(`${booked} offline sale(s) sent.`);
    if (waiting) toast.warning(`${waiting} offline sale(s) need a manager. See Shift and cash.`, { duration: 12_000 });
    void client.invalidateQueries({ queryKey: ["pos"] });
  }, [client]);
  const queue = useSending(sent);
  const data = options.data;

  return (
    <main className="mx-auto w-full max-w-[110rem] space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Point of sale</h1>{data?.shift ? <p className="text-sm text-muted-foreground">{data.shift.register.name}, {data.cashier.name}</p> : null}</div>
        {data ? <nav aria-label="Point of sale" className="flex max-w-full gap-1 overflow-x-auto rounded-lg border bg-card p-1">{(Object.entries(views) as [View, string][]).filter(([key]) => key !== "setup" || data.can_manage).map(([key, name]) => <button key={key} type="button" aria-current={view === key ? "page" : undefined} className={cn("min-h-11 shrink-0 rounded-md px-4 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary", view === key && "bg-primary text-primary-foreground hover:bg-primary")} onClick={() => router.push(`/dashboard/sales/register${key === "sell" ? "" : `?view=${key}`}`)}>{name}{key === "shifts" && data.waiting ? ` (${data.waiting})` : ""}</button>)}</nav> : null}
      </header>
      {!online || queue.waiting ? <p role="status" className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted px-4 py-2 text-sm"><WifiOff className="size-4" aria-hidden="true" /><span className="flex-1">{online ? "" : "No connection. You can go on selling for cash, card, Telebirr and bank. "}{queue.waiting ? `${queue.waiting} sale(s) wait on this device.` : ""}</span>{online && queue.waiting ? <Button size="sm" variant="outline" className="h-11" onClick={() => void queue.go()}>Send now</Button> : null}</p> : null}
      <Problem>{queue.problem}</Problem>
      {options.isPending ? <p role="status">Opening the till…</p> : null}
      {options.isError ? <Problem>{noConnection(options.error) ? "There is no connection, and this device has no open shift to go on with." : getErrorMessage(options.error, "The till could not be opened.")} <Button variant="outline" className="ml-2 h-11" onClick={() => void options.refetch()}>Try again</Button></Problem> : null}
      {data ? view === "receipts" ? <Receipts shift={data.shift} canApprove={data.can_approve} />
        : view === "shifts" ? <Shifts options={data} />
          : view === "setup" && data.can_manage ? <Setup options={data} />
            : data.shift ? <Sell key={data.shift.id} options={data} shift={data.shift} />
              : data.registers.some((one) => one.is_active) ? <OpenShift options={data} />
                : data.can_manage ? <Setup options={data} /> : <p>No till is set up yet. Ask a manager to add one.</p> : null}
    </main>
  );
}
