"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { getErrorMessage } from "@/lib/errors";
import { ProductionShell } from "@/modules/production/components/production-shell";
import { factoryApi, useFactory, type FactoryGood, type FactoryOptions, type Recipe, type RecipeCost, type RecipeItem, type RecipeKind } from "./api";
import { Amount, AskFirst, Check, Choose, Facts, failed, Field, GoodPicker, money, num, Pages, Panel, StateBadge } from "./parts";

const path = "/dashboard/production/boms";
const states = { draft: "Draft", active: "In use", archived: "Old version" };
const kinds: Record<RecipeKind, string> = { make: "Made here", pack: "Packed from bulk or single pieces", subcontract: "Made by another company", phantom: "A mix that is used at once and never stored" };
const shortKinds: Record<RecipeKind, string> = { make: "Made here", pack: "Packed", subcontract: "Made outside", phantom: "Mix, not stored" };
const roles = { input: "Material", co_product: "Made together (shares the cost)", by_product: "By-product (lowers the cost)" };

export default function RecipesPage() {
  const router = useRouter();
  const chosen = Number(useSearchParams().get("recipe")) || null;
  const [editing, setEditing] = useState<Recipe | "new" | null>(null);
  const writes = usePermissions().hasAnyPermission(["manage_bom", "manage_production_boms", "manage_production"]);
  const options = useFactory();
  const open = (id: number | null) => { setEditing(null); router.push(id ? `${path}?recipe=${id}` : path); };

  return (
    <ProductionShell title="Recipes" description="What goes into a product, what comes out besides it, which steps it takes and what it should cost."
      actions={chosen || editing ? <Button variant="outline" onClick={() => open(null)}><ArrowLeft aria-hidden="true" />All recipes</Button> : writes ? <Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />New recipe</Button> : null}>
      {options.isError ? <p role="alert">{getErrorMessage(options.error, "The recipes could not be opened.")}</p> : !options.data ? <p role="status">Loading…</p>
        : editing ? <RecipeForm key={editing === "new" ? "new" : editing.id} recipe={editing === "new" ? null : editing} options={options.data} onSaved={open} onCancel={() => setEditing(null)} />
          : chosen ? <RecipeDetail id={chosen} writes={writes} onEdit={setEditing} onOpen={open} /> : <RecipeList onOpen={open} />}
    </ProductionShell>
  );
}

function RecipeList({ onOpen }: { onOpen: (id: number) => void }) {
  const [filters, setFilters] = useState({ search: "", status: "" });
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["factory", "recipes", filters, page], queryFn: () => factoryApi.recipes({ search: filters.search || undefined, status: filters.status || undefined, page }), placeholderData: (previous) => previous });
  const set = (change: Partial<typeof filters>) => { setFilters((now) => ({ ...now, ...change })); setPage(1); };
  return (
    <Panel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Search"><Input type="search" value={filters.search} placeholder="Product or recipe code" onChange={(event) => set({ search: event.target.value })} /></Field>
        <Choose label="State" value={filters.status} onChange={(status) => set({ status })} empty="Any" options={Object.entries(states)} />
      </div>
      {list.isError ? <p role="alert">{getErrorMessage(list.error, "The recipes could not be loaded.")}</p> : !list.data ? <p role="status">Loading recipes…</p> : list.data.data.length === 0 ? <p className="py-8 text-center text-muted-foreground">{filters.search || filters.status ? "No recipe matches this choice." : "No recipes yet. Make one for the first product of the factory."}</p> : (
        <Table>
          <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Recipe</TableHead><TableHead>Kind</TableHead><TableHead className="text-right">One batch gives</TableHead><TableHead className="text-right">Materials</TableHead><TableHead className="text-right">Steps</TableHead><TableHead>State</TableHead></TableRow></TableHeader>
          <TableBody>{list.data.data.map((recipe) => (
            <TableRow key={recipe.id}>
              <TableCell>{recipe.good ? <button type="button" className="min-h-11 text-left font-medium underline underline-offset-4" onClick={() => onOpen(recipe.id)}>{recipe.good.name}</button> : <span>{recipe.product?.name ?? recipe.name} <span className="text-sm text-muted-foreground">(older recipe, make a new one)</span></span>}</TableCell>
              <TableCell>{recipe.code}</TableCell><TableCell>{shortKinds[recipe.kind]}</TableCell><TableCell className="text-right tabular-nums">{num(recipe.batch_quantity)} {recipe.uom ?? recipe.good?.uom}</TableCell>
              <TableCell className="text-right tabular-nums">{recipe.items_count}</TableCell><TableCell className="text-right tabular-nums">{recipe.operations_count}</TableCell><TableCell><StateBadge value={recipe.status} names={states} /></TableCell>
            </TableRow>))}</TableBody>
        </Table>
      )}
      {list.data ? <Pages page={page} last={list.data.last_page} onPage={setPage} /> : null}
    </Panel>
  );
}

function RecipeDetail({ id, writes, onEdit, onOpen }: { id: number; writes: boolean; onEdit: (recipe: Recipe) => void; onOpen: (id: number | null) => void }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["factory", "recipe", id], queryFn: () => factoryApi.recipe(id) });
  const act = useMutation({
    mutationFn: (action: "activate" | "version") => factoryApi.recipeAct(id, action),
    onSuccess: (answer, action) => { void client.invalidateQueries({ queryKey: ["factory"] }); toast.success(action === "activate" ? "New orders use this recipe from now on." : `Version ${answer.data.version} is a draft you can change.`); if (action === "version") onOpen(answer.data.id); },
    onError: failed("The recipe could not be changed."),
  });
  const remove = useMutation({ mutationFn: () => factoryApi.deleteRecipe(id), onSuccess: () => { void client.invalidateQueries({ queryKey: ["factory", "recipes"] }); toast.success("The recipe is deleted."); onOpen(null); }, onError: failed("The recipe could not be deleted.") });
  if (query.isError) return <p role="alert">{getErrorMessage(query.error, "The recipe could not be opened.")}</p>;
  if (!query.data) return <p role="status">Loading the recipe…</p>;
  const { data: recipe, cost } = query.data;
  const groups = (Object.keys(roles) as RecipeItem["role"][]).map((role) => [role, recipe.items.filter((item) => item.role === role)] as const).filter(([, items]) => items.length > 0);

  return (
    <div className="space-y-6">
      <Panel title={recipe.name} about={`${recipe.code}, version ${recipe.version}`} action={
        <div className="flex flex-wrap items-center gap-2"><StateBadge value={recipe.status} names={states} />
          {writes && recipe.status === "draft" ? <><Button variant="outline" onClick={() => onEdit(recipe)}>Change</Button><Button disabled={act.isPending} onClick={() => act.mutate("activate")}>Put in use</Button><AskFirst title="Delete this draft?" about="It was never used, so nothing else changes." action="Delete" onYes={() => remove.mutate()}><Button variant="ghost" disabled={remove.isPending}>Delete</Button></AskFirst></> : null}
          {writes && recipe.status !== "draft" && recipe.good_id ? <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate("version")}>New version</Button> : null}
        </div>}>
        <Facts items={[["Kind", kinds[recipe.kind]], ["One batch gives", `${num(recipe.batch_quantity)} ${recipe.uom ?? ""}`], ["Good out of 100", `${num(recipe.expected_yield_percent)} %`], ["Keeps for", recipe.shelf_life_days ? `${recipe.shelf_life_days} days` : "Not set"], ["In use from", recipe.effective_from?.slice(0, 10) ?? "—"], ...(cost ? [["One unit should cost", <span key="c" className="text-lg">{money(cost.unit)}</span>] as [string, React.ReactNode]] : [])]} />
        {recipe.notes ? <p className="max-w-prose whitespace-pre-line text-sm">{recipe.notes}</p> : null}
      </Panel>
      {groups.map(([role, items]) => (
        <Panel key={role} title={role === "input" ? "Materials for one batch" : role === "co_product" ? "Made together with it" : "By-products"}>
          <Table>
            <TableHeader><TableRow><TableHead>Goods</TableHead><TableHead className="text-right">Quantity</TableHead>{role === "input" ? <><TableHead className="text-right">Lost while working</TableHead><TableHead>Taken from the store</TableHead></> : role === "co_product" ? <TableHead className="text-right">Share of the cost</TableHead> : null}<TableHead>Note</TableHead></TableRow></TableHeader>
            <TableBody>{items.map((item) => <TableRow key={item.id}><TableCell>{item.good?.name}{item.is_critical ? <span className="ml-2 text-sm text-muted-foreground">(no start without it)</span> : null}</TableCell><TableCell className="text-right tabular-nums">{num(item.quantity_per_unit, 6)} {item.uom}</TableCell>{role === "input" ? <><TableCell className="text-right tabular-nums">{num(item.scrap_percent)} %</TableCell><TableCell>{item.issue_method === "backflush" ? "By itself, with what is made" : "By the storekeeper"}</TableCell></> : role === "co_product" ? <TableCell className="text-right tabular-nums">{num(item.cost_share_percent)} %</TableCell> : null}<TableCell>{item.notes || "—"}</TableCell></TableRow>)}</TableBody>
          </Table>
        </Panel>
      ))}
      {recipe.operations.length > 0 ? (
        <Panel title="Steps">
          <ol className="divide-y">{recipe.operations.map((step, index) => <li key={step.id} className="grid gap-1 py-3 sm:grid-cols-[2rem_1fr_auto]"><span className="tabular-nums text-muted-foreground">{index + 1}</span><div><p className="font-medium">{step.name}</p>{step.instructions ? <p className="max-w-prose whitespace-pre-line text-sm">{step.instructions}</p> : null}</div><p className="text-sm text-muted-foreground">{step.line?.name ?? "No work centre"}, {num(step.setup_minutes)} min to prepare, {num(step.run_minutes)} min for a batch</p></li>)}</ol>
        </Panel>
      ) : null}
      {cost ? <CostPanel cost={cost} unit={recipe.uom ?? "unit"} /> : null}
    </div>
  );
}

function CostPanel({ cost, unit }: { cost: RecipeCost; unit: string }) {
  const rows: [string, number][] = [["Materials", cost.materials], ["Labour", cost.labour], ["Machines", cost.machine], ["Factory overhead", cost.overhead], ["Less by-products", -cost.by_products]];
  return (
    <Panel title="What one batch should cost" about="Materials at what they cost in the store now, work at the hourly rates of the work centres.">
      <div className="grid gap-6 lg:grid-cols-2">
        <table className="w-full max-w-md self-start text-sm"><tbody>{rows.filter(([, value]) => value !== 0).map(([label, value]) => <tr key={label}><th scope="row" className="py-1.5 text-left font-normal">{label}</th><td className="text-right tabular-nums">{money(value)}</td></tr>)}{cost.co_product_share > 0 ? <tr><th scope="row" className="py-1.5 text-left font-normal">Carried by products made together</th><td className="text-right tabular-nums">{num(cost.co_product_share)} %</td></tr> : null}<tr className="border-t font-semibold"><th scope="row" className="py-2 text-left">For 1 {unit}</th><td className="text-right tabular-nums">{money(cost.unit)}</td></tr></tbody></table>
        <Table><TableHeader><TableRow><TableHead>Material</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Cost</TableHead></TableRow></TableHeader><TableBody>{cost.lines.map((line) => <TableRow key={line.good_id}><TableCell>{line.name}{line.unit_cost === 0 ? <span className="text-sm text-muted-foreground"> (no cost known)</span> : null}</TableCell><TableCell className="text-right tabular-nums">{num(line.quantity)} {line.unit}</TableCell><TableCell className="text-right tabular-nums">{money(line.cost)}</TableCell></TableRow>)}</TableBody></Table>
      </div>
    </Panel>
  );
}

type Row = { key: string; good: Pick<FactoryGood, "id" | "name" | "uom" | "purchase_uom" | "conversion_factor">; role: RecipeItem["role"]; quantity: string; uom: string; scrap_percent: string; issue_method: RecipeItem["issue_method"]; cost_share_percent: string; is_critical: boolean; notes: string };
type Step = { key: string; name: string; production_line_id: string; setup_minutes: string; run_minutes: string; quality_plan_id: string; instructions: string };
let next = 0;
const key = () => `row-${next++}`;

function RecipeForm({ recipe, options, onSaved, onCancel }: { recipe: Recipe | null; options: FactoryOptions; onSaved: (id: number) => void; onCancel: () => void }) {
  const client = useQueryClient();
  const [good, setGood] = useState<{ id: number; name: string; uom: string } | null>(recipe?.good ?? null);
  const [head, setHead] = useState({ kind: recipe?.kind ?? "make", batch_quantity: recipe ? String(Number(recipe.batch_quantity)) : "1", expected_yield_percent: recipe ? String(Number(recipe.expected_yield_percent)) : "100", shelf_life_days: String(recipe?.shelf_life_days ?? ""), notes: recipe?.notes ?? "" });
  const [items, setItems] = useState<Row[]>(() => recipe?.items.filter((item) => item.good).map((item) => ({ key: key(), good: item.good!, role: item.role, quantity: String(Number(item.quantity_per_unit)), uom: item.uom, scrap_percent: String(Number(item.scrap_percent)), issue_method: item.issue_method, cost_share_percent: String(Number(item.cost_share_percent)), is_critical: item.is_critical, notes: item.notes ?? "" })) ?? []);
  const [steps, setSteps] = useState<Step[]>(() => recipe?.operations.map((step) => ({ key: key(), name: step.name, production_line_id: String(step.production_line_id ?? ""), setup_minutes: String(Number(step.setup_minutes)), run_minutes: String(Number(step.run_minutes)), quality_plan_id: String(step.quality_plan_id ?? ""), instructions: step.instructions ?? "" })) ?? []);
  const set = (change: Partial<typeof head>) => setHead((now) => ({ ...now, ...change }));
  const item = (id: string, change: Partial<Row>) => setItems((now) => now.map((row) => (row.key === id ? { ...row, ...change } : row)));
  const step = (id: string, change: Partial<Step>) => setSteps((now) => now.map((row) => (row.key === id ? { ...row, ...change } : row)));
  const move = (index: number, by: number) => setSteps((now) => { const copy = [...now]; const [taken] = copy.splice(index, 1); copy.splice(index + by, 0, taken); return copy; });
  const save = useMutation({
    mutationFn: () => factoryApi.saveRecipe(recipe?.id ?? null, {
      good_id: good?.id, kind: head.kind, batch_quantity: Number(head.batch_quantity), expected_yield_percent: Number(head.expected_yield_percent) || 100, shelf_life_days: Number(head.shelf_life_days) || null, notes: head.notes || null,
      items: items.map((row) => ({ good_id: row.good.id, role: row.role, quantity: Number(row.quantity), uom: row.uom, scrap_percent: Number(row.scrap_percent) || 0, issue_method: row.issue_method, cost_share_percent: row.role === "co_product" ? Number(row.cost_share_percent) || 0 : 0, is_critical: row.is_critical, notes: row.notes || null })),
      operations: steps.map((row) => ({ name: row.name, production_line_id: Number(row.production_line_id) || null, setup_minutes: Number(row.setup_minutes) || 0, run_minutes: Number(row.run_minutes) || 0, quality_plan_id: Number(row.quality_plan_id) || null, instructions: row.instructions || null })),
    }),
    onSuccess: (answer) => { void client.invalidateQueries({ queryKey: ["factory"] }); toast.success("The recipe is saved."); onSaved(answer.data.id); },
    onError: failed("The recipe could not be saved."),
  });

  return (
    <form className="space-y-6" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <Panel title={recipe ? `Change ${recipe.name}` : "New recipe"}>
        {good ? <p className="flex flex-wrap items-center gap-3"><span className="font-medium">{good.name}</span>{recipe ? null : <Button type="button" variant="outline" onClick={() => setGood(null)}>Choose another product</Button>}</p> : <GoodPicker label="Product, by name, code or barcode" onPick={setGood} />}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Choose label="Kind" value={head.kind} onChange={(kind) => set({ kind: kind as RecipeKind })} options={Object.entries(kinds)} />
          <Amount label={`One batch gives${good ? ` (${good.uom})` : ""}`} required value={head.batch_quantity} onChange={(batch_quantity) => set({ batch_quantity })} hint="The materials below are for this much." />
          <Amount label="Good out of 100" max={100} value={head.expected_yield_percent} onChange={(expected_yield_percent) => set({ expected_yield_percent })} hint="Less than 100 when some is always lost." />
          <Amount label="Keeps for (days)" value={head.shelf_life_days} onChange={(shelf_life_days) => set({ shelf_life_days })} hint="Sets the expiry date of each lot." />
        </div>
      </Panel>
      <Panel title="Materials and other products">
        <GoodPicker label="Add goods by name, code or barcode" onPick={(picked) => setItems((now) => [...now, { key: key(), good: picked, role: "input", quantity: "", uom: picked.uom, scrap_percent: "0", issue_method: "manual", cost_share_percent: "", is_critical: false, notes: "" }])} />
        <ul className="space-y-4">{items.map((row) => (
          <li key={row.key} className="space-y-3 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-3"><p className="font-medium">{row.good.name}</p><Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove ${row.good.name}`} onClick={() => setItems((now) => now.filter((other) => other.key !== row.key))}><Trash2 aria-hidden="true" /></Button></div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Amount label="Quantity for one batch" required value={row.quantity} onChange={(quantity) => item(row.key, { quantity })} />
              <Choose label="Unit" value={row.uom} onChange={(uom) => item(row.key, { uom })} options={[[row.good.uom, row.good.uom], ...(row.good.purchase_uom && row.good.purchase_uom !== row.good.uom ? [[row.good.purchase_uom, `${row.good.purchase_uom} (${num(row.good.conversion_factor)} ${row.good.uom})`] as [string, string]] : [])]} />
              <Choose label="It is" value={row.role} onChange={(role) => item(row.key, { role: role as Row["role"] })} options={Object.entries(roles)} />
              {row.role === "input" ? <>
                <Amount label="Lost while working (%)" max={100} value={row.scrap_percent} onChange={(scrap_percent) => item(row.key, { scrap_percent })} />
                <Choose label="Taken from the store" value={row.issue_method} onChange={(method) => item(row.key, { issue_method: method as Row["issue_method"] })} options={[["manual", "By the storekeeper"], ["backflush", "By itself, with what is made"]]} />
                <Check checked={row.is_critical} onChange={(is_critical) => item(row.key, { is_critical })}>No start without it</Check>
              </> : row.role === "co_product" ? <Amount label="Share of the cost (%)" max={99.99} value={row.cost_share_percent} onChange={(cost_share_percent) => item(row.key, { cost_share_percent })} /> : null}
              <Field label="Note"><Input maxLength={500} value={row.notes} onChange={(event) => item(row.key, { notes: event.target.value })} /></Field>
            </div>
          </li>))}</ul>
      </Panel>
      <Panel title="Steps" about="Each step becomes a job card. Its time and the rates of its work centre make the cost of the work." action={<Button type="button" variant="outline" onClick={() => setSteps((now) => [...now, { key: key(), name: "", production_line_id: "", setup_minutes: "0", run_minutes: "0", quality_plan_id: "", instructions: "" }])}><Plus aria-hidden="true" />Add a step</Button>}>
        <ol className="space-y-4">{steps.map((row, index) => (
          <li key={row.key} className="space-y-3 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-2"><p className="font-medium">Step {index + 1}</p><div className="flex"><Button type="button" variant="ghost" size="icon" className="size-11" disabled={index === 0} aria-label="Move up" onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button><Button type="button" variant="ghost" size="icon" className="size-11" disabled={index === steps.length - 1} aria-label="Move down" onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button><Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Remove this step" onClick={() => setSteps((now) => now.filter((other) => other.key !== row.key))}><Trash2 aria-hidden="true" /></Button></div></div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="What is done"><Input required maxLength={160} value={row.name} onChange={(event) => step(row.key, { name: event.target.value })} /></Field>
              <Choose label="Work centre" value={row.production_line_id} onChange={(production_line_id) => step(row.key, { production_line_id })} empty="None" options={options.lines.map((line) => [line.id, line.name])} />
              <Choose label="Test to pass" value={row.quality_plan_id} onChange={(quality_plan_id) => step(row.key, { quality_plan_id })} empty="None" options={options.plans.map((plan) => [plan.id, plan.name])} />
              <Amount label="Minutes to prepare" value={row.setup_minutes} onChange={(setup_minutes) => step(row.key, { setup_minutes })} />
              <Amount label="Minutes for one batch" value={row.run_minutes} onChange={(run_minutes) => step(row.key, { run_minutes })} />
            </div>
            <Field label="Instructions for the worker"><Textarea rows={2} maxLength={4000} value={row.instructions} onChange={(event) => step(row.key, { instructions: event.target.value })} /></Field>
          </li>))}</ol>
      </Panel>
      <Field label="Notes"><Textarea rows={2} maxLength={2000} value={head.notes} onChange={(event) => set({ notes: event.target.value })} /></Field>
      <div className="flex flex-wrap gap-3"><Button disabled={save.isPending || !good}>{save.isPending ? "Saving…" : "Save recipe"}</Button><Button type="button" variant="outline" onClick={onCancel}>Back</Button></div>
    </form>
  );
}
