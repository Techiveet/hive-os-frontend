"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { factoryApi, useFactory, type FloorOrder } from "./api";
import { Choose, failed, Field, num, orderStates, Panel, StateBadge } from "./parts";
import { ReportForm } from "./report-form";
import { Steps } from "./steps";

/** Kept on the phone or tablet beside the machine, so the worker chooses the machine once. */
const remembered = () => { try { return window.localStorage.getItem("factory-line") ?? ""; } catch { return ""; } };

export default function FloorPage() {
  const options = useFactory();
  const [line, setLine] = useState(() => (typeof window === "undefined" ? "" : remembered()));
  const [repair, setRepair] = useState(false);
  const may = usePermissions().hasAnyPermission(["record_production_runs", "manage_production_orders", "manage_production"]);
  const stops = usePermissions().hasAnyPermission(["record_production_downtime", "manage_production"]);
  const orders = useQuery({ queryKey: ["factory", "floor", line], queryFn: () => factoryApi.floor(Number(line) || undefined), refetchInterval: 30_000 });
  const choose = (value: string) => { setLine(value); setRepair(false); try { window.localStorage.setItem("factory-line", value); } catch { /* only a convenience */ } };

  return (
    <ProductionShell title="Shop floor" description="For the people at the machines: what to work on now, start and stop, and count what was made.">
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1"><Choose label="Your work centre" value={line} onChange={choose} empty="All work centres" options={options.data?.lines.map((row) => [row.id, row.name]) ?? []} /></div>
          {line && stops ? <Button variant="outline" onClick={() => setRepair(!repair)}>Machine needs repair</Button> : null}
        </div>
        {repair && line ? <RepairForm line={Number(line)} onDone={() => setRepair(false)} /> : null}
        {orders.isError ? <p role="alert">{getErrorMessage(orders.error, "The work could not be loaded.")}</p> : !orders.data ? <p role="status">Loading the work…</p> : orders.data.length === 0 ? <Panel><p className="py-6 text-center text-muted-foreground">Nothing to work on here. Released orders appear by themselves.</p></Panel> : orders.data.map((order) => <Work key={order.id} order={order} may={may} />)}
      </div>
    </ProductionShell>
  );
}

function Work({ order, may }: { order: FloorOrder; may: boolean }) {
  const [counting, setCounting] = useState(false);
  const done = order.planned_quantity > 0 ? Math.min(100, (order.made / order.planned_quantity) * 100) : 0;
  return (
    <Panel title={order.good} about={`${order.order_number}, lot ${order.batch_number}`} action={<StateBadge value={order.priority === "urgent" ? "rejected" : order.status} names={order.priority === "urgent" ? { rejected: "Urgent" } : orderStates} />}>
      <div>
        <p className="text-2xl font-semibold tabular-nums">{num(order.made)} <span className="text-base font-normal text-muted-foreground">of {num(order.planned_quantity)} {order.uom}{order.rejected > 0 ? `, ${num(order.rejected)} rejected` : ""}</span></p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Made of planned" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done)}><div className="h-full bg-primary" style={{ width: `${done}%` }} /></div>
      </div>
      {order.materials_open.length > 0 ? <p className="text-sm"><span className="font-medium">Still to come from the store:</span> {order.materials_open.map((row) => `${row.name} ${num(row.quantity)} ${row.unit}`).join(", ")}</p> : null}
      <Steps order={order.id} unit={order.uom} planned={order.planned_quantity} steps={order.steps} works={may} />
      {may ? counting ? <div className="rounded-lg border p-4"><ReportForm order={order.id} unit={order.uom} others={[]} canFinish={false} onDone={() => setCounting(false)} /></div> : <Button className="h-12 w-full" onClick={() => setCounting(true)}>Count what was made</Button> : null}
    </Panel>
  );
}

function RepairForm({ line, onDone }: { line: number; onDone: () => void }) {
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("high");
  const send = useMutation({ mutationFn: () => factoryApi.repair(line, { subject, description: description || null, priority }), onSuccess: (made) => { toast.success(`Repair request ${made.number} is with maintenance.`); onDone(); }, onError: failed("The request could not be sent.") });
  return (
    <Panel title="Ask for a repair" about="The request goes to the maintenance module with the machine on it.">
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); send.mutate(); }}>
        <Field label="What is wrong"><Input required maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></Field>
        <Field label="More about it"><Textarea rows={2} maxLength={4000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
        <Choose label="How bad" value={priority} onChange={setPriority} options={[["normal", "It still runs"], ["high", "It runs badly"], ["critical", "It stands still"]]} />
        <div className="flex gap-3"><Button className="h-12" disabled={send.isPending}>Send</Button><Button type="button" className="h-12" variant="outline" onClick={onDone}>Back</Button></div>
      </form>
    </Panel>
  );
}
