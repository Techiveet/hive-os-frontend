"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { PrintDocumentDialog } from "@/modules/shared/documents/print-document-dialog";
import { factoryApi, useFactory, type FactoryGood, type FactoryOptions, type Order, type OrderAnswer, type TestPlan } from "./api";
import { CheckForm, CheckResults } from "./check-form";
import { Amount, AskFirst, Check, Choose, day, Facts, failed, Field, GoodPicker, lotStates, money, num, orderStates, Pages, Panel, StateBadge, today, words } from "./parts";
import { ReportForm } from "./report-form";
import { Steps } from "./steps";

const path = "/dashboard/production/orders";
const priorities = { low: "Can wait", normal: "Normal", high: "Soon", urgent: "Urgent" };

export default function OrdersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const chosen = Number(params.get("order")) || null;
  const [editing, setEditing] = useState<Order | "new" | null>(params.get("new") ? "new" : null);
  const writes = usePermissions().hasAnyPermission(["manage_production_orders", "manage_production"]);
  const options = useFactory();
  const open = (id: number | null) => { setEditing(null); router.push(id ? `${path}?order=${id}` : path); };

  return (
    <ProductionShell title="Production orders" description="What the factory makes, from the plan to the finished lot, with its materials, work, tests and real cost."
      actions={chosen || editing ? <Button variant="outline" onClick={() => open(null)}><ArrowLeft aria-hidden="true" />All orders</Button> : writes ? <Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />New order</Button> : null}>
      {options.isError ? <p role="alert">{getErrorMessage(options.error, "The orders could not be opened.")}</p> : !options.data ? <p role="status">Loading…</p>
        : editing ? <OrderForm key={editing === "new" ? "new" : editing.id} order={editing === "new" ? null : editing} options={options.data} onSaved={open} onCancel={() => setEditing(null)} />
          : chosen ? <OrderDetail key={chosen} id={chosen} options={options.data} onEdit={setEditing} onOpen={open} /> : <OrderList options={options.data} onOpen={open} />}
    </ProductionShell>
  );
}

function OrderList({ options, onOpen }: { options: FactoryOptions; onOpen: (id: number) => void }) {
  const [filters, setFilters] = useState({ search: "", status: useSearchParams().get("status") ?? "", line_id: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const chosen = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ""));
  const list = useQuery({ queryKey: ["factory", "orders", chosen, page], queryFn: () => factoryApi.orders({ ...chosen, page }), placeholderData: (previous) => previous });
  const set = (change: Partial<typeof filters>) => { setFilters((now) => ({ ...now, ...change })); setPage(1); };
  return (
    <Panel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Search"><Input type="search" value={filters.search} placeholder="Number, lot or product" onChange={(event) => set({ search: event.target.value })} /></Field>
        <Choose label="State" value={filters.status} onChange={(status) => set({ status })} empty="All" options={[["open", "Not finished"], ["waiting_quality", "Waiting for quality"], ...Object.entries(orderStates)]} />
        <Choose label="Work centre" value={filters.line_id} onChange={(line_id) => set({ line_id })} empty="All" options={options.lines.map((line) => [line.id, line.name])} />
        <Field label="From"><Input type="date" value={filters.from} onChange={(event) => set({ from: event.target.value })} /></Field>
        <Field label="To"><Input type="date" min={filters.from} value={filters.to} onChange={(event) => set({ to: event.target.value })} /></Field>
      </div>
      {list.isError ? <p role="alert">{getErrorMessage(list.error, "The orders could not be loaded.")}</p> : !list.data ? <p role="status">Loading orders…</p> : list.data.data.length === 0 ? <p className="py-8 text-center text-muted-foreground">{Object.keys(chosen).length ? "No order matches this choice." : "No orders yet. Put a recipe in use, then plan the first order."}</p> : (
        <Table>
          <TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Product</TableHead><TableHead>Lot</TableHead><TableHead>Starts</TableHead><TableHead className="text-right">Made of planned</TableHead><TableHead>Work centre</TableHead><TableHead>State</TableHead><TableHead>Lot state</TableHead></TableRow></TableHeader>
          <TableBody>{list.data.data.map((order) => (
            <TableRow key={order.id}>
              <TableCell><button type="button" className="min-h-11 font-medium underline underline-offset-4" onClick={() => onOpen(order.id)}>{order.order_number}</button></TableCell>
              <TableCell>{order.good?.name ?? order.product?.name}{order.priority === "urgent" || order.priority === "high" ? <span className="ml-2 text-sm font-medium text-destructive">{priorities[order.priority]}</span> : null}</TableCell>
              <TableCell>{order.batch_number}</TableCell><TableCell className="tabular-nums">{day(order.scheduled_start_at)}</TableCell><TableCell className="text-right tabular-nums">{num(order.produced_quantity)} / {num(order.planned_quantity)} {order.uom}</TableCell><TableCell>{order.line?.name ?? "—"}</TableCell>
              <TableCell><StateBadge value={order.status} names={orderStates} /></TableCell><TableCell>{Number(order.produced_quantity) > 0 && order.needs_release ? <StateBadge value={order.qa_status} names={lotStates} /> : "—"}</TableCell>
            </TableRow>))}</TableBody>
        </Table>
      )}
      {list.data ? <Pages page={page} last={list.data.last_page} onPage={setPage} /> : null}
    </Panel>
  );
}

function OrderForm({ order, options, onSaved, onCancel }: { order: Order | null; options: FactoryOptions; onSaved: (id: number) => void; onCancel: () => void }) {
  const client = useQueryClient();
  const [good, setGood] = useState<{ id: number; name: string; uom: string } | null>(order?.good ?? null);
  const recipes = useQuery({ queryKey: ["factory", "recipes", "of", good?.name], queryFn: () => factoryApi.recipes({ search: good?.name, status: "active" }), enabled: !order && good !== null });
  const recipe = recipes.data?.data.find((row) => row.good_id === good?.id);
  const [head, setHead] = useState({
    planned_quantity: order ? String(Number(order.planned_quantity)) : "", scheduled_start_at: day(order?.scheduled_start_at) === "—" ? today() : day(order?.scheduled_start_at), scheduled_end_at: order?.scheduled_end_at?.slice(0, 10) ?? "", production_line_id: String(order?.production_line_id ?? ""),
    priority: order?.priority ?? "normal", input_warehouse_id: String(order?.input_warehouse_id ?? options.warehouses[0]?.id ?? ""), output_warehouse_id: String(order?.output_warehouse_id ?? options.warehouses[0]?.id ?? ""), batch_number: "", supplier_id: "", service_cost_per_unit: "", notes: order?.notes ?? "",
  });
  const [parts, setParts] = useState(true);
  const set = (change: Partial<typeof head>) => setHead((now) => ({ ...now, ...change }));
  const outside = (order?.kind ?? recipe?.kind) === "subcontract";
  const save = useMutation({
    mutationFn: () => {
      const body = { ...Object.fromEntries(Object.entries(head).filter(([, value]) => value !== "")), scheduled_start_at: `${head.scheduled_start_at} 08:00`, ...(head.scheduled_end_at ? { scheduled_end_at: `${head.scheduled_end_at} 17:00` } : {}), planned_quantity: Number(head.planned_quantity) };
      return order ? factoryApi.updateOrder(order.id, body) : factoryApi.createOrder({ ...body, good_id: good?.id, make_parts: parts });
    },
    onSuccess: (answer) => { void client.invalidateQueries({ queryKey: ["factory"] }); toast.success(`${answer.data.order_number} is saved.`); onSaved(answer.data.id); },
    onError: failed("The order could not be saved."),
  });
  if (options.warehouses.length === 0) return <Panel><p>Add a warehouse and its places first, under Warehouse.</p></Panel>;
  const stores = options.warehouses.map((store) => [store.id, store.name] as [number, string]);

  return (
    <form className="space-y-6" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <Panel title={order ? `Change ${order.order_number}` : "New order"}>
        {good ? <p className="flex flex-wrap items-center gap-3"><span className="font-medium">{good.name}</span>{order ? null : <Button type="button" variant="outline" onClick={() => setGood(null)}>Choose another product</Button>}</p> : <GoodPicker label="Product, by name, code or barcode" onPick={setGood} />}
        {!order && good && recipes.isSuccess && !recipe ? <p role="alert" className="text-sm text-destructive">{good.name} has no recipe in use. Make the recipe first, under Recipes.</p> : recipe ? <p className="text-sm text-muted-foreground">Recipe {recipe.code}, one batch gives {num(recipe.batch_quantity)} {recipe.uom}</p> : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Amount label={`Quantity${good ? ` (${good.uom})` : ""}`} required value={head.planned_quantity} onChange={(planned_quantity) => set({ planned_quantity })} />
          <Field label="Start"><Input type="date" required value={head.scheduled_start_at} onChange={(event) => set({ scheduled_start_at: event.target.value })} /></Field>
          <Field label="Ready by"><Input type="date" min={head.scheduled_start_at} value={head.scheduled_end_at} onChange={(event) => set({ scheduled_end_at: event.target.value })} /></Field>
          <Choose label="How soon" value={head.priority} onChange={(priority) => set({ priority })} options={Object.entries(priorities)} />
          <Choose label="Work centre" value={head.production_line_id} onChange={(production_line_id) => set({ production_line_id })} empty="As in the recipe" options={options.lines.map((line) => [line.id, line.name])} />
          <Choose label="Materials come from" value={head.input_warehouse_id} onChange={(input_warehouse_id) => set({ input_warehouse_id })} options={stores} />
          <Choose label="Products go to" value={head.output_warehouse_id} onChange={(output_warehouse_id) => set({ output_warehouse_id })} options={stores} />
          {!order ? <Field label="Lot number" hint="Empty: given by itself"><Input maxLength={60} value={head.batch_number} onChange={(event) => set({ batch_number: event.target.value })} /></Field> : null}
          {outside ? <>{!order ? <Choose label="Who does the work" required value={head.supplier_id} onChange={(supplier_id) => set({ supplier_id })} empty="Choose a supplier" options={options.suppliers.map((supplier) => [supplier.id, supplier.name])} /> : null}<Amount label="Their price for one unit" value={head.service_cost_per_unit} onChange={(service_cost_per_unit) => set({ service_cost_per_unit })} /></> : null}
        </div>
        <Field label="Notes for the floor"><Textarea rows={2} maxLength={2000} value={head.notes} onChange={(event) => set({ notes: event.target.value })} /></Field>
        {!order ? <Check checked={parts} onChange={setParts}>Also make orders for parts that have their own recipe and are missing in the store</Check> : null}
        <div className="flex flex-wrap gap-3"><Button disabled={save.isPending || !good || (!order && !recipe)}>{save.isPending ? "Saving…" : "Save order"}</Button><Button type="button" variant="outline" onClick={onCancel}>Back</Button></div>
      </Panel>
    </form>
  );
}

type Paper = "order" | "materials" | "job_card" | "batch_record" | "certificate";

function OrderDetail({ id, options, onEdit, onOpen }: { id: number; options: FactoryOptions; onEdit: (order: Order) => void; onOpen: (id: number) => void }) {
  const client = useQueryClient();
  const { hasAnyPermission } = usePermissions();
  const may = (...names: string[]) => hasAnyPermission([...names, "manage_production"]);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [short, setShort] = useState<OrderAnswer["short"]>([]);
  const query = useQuery({ queryKey: ["factory", "order", id], queryFn: () => factoryApi.order(id) });
  const act = useMutation({
    mutationFn: ({ action, body }: { action: string; body?: object }) => factoryApi.orderAct(id, action, body),
    onSuccess: (answer, { action }) => {
      if (action !== "rework") client.setQueryData(["factory", "order", id], answer);
      void client.invalidateQueries({ queryKey: ["factory"] });
      void client.invalidateQueries({ queryKey: ["inventory"] });
      if (action === "release") setShort(answer.short ?? []);
      if (action === "rework") onOpen(answer.data.id);
      toast.success(`${answer.data.order_number}: ${(orderStates[answer.data.status] ?? "saved").toLowerCase()}.`);
    },
    onError: failed("The order could not be changed."),
  });
  if (query.isError) return <p role="alert">{getErrorMessage(query.error, "The order could not be opened.")}</p>;
  if (!query.data) return <p role="status">Loading the order…</p>;
  const { data: order, required_tests: tests, others } = query.data;
  if (!order.good_id) return <Panel title={order.order_number}><p className="max-w-prose">This order was made before products were kept in Inventory. Its shifts and records stay on file under Shifts and stops, and new orders are made from a recipe.</p></Panel>;
  const planned = ["draft", "scheduled"].includes(order.status);
  const working = ["released", "in_progress"].includes(order.status);
  const papers: [Paper, string, boolean][] = [["order", "Production order", true], ["materials", "Material requisition", true], ["job_card", "Job card", true], ["batch_record", "Batch record", order.actual_start_at !== null], ["certificate", "Quality certificate", order.qa_status === "released"]];
  const rework = order.outputs.filter((row) => row.kind === "rework").reduce((sum, row) => sum + Number(row.quantity), 0);

  return (
    <div className="space-y-6">
      <Panel title={`${order.order_number}: ${order.good?.name}`} about={`Lot ${order.batch_number}`} action={
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge value={order.status} names={orderStates} />
          {planned && may("manage_production_orders") ? <Button variant="outline" onClick={() => onEdit(order)}>Change</Button> : null}
          {planned && may("release_production_orders", "manage_production_orders") ? <Button disabled={act.isPending} onClick={() => act.mutate({ action: "release" })}>Release to the floor</Button> : null}
          {working && may("manage_production_orders") ? <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate({ action: "hold", body: { hold: true } })}>Hold</Button> : null}
          {order.status === "on_hold" && may("manage_production_orders") ? <Button disabled={act.isPending} onClick={() => act.mutate({ action: "hold", body: { hold: false } })}>Continue</Button> : null}
          {!["completed", "cancelled"].includes(order.status) && order.outputs.length === 0 && may("cancel_production_orders", "manage_production_orders") ? <AskFirst title="Cancel this order?" about="Materials that were given go back to the store and kept materials are free again." action="Cancel the order" onYes={() => act.mutate({ action: "cancel" })}><Button variant="ghost" disabled={act.isPending}>Cancel order</Button></AskFirst> : null}
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline"><Printer aria-hidden="true" />Papers</Button></DropdownMenuTrigger><DropdownMenuContent align="end">{papers.map(([key, name, ready]) => <DropdownMenuItem key={key} className="min-h-11" disabled={!ready} onSelect={() => setPaper(key)}>{name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
        </div>}>
        <Facts items={[
          ["Planned", `${num(order.planned_quantity)} ${order.uom}`], ["Good", `${num(order.produced_quantity)} ${order.uom}`], ["Rejected", `${num(order.rejected_quantity)} ${order.uom}`], ["Lot state", order.needs_release ? lotStates[order.qa_status] ?? order.qa_status : "Needs no release"],
          ["Start", day(order.actual_start_at ?? order.scheduled_start_at)], ["Ready by", day(order.actual_end_at ?? order.scheduled_end_at)], ["Made on", day(order.manufactured_on)], ["Expires", day(order.expires_on)],
          ["Work centre", order.line?.name ?? "—"], ["Recipe", order.bom ? order.bom.code : "—"], ...(order.supplier ? [["Done by", order.supplier.name] as [string, string]] : []), ...(order.priority !== "normal" ? [["How soon", priorities[order.priority as keyof typeof priorities]] as [string, string]] : []),
        ]} />
        {order.parent ? <p className="text-sm">Made for <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => onOpen(order.parent!.id)}>{order.parent.order_number}</button></p> : null}
        {order.children.length > 0 ? <ul className="text-sm">{order.children.map((child) => <li key={child.id}><button type="button" className="min-h-11 underline underline-offset-4" onClick={() => onOpen(child.id)}>{child.order_number}</button> {child.good?.name}, {num(child.planned_quantity)}, {(orderStates[child.status] ?? child.status).toLowerCase()}</li>)}</ul> : null}
        {order.notes ? <p className="max-w-prose whitespace-pre-line text-sm">{order.notes}</p> : null}
        {short?.length ? <div role="alert" className="rounded-lg border border-destructive p-4 text-sm"><p className="font-medium">The order is released, but the store does not have everything:</p><ul className="mt-2">{short.map((row) => <li key={row.name}>{row.name}: {num(row.short)} {row.unit} of {num(row.needed)} is missing</li>)}</ul></div> : null}
      </Panel>

      <Materials order={order} may={working && may("issue_production_materials")} busy={act.isPending} onAct={(action, body) => act.mutate({ action, body })} />
      {order.operations.length > 0 ? <Panel title="Job cards"><Steps order={order.id} unit={order.uom} planned={Number(order.planned_quantity)} steps={order.operations} works={working && may("record_production_runs", "manage_production_orders")} /></Panel> : null}
      {working && may("record_production_runs", "manage_production_orders") ? <Panel title="What was made"><ReportForm order={order.id} unit={order.uom} others={others} canFinish /></Panel> : null}
      {order.outputs.length > 0 ? (
        <Panel title="Taken into the store" action={rework > 0 && may("manage_production_orders") ? <ReworkButton quantity={rework} unit={order.uom} busy={act.isPending} onYes={(quantity) => act.mutate({ action: "rework", body: { quantity } })} /> : null}>
          <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>What</TableHead><TableHead>Goods</TableHead><TableHead>Lot</TableHead><TableHead>Place</TableHead><TableHead className="text-right">Quantity</TableHead>{options.sees_costs ? <TableHead className="text-right">Value</TableHead> : null}</TableRow></TableHeader>
            <TableBody>{order.outputs.map((row) => <TableRow key={row.id}><TableCell className="tabular-nums">{day(row.created_at)}</TableCell><TableCell>{row.kind === "waste" ? "Rejected" : words(row.kind)}{row.reason ? <span className="block text-sm text-muted-foreground">{row.reason}</span> : null}</TableCell><TableCell>{row.good?.name}</TableCell><TableCell>{row.batch_number ?? "—"}</TableCell><TableCell>{row.location?.code ?? "—"}</TableCell><TableCell className="text-right tabular-nums">{num(row.quantity)} {row.good?.uom}</TableCell>{options.sees_costs ? <TableCell className="text-right tabular-nums">{money(row.value)}</TableCell> : null}</TableRow>)}</TableBody></Table>
        </Panel>
      ) : null}
      <Quality order={order} tests={tests} records={may("release_production_batches", "record_water_treatment")} decides={may("release_production_batches")} manager={hasAnyPermission(["manage_production"])} busy={act.isPending} onDecide={(body) => act.mutate({ action: "decision", body })} />
      {options.sees_costs ? <Costs answer={query.data} /> : null}
      {paper ? <PrintDocumentDialog kind="production_documents" path={`/production/factory/orders/${order.id}/pdf`} params={{ paper }} filename={`${order.order_number}-${paper.replace("_", "-")}.pdf`} canSeal={hasAnyPermission(paper === "certificate" ? ["release_production_batches", "manage_production"] : ["manage_production"])} sealNote={order.status === "draft" ? "A draft cannot be stamped. Release the order first." : undefined} onClose={() => setPaper(null)} /> : null}
    </div>
  );
}

function ReworkButton({ quantity, unit, busy, onYes }: { quantity: number; unit: string; busy: boolean; onYes: (quantity: number) => void }) {
  return <AskFirst title="Make an order to put them right?" about={`A new order takes the ${num(quantity)} ${unit} that were put aside and brings them back as good ones, at their cost and the cost of the new work.`} action="Make the order" onYes={() => onYes(quantity)}><Button variant="outline" disabled={busy}>Put {num(quantity)} right</Button></AskFirst>;
}

function Materials({ order, may, busy, onAct }: { order: Order; may: boolean; busy: boolean; onAct: (action: string, body: object) => void }) {
  const [giving, setGiving] = useState<Record<number, { quantity: string; batch: string }>>({});
  const [adding, setAdding] = useState(false);
  const [extra, setExtra] = useState<{ good: FactoryGood; quantity: string } | null>(null);
  const [back, setBack] = useState<Record<number, string>>({});
  const open = order.consumptions.some((need) => need.issue_method === "manual" && Number(need.planned_quantity) - Number(need.actual_quantity) > 0.0001);
  const moves = order.material_moves.filter((move) => move.direction === "issue");
  if (order.consumptions.length === 0 && !may) return null;
  return (
    <Panel title="Materials" action={may && open ? <Button disabled={busy} onClick={() => onAct("materials", {})}>Give all that is open</Button> : null}>
      <Table>
        <TableHeader><TableRow><TableHead>Material</TableHead><TableHead className="text-right">Needed</TableHead><TableHead className="text-right">Given</TableHead><TableHead>Kept for this order</TableHead>{may ? <TableHead>Give</TableHead> : null}</TableRow></TableHeader>
        <TableBody>{order.consumptions.map((need) => {
          const row = giving[need.id];
          return (
            <TableRow key={need.id}>
              <TableCell>{need.good?.name}{need.issue_method === "backflush" ? <span className="block text-sm text-muted-foreground">Taken by itself with what is made</span> : need.notes ? <span className="block text-sm text-muted-foreground">{need.notes}</span> : null}</TableCell>
              <TableCell className="text-right tabular-nums">{num(need.planned_quantity)} {need.uom}</TableCell><TableCell className="text-right tabular-nums">{num(need.actual_quantity)}</TableCell>
              <TableCell className="text-sm">{need.reservations?.length ? need.reservations.map((lot, index) => <span key={index} className="block">{num(lot.quantity)}{lot.batch_number ? `, lot ${lot.batch_number}` : ""}</span>) : "—"}</TableCell>
              {may ? <TableCell>{need.good_id && need.issue_method === "manual" ? row ? (
                <form className="flex min-w-72 flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); onAct("materials", { lines: [{ good_id: need.good_id, quantity: Number(row.quantity), batch_number: row.batch || null }] }); setGiving((now) => { const { [need.id]: _, ...rest } = now; return rest; }); }}>
                  <Input className="w-24" type="number" step="any" min="0" required aria-label="Quantity to give" value={row.quantity} onChange={(event) => setGiving((now) => ({ ...now, [need.id]: { ...row, quantity: event.target.value } }))} /><Input className="w-32" placeholder="Lot (any)" aria-label="Lot" value={row.batch} onChange={(event) => setGiving((now) => ({ ...now, [need.id]: { ...row, batch: event.target.value } }))} /><Button disabled={busy}>Give</Button>
                </form>) : <Button variant="outline" onClick={() => setGiving((now) => ({ ...now, [need.id]: { quantity: String(Math.max(0, Number(need.planned_quantity) - Number(need.actual_quantity)) || ""), batch: "" } }))}>Give some</Button> : null}</TableCell> : null}
            </TableRow>);
        })}</TableBody>
      </Table>
      {!may ? null : extra ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); onAct("materials", { lines: [{ good_id: extra.good.id, quantity: Number(extra.quantity) }] }); setExtra(null); }}>
          <Amount label={`${extra.good.name} (${extra.good.uom})`} required value={extra.quantity} onChange={(quantity) => setExtra({ ...extra, quantity })} /><Button disabled={busy}>Give</Button><Button type="button" variant="ghost" onClick={() => setExtra(null)}>Back</Button>
        </form>
      ) : adding ? <GoodPicker label="Material that is not in the recipe" onPick={(good) => { setExtra({ good, quantity: "" }); setAdding(false); }} /> : <Button variant="outline" onClick={() => setAdding(true)}><Plus aria-hidden="true" />Another material</Button>}
      {moves.length > 0 ? (
        <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Lots that went in ({moves.length})</summary>
          <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Material</TableHead><TableHead>Lot</TableHead><TableHead className="text-right">Given</TableHead><TableHead className="text-right">Came back</TableHead>{may ? <TableHead>Not used</TableHead> : null}</TableRow></TableHeader>
            <TableBody>{moves.map((move) => { const left = Number(move.quantity) - Number(move.returned_quantity); return <TableRow key={move.id}><TableCell className="tabular-nums">{day(move.created_at)}</TableCell><TableCell>{move.good?.name}</TableCell><TableCell>{move.batch_number ?? "—"}</TableCell><TableCell className="text-right tabular-nums">{num(move.quantity)} {move.good?.uom}</TableCell><TableCell className="text-right tabular-nums">{num(move.returned_quantity)}</TableCell>{may ? <TableCell>{left > 0.00005 ? <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); onAct("materials/back", { move_id: move.id, quantity: Number(back[move.id]) }); setBack((now) => ({ ...now, [move.id]: "" })); }}><Input className="w-24" type="number" step="any" min="0" max={left} required aria-label="Quantity that comes back" value={back[move.id] ?? ""} onChange={(event) => setBack((now) => ({ ...now, [move.id]: event.target.value }))} /><Button variant="outline" disabled={busy}>Give back</Button></form> : null}</TableCell> : null}</TableRow>; })}</TableBody></Table>
        </details>
      ) : null}
    </Panel>
  );
}

function Quality({ order, tests, records, decides, manager, busy, onDecide }: { order: Order; tests: OrderAnswer["required_tests"]; records: boolean; decides: boolean; manager: boolean; busy: boolean; onDecide: (body: object) => void }) {
  const [plan, setPlan] = useState<TestPlan | null>(null);
  const [notes, setNotes] = useState("");
  const started = order.actual_start_at !== null || order.outputs.length > 0;
  if (!started && order.checks.length === 0) return null;
  const missing = tests.some((test) => !test.passed);
  const decide = (decision: string, despite = false) => { onDecide({ decision, notes: notes || null, despite }); setNotes(""); };
  return (
    <Panel title="Quality" about={order.needs_release ? "The lot can be sold once it is released. When every test below passes, that happens by itself." : "This product is sold without a release."} action={order.needs_release ? <StateBadge value={order.qa_status} names={lotStates} /> : null}>
      {tests.length > 0 ? <ul className="divide-y">{tests.map(({ plan: test, check, passed }) => (
        <li key={test.id} className="space-y-2 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="font-medium">{test.name} <span className="text-sm font-normal text-muted-foreground">{check ? `${check.number}, ${day(check.tested_at)}` : ""}</span></p><div className="flex items-center gap-2">{check ? <StateBadge value={passed ? "passed" : "failed"} names={{ passed: "Passed", failed: "Failed" }} /> : <span className="text-sm text-muted-foreground">Not tested yet</span>}{records && plan?.id !== test.id ? <Button variant="outline" onClick={() => setPlan(test)}>{check ? "Test again" : "Enter results"}</Button> : null}</div></div>
          {plan?.id === test.id ? <CheckForm plan={test} body={{ production_order_id: order.id }} onSaved={() => setPlan(null)} onCancel={() => setPlan(null)} /> : check ? <CheckResults check={check} /> : null}
        </li>))}</ul> : <p className="text-sm">No test is set up for this product, so a person decides. Tests are set up under Tests.</p>}
      {order.qa_notes ? <p className="text-sm">{order.qa_notes}{order.qa_decided_by ? ` (${order.qa_decided_by.name}, ${day(order.qa_decided_at)})` : ""}</p> : null}
      {order.needs_release && decides && order.outputs.length > 0 ? (
        <div className="space-y-3 border-t pt-4">
          <Field label="Reason or remark"><Input maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <div className="flex flex-wrap gap-2">
            {order.qa_status !== "released" ? missing ? manager ? <Button variant="outline" disabled={busy || !notes} onClick={() => decide("released", true)}>Release without the missing tests</Button> : null : <Button disabled={busy} onClick={() => decide("released")}>Release the lot</Button> : null}
            {order.qa_status !== "quarantined" ? <Button variant="outline" disabled={busy} onClick={() => decide("quarantined")}>Quarantine</Button> : null}
            {order.qa_status !== "rejected" ? <Button variant="outline" disabled={busy || !notes} onClick={() => decide("rejected")}>Reject the lot</Button> : null}
          </div>
        </div>
      ) : null}
    </Panel>
  );
}

function Costs({ answer }: { answer: OrderAnswer }) {
  const { data: order, in_progress: open } = answer;
  const into: [string, number][] = [["Materials", order.material_cost ?? 0], ["Labour", order.labour_cost ?? 0], ["Machines", order.machine_cost ?? 0], ["Factory overhead", order.overhead_cost ?? 0], ["Work done outside", order.service_cost ?? 0]];
  const all = into.reduce((sum, [, value]) => sum + Number(value), 0);
  if (all === 0 && !order.planned_unit_cost) return null;
  const good = Number(order.produced_quantity);
  const line = (label: string, value: number | null, strong = false) => <tr key={label} className={strong ? "border-t font-semibold" : undefined}><th scope="row" className={`py-1.5 text-left ${strong ? "" : "font-normal"}`}>{label}</th><td className="text-right tabular-nums">{money(value)}</td></tr>;
  return (
    <Panel title="Cost" about="What went into the order, and where it is in the books now.">
      <div className="grid gap-8 sm:grid-cols-2">
        <table className="w-full self-start text-sm"><tbody>{into.filter(([, value]) => Number(value) !== 0).map(([label, value]) => line(label, Number(value)))}{line("Went into the order", all, true)}</tbody></table>
        <table className="w-full self-start text-sm"><tbody>{line("In the store as products", Number(order.received_value ?? 0))}{Number(order.waste_value) ? line("Abnormal waste, an expense", Number(order.waste_value)) : null}{Number(order.variance) ? line("Difference that no product carried", Number(order.variance)) : null}{line("Still in progress", (open ?? 0) - Number(order.variance ?? 0), true)}{line("Planned for one unit", Number(order.planned_unit_cost ?? 0))}{good > 0 ? line("Real for one good unit so far", order.outputs.filter((row) => row.kind === "good").reduce((sum, row) => sum + Number(row.value ?? 0), 0) / good) : null}</tbody></table>
      </div>
    </Panel>
  );
}
