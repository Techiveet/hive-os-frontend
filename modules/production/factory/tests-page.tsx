"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { factoryApi, type Named, type Parameter, type TestPlan } from "./api";
import { CheckForm, CheckResults, limits } from "./check-form";
import { Amount, Check, Choose, day, failed, Field, GoodPicker, Pages, Panel, StateBadge } from "./parts";

const stages = { incoming: "Materials that arrive", in_process: "While working", final: "The finished lot" };
const kinds = { number: "A number", yes_no: "Yes or no", text: "Words" };

export default function TestsPage() {
  return (
    <ProductionShell title="Tests" description="Tests of materials, of the work and of finished lots. A lot that fails, or was not tested, cannot be sold.">
      <Tabs defaultValue="results" className="space-y-4">
        <TabsList className="h-auto"><TabsTrigger className="min-h-11" value="results">Results</TabsTrigger><TabsTrigger className="min-h-11" value="plans">What is tested</TabsTrigger></TabsList>
        <TabsContent value="results"><Results /></TabsContent>
        <TabsContent value="plans"><Plans /></TabsContent>
      </Tabs>
    </ProductionShell>
  );
}

function Results() {
  const [filters, setFilters] = useState({ search: "", result: "" });
  const [page, setPage] = useState(1);
  const [plan, setPlan] = useState<TestPlan | null>(null);
  const [good, setGood] = useState<Named | null>(null);
  const [batch, setBatch] = useState("");
  const may = usePermissions().hasAnyPermission(["release_production_batches", "record_water_treatment", "manage_production"]);
  const plans = useQuery({ queryKey: ["factory", "test-plans"], queryFn: factoryApi.testPlans });
  const list = useQuery({ queryKey: ["factory", "checks", filters, page], queryFn: () => factoryApi.checks({ search: filters.search || undefined, result: filters.result || undefined, page }), placeholderData: (previous) => previous });
  const set = (change: Partial<typeof filters>) => { setFilters((now) => ({ ...now, ...change })); setPage(1); };
  // Finished lots are tested on their order; here come deliveries and samples taken during the work.
  const loose = plans.data?.filter((row) => row.is_active && row.stage !== "final") ?? [];
  const target = plan?.good ?? good;

  return (
    <div className="space-y-4">
      {may && loose.length > 0 ? (
        <Panel title="Test a delivery or a sample" about="Finished lots are tested on their production order.">
          <div className="max-w-md"><Choose label="Test" value={String(plan?.id ?? "")} onChange={(id) => { setPlan(loose.find((row) => row.id === Number(id)) ?? null); setGood(null); }} empty="Choose a test" options={loose.map((row) => [row.id, `${row.name} (${stages[row.stage].toLowerCase()})`])} /></div>
          {plan ? <>
            {target ? <p className="flex flex-wrap items-center gap-3"><span className="font-medium">{target.name}</span>{plan.good ? null : <Button variant="outline" onClick={() => setGood(null)}>Choose other goods</Button>}</p> : <GoodPicker label="Goods that are tested" onPick={setGood} />}
            <div className="max-w-md"><Field label="Lot number" hint="A delivered lot can be used only when it passes."><Input maxLength={100} value={batch} onChange={(event) => setBatch(event.target.value)} /></Field></div>
            {target ? <CheckForm key={plan.id} plan={plan} body={{ good_id: target.id, batch_number: batch || null }} onSaved={() => { setPlan(null); setBatch(""); }} onCancel={() => setPlan(null)} /> : null}
          </> : null}
        </Panel>
      ) : null}
      <Panel>
        <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl"><Field label="Search"><Input type="search" placeholder="Number, lot or test" value={filters.search} onChange={(event) => set({ search: event.target.value })} /></Field><Choose label="Result" value={filters.result} onChange={(result) => set({ result })} empty="All" options={[["passed", "Passed"], ["failed", "Failed"]]} /></div>
        {list.isError ? <p role="alert">{getErrorMessage(list.error, "The tests could not be loaded.")}</p> : !list.data ? <p role="status">Loading tests…</p> : list.data.data.length === 0 ? <p className="py-8 text-center text-muted-foreground">No tests yet.</p> : (
          <ul className="divide-y">{list.data.data.map((check) => (
            <li key={check.id} className="py-2"><details><summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3"><span><span className="font-medium">{check.number}</span> {check.plan_name}<span className="block text-sm text-muted-foreground">{[check.good?.name, check.batch_number ? `lot ${check.batch_number}` : null, check.order?.order_number, day(check.tested_at), check.tested_by?.name].filter(Boolean).join(", ")}</span></span><StateBadge value={check.result} names={{ passed: "Passed", failed: "Failed" }} /></summary><div className="py-3"><CheckResults check={check} />{check.notes ? <p className="mt-2 text-sm">{check.notes}</p> : null}</div></details></li>))}</ul>
        )}
        {list.data ? <Pages page={page} last={list.data.last_page} onPage={setPage} /> : null}
      </Panel>
    </div>
  );
}

function Plans() {
  const [editing, setEditing] = useState<TestPlan | "new" | null>(null);
  const may = usePermissions().hasAnyPermission(["release_production_batches", "manage_production"]);
  const plans = useQuery({ queryKey: ["factory", "test-plans"], queryFn: factoryApi.testPlans });
  if (editing) return <PlanForm key={editing === "new" ? "new" : editing.id} plan={editing === "new" ? null : editing} onDone={() => setEditing(null)} />;
  return (
    <Panel title="What is tested" about="Take the limits from the Ethiopian Standard of the product or from your own specification. A line without limits is written down but blocks nothing." action={may ? <Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />New test</Button> : null}>
      {plans.isError ? <p role="alert">{getErrorMessage(plans.error, "The tests could not be loaded.")}</p> : !plans.data ? <p role="status">Loading…</p> : plans.data.length === 0 ? <p className="py-6 text-center text-muted-foreground">No tests are set up. Factory setup can add the usual ones for your kind of factory.</p> : (
        <ul className="divide-y">{plans.data.map((plan) => (
          <li key={plan.id} className="grid gap-3 py-4 md:grid-cols-[1fr_auto]">
            <div className="space-y-2"><p className="font-medium">{plan.name}{plan.is_active ? "" : " (not used)"}</p><p className="text-sm text-muted-foreground">{[stages[plan.stage], plan.good?.name ?? "every product", plan.is_required ? "has to pass" : "for information", plan.reference].filter(Boolean).join(", ")}</p>
              <ul className="grid gap-x-6 text-sm sm:grid-cols-2">{plan.parameters.map((test) => <li key={test.id} className="flex justify-between gap-3"><span>{test.name}</span><span className="text-muted-foreground">{test.kind === "yes_no" ? "yes" : limits(test) || "no limit set"}</span></li>)}</ul></div>
            {may ? <Button variant="outline" onClick={() => setEditing(plan)}>Change</Button> : null}
          </li>))}</ul>
      )}
    </Panel>
  );
}

type Row = { key: number; name: string; kind: Parameter["kind"]; unit: string; minimum: string; maximum: string; method: string; is_critical: boolean };
let next = 0;

function PlanForm({ plan, onDone }: { plan: TestPlan | null; onDone: () => void }) {
  const client = useQueryClient();
  const [good, setGood] = useState<Named | null>(plan?.good ?? null);
  const [head, setHead] = useState({ name: plan?.name ?? "", stage: plan?.stage ?? "final", is_required: plan?.is_required ?? true, is_active: plan?.is_active ?? true, sampling: plan?.sampling ?? "", reference: plan?.reference ?? "" });
  const [rows, setRows] = useState<Row[]>(() => (plan?.parameters ?? []).map((test) => ({ key: next++, name: test.name, kind: test.kind, unit: test.unit ?? "", minimum: String(test.minimum ?? ""), maximum: String(test.maximum ?? ""), method: test.method ?? "", is_critical: test.is_critical })));
  const set = (change: Partial<typeof head>) => setHead((now) => ({ ...now, ...change }));
  const row = (key: number, change: Partial<Row>) => setRows((now) => now.map((other) => (other.key === key ? { ...other, ...change } : other)));
  const save = useMutation({
    mutationFn: () => factoryApi.saveTestPlan(plan?.id ?? null, { ...head, sampling: head.sampling || null, reference: head.reference || null, good_id: good?.id ?? null, parameters: rows.map((test) => ({ name: test.name, kind: test.kind, unit: test.unit || null, method: test.method || null, is_critical: test.is_critical, minimum: test.kind === "number" && test.minimum !== "" ? Number(test.minimum) : null, maximum: test.kind === "number" && test.maximum !== "" ? Number(test.maximum) : null })) }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["factory"] }); toast.success("The test is saved."); onDone(); }, onError: failed("The test could not be saved."),
  });
  return (
    <Panel title={plan ? `Change ${plan.name}` : "New test"}>
      <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><Input required maxLength={160} value={head.name} onChange={(event) => set({ name: event.target.value })} /></Field>
          <Choose label="What it tests" value={head.stage} onChange={(stage) => set({ stage: stage as TestPlan["stage"] })} options={Object.entries(stages)} />
          <Field label="How the sample is taken"><Input maxLength={300} value={head.sampling} onChange={(event) => set({ sampling: event.target.value })} /></Field>
          <Field label="Standard or specification" hint="It is printed on the quality certificate."><Input maxLength={200} value={head.reference} onChange={(event) => set({ reference: event.target.value })} /></Field>
        </div>
        {good ? <p className="flex flex-wrap items-center gap-3">Only for <span className="font-medium">{good.name}</span><Button type="button" variant="outline" onClick={() => setGood(null)}>For every product</Button></p> : <GoodPicker label="Only for one product (empty: every product)" onPick={setGood} />}
        <div className="flex flex-wrap gap-x-6"><Check checked={head.is_required} onChange={(is_required) => set({ is_required })}>Has to pass before the lot is released</Check><Check checked={head.is_active} onChange={(is_active) => set({ is_active })}>In use</Check></div>
        <ul className="space-y-3">{rows.map((test) => (
          <li key={test.key} className="grid items-start gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="What is measured"><Input required maxLength={160} value={test.name} onChange={(event) => row(test.key, { name: event.target.value })} /></Field>
            <Choose label="The answer is" value={test.kind} onChange={(kind) => row(test.key, { kind: kind as Row["kind"] })} options={Object.entries(kinds)} />
            {test.kind === "number" ? <><Field label="Unit"><Input maxLength={40} value={test.unit} onChange={(event) => row(test.key, { unit: event.target.value })} /></Field><Amount label="Lowest allowed" min={-1000000} value={test.minimum} onChange={(minimum) => row(test.key, { minimum })} /><Amount label="Highest allowed" min={-1000000} value={test.maximum} onChange={(maximum) => row(test.key, { maximum })} /></> : null}
            <Field label="Method"><Input maxLength={200} value={test.method} onChange={(event) => row(test.key, { method: event.target.value })} /></Field>
            <Check checked={test.is_critical} onChange={(is_critical) => row(test.key, { is_critical })}>Blocks the lot when it fails</Check>
            <Button type="button" variant="ghost" className="justify-self-start" onClick={() => setRows((now) => now.filter((other) => other.key !== test.key))}><Trash2 aria-hidden="true" />Remove</Button>
          </li>))}</ul>
        <Button type="button" variant="outline" onClick={() => setRows((now) => [...now, { key: next++, name: "", kind: "number", unit: "", minimum: "", maximum: "", method: "", is_critical: true }])}><Plus aria-hidden="true" />Add a line</Button>
        <div className="flex flex-wrap gap-3"><Button disabled={save.isPending || rows.length === 0}>{save.isPending ? "Saving…" : "Save test"}</Button><Button type="button" variant="outline" onClick={onDone}>Back</Button></div>
      </form>
    </Panel>
  );
}
