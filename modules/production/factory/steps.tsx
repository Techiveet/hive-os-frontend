"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { factoryApi, type OrderStep } from "./api";
import { Amount, failed, num, StateBadge } from "./parts";

const states = { waiting: "Waiting", running: "Running", paused: "Stopped", done: "Finished" };

/** The job cards of an order. The buttons are made for a thumb: this is what an operator uses at the machine. */
export function Steps({ order, unit, planned, steps, works }: { order: number; unit: string; planned: number; steps: OrderStep[]; works: boolean }) {
  const client = useQueryClient();
  const [closing, setClosing] = useState<number | null>(null);
  const [counts, setCounts] = useState({ good_quantity: "", reject_quantity: "", minutes: "" });
  const act = useMutation({
    mutationFn: ({ step, action, body }: { step: number; action: "start" | "pause" | "finish"; body?: object }) => factoryApi.orderAct(order, `steps/${step}/${action}`, body),
    onSuccess: () => { setClosing(null); setCounts({ good_quantity: "", reject_quantity: "", minutes: "" }); void client.invalidateQueries({ queryKey: ["factory"] }); },
    onError: failed("The step could not be changed."),
  });
  const body = Object.fromEntries(Object.entries(counts).filter(([, value]) => value !== "").map(([name, value]) => [name, Number(value)]));
  return (
    <ol className="space-y-3">
      {steps.map((step) => (
        <li key={step.id} className="space-y-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><p className="font-medium">{step.name}</p><p className="text-sm text-muted-foreground">{[step.line?.name, `${num(step.actual_minutes, 0)} of ${num(step.setup_minutes + step.run_minutes_per_unit * planned, 0)} min`, step.good_quantity > 0 ? `${num(step.good_quantity)} ${unit} good` : null, step.reject_quantity > 0 ? `${num(step.reject_quantity)} rejected` : null, step.operator?.name].filter(Boolean).join(", ")}</p></div>
            <StateBadge value={step.status} names={states} />
          </div>
          {step.instructions && step.status !== "done" ? <p className="max-w-prose whitespace-pre-line text-sm">{step.instructions}</p> : null}
          {works && step.status !== "done" ? closing === step.id ? (
            <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); act.mutate({ step: step.id, action: "finish", body }); }}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Amount label={`Good (${unit})`} value={counts.good_quantity} onChange={(good_quantity) => setCounts((now) => ({ ...now, good_quantity }))} /><Amount label="Rejected" value={counts.reject_quantity} onChange={(reject_quantity) => setCounts((now) => ({ ...now, reject_quantity }))} /><Amount label="Minutes in all" hint="Empty: as measured" value={counts.minutes} onChange={(minutes) => setCounts((now) => ({ ...now, minutes }))} /></div>
              <div className="flex flex-wrap gap-2"><Button className="h-12" disabled={act.isPending}>Finish step</Button><Button type="button" className="h-12" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ step: step.id, action: "pause", body })}>Save, continue later</Button><Button type="button" className="h-12" variant="ghost" onClick={() => setClosing(null)}>Back</Button></div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {step.status === "running" ? <Button className="h-12" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ step: step.id, action: "pause" })}><Pause aria-hidden="true" />Stop</Button> : <Button className="h-12" disabled={act.isPending} onClick={() => act.mutate({ step: step.id, action: "start" })}><Play aria-hidden="true" />{step.status === "paused" ? "Continue" : "Start"}</Button>}
              <Button className="h-12" variant="outline" disabled={act.isPending} onClick={() => setClosing(step.id)}><Square aria-hidden="true" />Count and finish</Button>
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
