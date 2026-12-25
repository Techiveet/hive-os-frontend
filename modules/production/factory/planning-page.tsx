"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { factoryApi, useFactory, type FactoryGood, type RosterEntry } from "./api";
import { Amount, Choose, day, failed, Field, GoodPicker, num, Panel } from "./parts";

const later = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return date.toLocaleDateString("en-CA"); };

export default function PlanningPage() {
  const plans = usePermissions().hasAnyPermission(["manage_production_orders", "manage_production"]);
  return (
    <ProductionShell title="Planning" description="What to make, what to buy and when, from sales orders, the forecast and what is in the store.">
      <Tabs defaultValue="plan" className="space-y-4">
        <div className="overflow-x-auto"><TabsList className="h-auto"><TabsTrigger className="min-h-11" value="plan">Make and buy</TabsTrigger><TabsTrigger className="min-h-11" value="capacity">Load of work centres</TabsTrigger><TabsTrigger className="min-h-11" value="forecast">Forecast</TabsTrigger><TabsTrigger className="min-h-11" value="roster">Who works when</TabsTrigger></TabsList></div>
        <TabsContent value="plan"><PlanTab plans={plans} /></TabsContent>
        <TabsContent value="capacity"><CapacityTab /></TabsContent>
        <TabsContent value="forecast"><ForecastTab plans={plans} /></TabsContent>
        <TabsContent value="roster"><RosterTab plans={plans} /></TabsContent>
      </Tabs>
    </ProductionShell>
  );
}

function PlanTab({ plans }: { plans: boolean }) {
  const client = useQueryClient();
  const [until, setUntil] = useState(later(30));
  const [chosen, setChosen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const list = useQuery({ queryKey: ["factory", "plans"], queryFn: factoryApi.plans });
  const id = chosen ?? list.data?.[0]?.id ?? null;
  const query = useQuery({ queryKey: ["factory", "plan", id], queryFn: () => factoryApi.plan(id!), enabled: id !== null });
  const make = useMutation({ mutationFn: () => factoryApi.makePlan(until), onSuccess: (plan) => { client.setQueryData(["factory", "plan", plan.id], plan); void client.invalidateQueries({ queryKey: ["factory", "plans"] }); setChosen(plan.id); setPicked(plan.lines?.map((line) => line.id) ?? []); toast.success(plan.lines?.length ? `${plan.number}: ${plan.lines.length} lines.` : "Everything that is needed is there or on its way."); }, onError: failed("The plan could not be made.") });
  const carry = useMutation({ mutationFn: () => factoryApi.carryOut(id!, picked), onSuccess: (plan) => { client.setQueryData(["factory", "plan", plan.id], plan); void client.invalidateQueries({ queryKey: ["factory"] }); setPicked([]); toast.success("The orders and the purchase requisition are made as drafts."); }, onError: failed("The plan could not be carried out.") });
  const lines = query.data?.lines ?? [];
  const open = lines.filter((line) => !line.production_order_id && !line.requisition_id);
  const toggle = (line: number, on: boolean) => setPicked((now) => (on ? [...now, line] : now.filter((other) => other !== line)));

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          {plans ? <><Field label="Plan until"><Input type="date" min={later(0)} value={until} onChange={(event) => setUntil(event.target.value)} /></Field><Button disabled={make.isPending} onClick={() => make.mutate()}>{make.isPending ? "Counting…" : "Make a plan"}</Button></> : null}
          {list.data?.length ? <Choose label="Earlier plans" value={String(id ?? "")} onChange={(value) => { setChosen(Number(value)); setPicked([]); }} options={list.data.map((plan) => [plan.id, `${plan.number}, until ${day(plan.to_date)}`])} /> : null}
        </div>
        {list.isError ? <p role="alert">{getErrorMessage(list.error, "The plans could not be loaded.")}</p> : list.data?.length === 0 ? <p className="max-w-prose text-sm text-muted-foreground">The plan adds confirmed sales orders, the forecast and the lowest stock levels, takes away what is in the store and on order, and goes through the recipes down to the raw materials.</p> : null}
      </Panel>
      {query.data ? (
        <Panel title={query.data.number} about={`${day(query.data.from_date)} to ${day(query.data.to_date)}`} action={plans && open.length > 0 ? <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setPicked(picked.length === open.length ? [] : open.map((line) => line.id))}>{picked.length === open.length ? "Choose none" : "Choose all"}</Button><Button disabled={carry.isPending || picked.length === 0} onClick={() => carry.mutate()}>Make orders for {picked.length}</Button></div> : null}>
          {lines.length === 0 ? <p>Everything that is needed is there or on its way.</p> : (
            <Table>
              <TableHeader><TableRow>{plans ? <TableHead><span className="sr-only">Choose</span></TableHead> : null}<TableHead>Do</TableHead><TableHead>Goods</TableHead><TableHead className="text-right">Needed</TableHead><TableHead className="text-right">Free in the store</TableHead><TableHead className="text-right">Coming</TableHead><TableHead className="text-right">Make or buy</TableHead><TableHead>Start</TableHead><TableHead>Ready by</TableHead><TableHead>For</TableHead><TableHead>Done with</TableHead></TableRow></TableHeader>
              <TableBody>{lines.map((line) => { const done = line.production_order_id || line.requisition_id; return (
                <TableRow key={line.id}>
                  {plans ? <TableCell>{done ? null : <Checkbox aria-label={`Choose ${line.good?.name}`} checked={picked.includes(line.id)} onCheckedChange={(on) => toggle(line.id, on === true)} />}</TableCell> : null}
                  <TableCell className="font-medium">{line.action === "make" ? "Make" : "Buy"}</TableCell><TableCell>{line.good?.name}</TableCell><TableCell className="text-right tabular-nums">{num(line.needed)}</TableCell><TableCell className="text-right tabular-nums">{line.available < 0 ? <>0<span className="block text-sm text-muted-foreground">open orders need {num(-line.available)} more</span></> : num(line.available)}</TableCell><TableCell className="text-right tabular-nums">{num(line.coming)}</TableCell><TableCell className="text-right font-semibold tabular-nums">{num(line.suggested)} {line.good?.uom}</TableCell><TableCell className="tabular-nums">{day(line.start_on)}</TableCell><TableCell className="tabular-nums">{day(line.due_on)}</TableCell>
                  <TableCell className="text-sm">{Object.entries(line.sources).map(([name, quantity]) => <span key={name} className="block">{name}: {num(quantity)}</span>)}</TableCell>
                  <TableCell>{line.order ? <Link className="underline underline-offset-4" href={`/dashboard/production/orders?order=${line.order.id}`}>{line.order.order_number}</Link> : line.requisition_id ? <Link className="underline underline-offset-4" href="/dashboard/procurement/requisitions">Purchase requisition</Link> : "—"}</TableCell>
                </TableRow>); })}</TableBody>
            </Table>
          )}
        </Panel>
      ) : null}
    </div>
  );
}

function CapacityTab() {
  const query = useQuery({ queryKey: ["factory", "capacity"], queryFn: factoryApi.capacity });
  if (query.isError) return <p role="alert">{getErrorMessage(query.error, "The load could not be counted.")}</p>;
  if (!query.data) return <p role="status">Counting…</p>;
  return (
    <Panel title="Hours of work against hours there are" about="Counted from the job cards of open orders. Hours come from the work centre: hours a day, days a week and how much of it is really worked.">
      {query.data.lines.length === 0 ? <p>Add work centres first.</p> : (
        <Table>
          <TableHeader><TableRow><TableHead>Work centre</TableHead><TableHead className="text-right">Hours a week</TableHead>{query.data.weeks.map((week) => <TableHead key={week} className="text-right">From {week.slice(5)}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{query.data.lines.map((line) => <TableRow key={line.id}><TableCell className="font-medium">{line.name}</TableCell><TableCell className="text-right tabular-nums">{num(line.hours, 1)}</TableCell>{line.weeks.map((week, index) => <TableCell key={index} title={week.orders.join(", ")} className={cn("text-right tabular-nums", (week.percent ?? 0) > 100 && "font-semibold text-destructive")}>{week.hours > 0 ? <>{num(week.hours, 1)} h<span className="block text-sm">{week.percent === null ? "no hours set" : `${week.percent} %${week.percent > 100 ? ", too much" : ""}`}</span></> : "—"}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      )}
    </Panel>
  );
}

function ForecastTab({ plans }: { plans: boolean }) {
  const client = useQueryClient();
  const [good, setGood] = useState<FactoryGood | null>(null);
  const [month, setMonth] = useState(later(0).slice(0, 7));
  const [quantity, setQuantity] = useState("");
  const query = useQuery({ queryKey: ["factory", "forecast"], queryFn: factoryApi.forecast });
  const save = useMutation({ mutationFn: (body: object) => factoryApi.saveForecast(body), onSuccess: () => { setQuantity(""); void client.invalidateQueries({ queryKey: ["factory", "forecast"] }); toast.success("The forecast is saved."); }, onError: failed("The forecast could not be saved.") });
  return (
    <Panel title="What you expect to sell" about="In a month with sales orders and a forecast, the larger of the two counts.">
      {plans ? <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); save.mutate({ good_id: good?.id, month, quantity: Number(quantity) }); }}>
        {good ? <p className="flex flex-wrap items-center gap-3"><span className="font-medium">{good.name}</span><Button type="button" variant="outline" onClick={() => setGood(null)}>Choose another product</Button></p> : <GoodPicker label="Product, by name, code or barcode" onPick={setGood} />}
        <div className="flex flex-wrap items-end gap-3"><Field label="Month"><Input type="month" required min={later(0).slice(0, 7)} value={month} onChange={(event) => setMonth(event.target.value)} /></Field><Amount label={`Quantity${good ? ` (${good.uom})` : ""}`} required value={quantity} onChange={setQuantity} /><Button disabled={!good || save.isPending}>Save</Button></div>
      </form> : null}
      {query.data?.length ? <Table><TableHeader><TableRow><TableHead>Month</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Quantity</TableHead>{plans ? <TableHead><span className="sr-only">Remove</span></TableHead> : null}</TableRow></TableHeader><TableBody>{query.data.map((row) => <TableRow key={row.id}><TableCell className="tabular-nums">{row.month.slice(0, 7)}</TableCell><TableCell>{row.good?.name}</TableCell><TableCell className="text-right tabular-nums">{num(row.quantity)} {row.good?.uom}</TableCell>{plans ? <TableCell className="text-right"><Button variant="ghost" onClick={() => save.mutate({ good_id: row.good_id, month: row.month.slice(0, 7), quantity: 0 })}>Remove</Button></TableCell> : null}</TableRow>)}</TableBody></Table> : <p className="py-4 text-center text-muted-foreground">No forecast yet.</p>}
    </Panel>
  );
}

function RosterTab({ plans }: { plans: boolean }) {
  const client = useQueryClient();
  const options = useFactory();
  const [from, setFrom] = useState(() => { const date = new Date(); date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); return date.toLocaleDateString("en-CA"); });
  const [editing, setEditing] = useState<{ work_date: string; shift_id: number; production_line_id: number; supervisor_id: string; crew: string } | null>(null);
  const query = useQuery({ queryKey: ["factory", "roster", from], queryFn: () => factoryApi.roster(from) });
  const save = useMutation({ mutationFn: (body: object) => factoryApi.saveRoster(body), onSuccess: () => { setEditing(null); void client.invalidateQueries({ queryKey: ["factory", "roster"] }); }, onError: failed("It could not be saved.") });
  const days = Array.from({ length: 7 }, (_, index) => { const date = new Date(`${from}T12:00:00`); date.setDate(date.getDate() + index); return date.toLocaleDateString("en-CA"); });
  const find = (date: string, shift: number, line: number): RosterEntry | undefined => query.data?.entries.find((row) => row.work_date.slice(0, 10) === date && row.shift_id === shift && row.production_line_id === line);
  if (!options.data || !query.data) return <p role="status">Loading…</p>;
  if (options.data.shifts.length === 0 || options.data.lines.length === 0) return <Panel><p>Add shifts under Factory setup and work centres under Work centres first.</p></Panel>;
  return (
    <Panel title="Who works when" action={<Field label="Week from"><Input type="date" value={from} onChange={(event) => setFrom(event.target.value || from)} /></Field>}>
      {editing ? (
        <form className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate({ ...editing, supervisor_id: Number(editing.supervisor_id) || null, crew: editing.crew || null }); }}>
          <p className="font-medium sm:col-span-2">{editing.work_date}, {options.data.shifts.find((row) => row.id === editing.shift_id)?.name}, {options.data.lines.find((row) => row.id === editing.production_line_id)?.name}</p>
          <Choose label="In charge" value={editing.supervisor_id} onChange={(supervisor_id) => setEditing({ ...editing, supervisor_id })} empty="Nobody" options={query.data.people.map((person) => [person.id, person.name])} />
          <Field label="Crew"><Input maxLength={1000} value={editing.crew} onChange={(event) => setEditing({ ...editing, crew: event.target.value })} /></Field>
          <div className="flex gap-3 sm:col-span-2"><Button disabled={save.isPending}>Save</Button><Button type="button" variant="outline" onClick={() => setEditing(null)}>Back</Button></div>
        </form>
      ) : null}
      <Table>
        <TableHeader><TableRow><TableHead>Work centre</TableHead><TableHead>Shift</TableHead>{days.map((date) => <TableHead key={date}>{new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{options.data.lines.flatMap((line) => options.data!.shifts.map((shift, index) => (
          <TableRow key={`${line.id}-${shift.id}`}>
            <TableCell className="font-medium">{index === 0 ? line.name : ""}</TableCell><TableCell>{shift.name}</TableCell>
            {days.map((date) => { const entry = find(date, shift.id, line.id); const text = entry ? [entry.supervisor?.name, entry.crew].filter(Boolean).join(": ") : ""; return <TableCell key={date} className="text-sm">{plans ? <button type="button" className="min-h-11 min-w-11 text-left underline-offset-4 hover:underline" aria-label={`${line.name}, ${shift.name}, ${date}: ${text || "nobody"}`} onClick={() => setEditing({ work_date: date, shift_id: shift.id, production_line_id: line.id, supervisor_id: String(entry?.supervisor_id ?? ""), crew: entry?.crew ?? "" })}>{text || "Add"}</button> : text || "—"}</TableCell>; })}
          </TableRow>)))}</TableBody>
      </Table>
    </Panel>
  );
}
