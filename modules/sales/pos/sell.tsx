"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Minus, Pause, Plus, Search, ShoppingCart, Trash2, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { cn } from "@/lib/utils";
import { money, plain, pos, printPdf, totals, when, type CartBody, type CartLine, type Options, type Product, type Shift } from "./api";
import { kept, noConnection, useOnline } from "./offline";
import { Field, Problem, Rows } from "./parts";
import { PayDialog, type Done } from "./pay-dialog";

const clean = (value: string) => value.toLowerCase().trim();

export function Sell({ options, shift }: { options: Options; shift: Shift }) {
  const client = useQueryClient(), online = useOnline();
  const { register } = shift, scanFirst = register.business_type === "supermarket", serves = ["cafe", "restaurant"].includes(register.business_type);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState(register.customer_id);
  const [whole, setWhole] = useState("");
  const [held, setHeld] = useState<number>();
  const [text, setText] = useState(""), [category, setCategory] = useState<number | null>(null);
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [open, setOpen] = useState<"pay" | "hold" | "held" | null>(null), [cartShown, setCartShown] = useState(false);
  const [editing, setEditing] = useState<number | null>(null), [label, setLabel] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const search = useDeferredValue(clean(text));
  const scope = ["pos", getWorkspaceScopeKey()] as const;

  const all = useQuery({
    queryKey: [...scope, "all-products", register.id], staleTime: 5 * 60_000, refetchInterval: 10 * 60_000, retry: 1, networkMode: "always",
    queryFn: async () => {
      const found: Product[] = [];
      try {
        for (let page = 1, more = true; more && page <= 60; page++) { const part = await pos.products({ page }); found.push(...part.data); more = part.has_more; }
      } catch (failure) { const old = kept.read()?.products; if (noConnection(failure) && old?.length) return old; throw failure; }
      kept.write({ options, products: found });
      return found;
    },
  });
  const own = useQuery({ queryKey: [...scope, "own-prices", customer, category, search], enabled: online && customer !== register.customer_id, placeholderData: keepPreviousData, queryFn: async () => (await pos.products({ customer_id: customer, category_id: category ?? undefined, search: search || undefined })).data });
  const products = useMemo(() => {
    if (online && customer !== register.customer_id) return own.data ?? [];
    return (all.data ?? []).filter((one) => (!category || one.category_id === category) && (!search || clean(`${one.name} ${one.sku ?? ""} ${one.barcode ?? ""}`).includes(search)));
  }, [all.data, own.data, online, customer, register.customer_id, category, search]);
  const heldSales = useQuery({ queryKey: [...scope, "held"], queryFn: pos.held, enabled: online });
  const used = useMemo(() => new Set((all.data ?? []).map((one) => one.category_id)), [all.data]);

  const discount = Math.min(99, Math.max(0, Number(whole) || 0));
  const sum = totals(lines, discount);
  const count = lines.reduce((total, line) => total + (line.product.measured ? 1 : line.quantity), 0);
  const body: CartBody = { customer_id: customer, discount_percent: discount, lines: lines.map((line) => ({ product_id: line.product.product_id, quantity: line.quantity, discount_percent: line.discount })) };

  useEffect(() => { if (!open && !done && matchMedia("(min-width: 1024px)").matches) box.current?.focus(); }, [open, done]);

  function put(product: Product, quantity: number) {
    setError("");
    const now = lines.find((line) => line.product.product_id === product.product_id), next = Math.round(((now?.quantity ?? 0) + quantity) * 1000) / 1000;
    if (product.available !== null && next > product.available) { setError(`Only ${plain(product.available)} ${product.unit ?? ""} of ${product.name} in ${register.warehouse?.name ?? "the store"}.`); return; }
    setLines(now ? lines.map((line) => (line === now ? { ...line, product, quantity: next } : line)) : [...lines, { product, quantity: next, discount: 0 }]);
    setNotice(`${product.name}, ${plain(next)}`);
    if (product.measured && quantity === 1 && !now) setEditing(product.product_id);
  }
  const set = (id: number, next: Partial<CartLine>) => setLines((now) => now.map((line) => (line.product.product_id === id ? { ...line, ...next } : line)));

  async function scan(event: FormEvent) {
    event.preventDefault();
    const code = text.trim();
    if (!code) return;
    const here = (all.data ?? []).filter((one) => one.barcode === code || one.sku?.toLowerCase() === code.toLowerCase());
    if (here.length === 1 && customer === register.customer_id) { put(here[0], 1); setText(""); return; }
    if (online) {
      try { const found = await pos.barcode(code, customer); put(found, found.weighed ?? 1); setText(""); return; } catch (failure) { if (products.length !== 1) { setError(getErrorMessage(failure, "This barcode was not found.")); box.current?.select(); return; } }
    }
    // A label from the scale also works without a connection.
    const weighed = /^2\d{12}$/.test(code) ? (all.data ?? []).find((one) => one.barcode === code.slice(0, 7) && one.measured) : undefined;
    if (weighed) { put(weighed, Number(code.slice(7, 12)) / 1000); setText(""); } else if (products.length === 1) { put(products[0], 1); setText(""); } else setError("Nothing has this barcode.");
  }
  function empty() { setLines([]); setText(""); setWhole(""); setCustomer(register.customer_id); setHeld(undefined); setEditing(null); setCartShown(false); setNotice(""); setError(""); }
  async function hold(event: FormEvent) {
    event.preventDefault();
    try { await pos.hold(label.trim(), { lines, customer, discount }); if (held) await pos.dropHeld(held).catch(() => undefined); empty(); setLabel(""); setOpen(null); void heldSales.refetch(); } catch (failure) { setError(getErrorMessage(failure, "The sale could not be kept.")); }
  }

  if (done) return <Finished done={done} shift={shift} onNext={() => { setDone(null); empty(); void client.invalidateQueries({ queryKey: [...scope] }); }} />;

  const over = lines.some((line) => !(line.quantity > 0) || (line.product.available !== null && line.quantity > line.product.available) || (!line.product.measured && !Number.isInteger(line.quantity)));
  return (
    <div className="grid min-h-0 gap-4 lg:grid-cols-[minmax(0,1fr)_25rem]">
      <section aria-label="Products" className={cn("min-w-0 space-y-3", cartShown && "max-lg:hidden")}>
        <form onSubmit={(event) => void scan(event)} className="flex gap-2" role="search">
          <div className="relative flex-1">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input ref={box} className={cn("pl-10 text-base", scanFirst ? "h-14 text-lg" : "h-12")} value={text} onChange={(event) => setText(event.target.value)} maxLength={191} autoComplete="off" enterKeyHint="go" aria-label="Scan a barcode or search" placeholder="Scan a barcode or search" />
          </div>
          {serves && options.tables ? <Button asChild type="button" variant="outline" className="h-12"><Link href="/dashboard/hospitality/waiter-pos"><Utensils aria-hidden="true" />Tables</Link></Button> : null}
        </form>
        {options.categories.some((one) => used.has(one.id)) ? (
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categories">
            {[{ id: null, name: "All" }, ...options.categories.filter((one) => used.has(one.id))].map((one) => <Button key={one.id ?? 0} type="button" variant={category === one.id ? "default" : "outline"} aria-pressed={category === one.id} className="h-11 shrink-0" onClick={() => setCategory(one.id)}>{one.name}</Button>)}
          </div>
        ) : null}
        <Problem>{error || (all.isError ? getErrorMessage(all.error, "The products could not be loaded.") : "")}</Problem>
        <p role="status" className="sr-only">{notice}</p>
        {all.isPending ? <p role="status" className="py-8">Loading the products…</p> : products.length ? (
          <ul className={cn("grid gap-2", scanFirst ? "sm:grid-cols-2 xl:grid-cols-3" : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5")}>
            {products.slice(0, 120).map((one) => {
              const gone = one.available !== null && one.available <= 0, inCart = lines.find((line) => line.product.product_id === one.product_id)?.quantity;
              return (
                <li key={one.product_id}>
                  <button type="button" disabled={gone} onClick={() => put(one, 1)} className={cn("flex h-full w-full rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60", scanFirst ? "min-h-14 items-center gap-3" : "min-h-28 flex-col justify-between gap-3", inCart && "border-primary")}>
                    <span className={cn("line-clamp-2 font-medium", scanFirst && "flex-1")}>{one.name}</span>
                    <span className="flex w-full items-end justify-between gap-2 data-[row=true]:w-auto" data-row={scanFirst}>
                      <span className="text-sm tabular-nums"><strong className="text-base">{money(one.unit_price * (1 + one.tax_percent / 100) * (1 - one.discount_percent / 100))}</strong>{one.measured ? ` / ${one.unit}` : ""}<span className="block text-xs text-muted-foreground">{gone ? "Out of stock" : one.available === null ? "" : `${plain(one.available)} left`}</span></span>
                      {inCart ? <span className="rounded-md bg-primary px-2 py-0.5 text-sm font-semibold tabular-nums text-primary-foreground">{plain(inCart)}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <p className="py-8 text-muted-foreground">{all.data?.length ? "Nothing matches this search." : "No product is ready to be sold here. A product needs to be published, with a price in birr and stock in this store."}</p>}
        {products.length > 120 ? <p className="text-sm text-muted-foreground">Showing 120 of {products.length}. Type a name to find the others.</p> : null}
      </section>

      <section aria-label="This sale" className={cn("flex min-w-0 flex-col rounded-xl border bg-card lg:sticky lg:top-0 lg:max-h-[calc(100dvh-7rem)]", !cartShown && "max-lg:hidden")}>
        <header className="flex items-center gap-2 border-b p-3">
          <Button type="button" size="icon" variant="ghost" className="size-11 lg:hidden" aria-label="Back to the products" onClick={() => setCartShown(false)}><ArrowLeft aria-hidden="true" /></Button>
          <NativeSelect aria-label="Customer" className="h-11 w-full" value={customer} onChange={(event) => setCustomer(Number(event.target.value))} disabled={!online}>
            {!options.customers.some((one) => one.id === register.customer_id) ? <NativeSelectOption value={register.customer_id}>{register.customer?.name ?? "Walk-in customer"}</NativeSelectOption> : null}
            {options.customers.map((one) => <NativeSelectOption key={one.id} value={one.id}>{one.name}</NativeSelectOption>)}
          </NativeSelect>
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Empty the sale" disabled={!lines.length} onClick={empty}><Trash2 aria-hidden="true" /></Button>
        </header>
        <ul className="min-h-32 flex-1 divide-y overflow-y-auto px-3">
          {lines.map(({ product, quantity, discount: off }) => (
            <li key={product.product_id} className="py-3">
              <div className="flex items-center gap-2">
                <button type="button" className="min-h-11 min-w-0 flex-1 text-left" aria-expanded={editing === product.product_id} onClick={() => setEditing(editing === product.product_id ? null : product.product_id)}>
                  <span className="block truncate font-medium">{product.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{money(product.unit_price)}{off ? `, less ${plain(off)}%` : ""}</span>
                </button>
                {product.measured ? <span className="tabular-nums">{plain(quantity)} {product.unit}</span> : (
                  <span className="flex items-center">
                    <Button type="button" size="icon" variant="outline" className="size-11" aria-label={`One ${product.name} less`} onClick={() => (quantity <= 1 ? setLines(lines.filter((line) => line.product !== product)) : set(product.product_id, { quantity: quantity - 1 }))}>{quantity <= 1 ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}</Button>
                    <span className="w-10 text-center font-semibold tabular-nums">{plain(quantity)}</span>
                    <Button type="button" size="icon" variant="outline" className="size-11" aria-label={`One ${product.name} more`} onClick={() => put(product, 1)}><Plus aria-hidden="true" /></Button>
                  </span>
                )}
                <span className="w-20 text-right font-medium tabular-nums">{money(quantity * product.unit_price * (1 - product.discount_percent / 100) * (1 - off / 100))}</span>
              </div>
              {editing === product.product_id ? (
                <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  <Field label={product.measured ? `Quantity (${product.unit})` : "Quantity"} type="number" inputMode="decimal" min={0} step={product.measured ? "0.001" : 1} autoFocus={product.measured} value={quantity || ""} onChange={(event) => set(product.product_id, { quantity: Number(event.target.value) })} />
                  <Field label="Discount %" type="number" inputMode="decimal" min={0} max={100} step="any" value={off || ""} onChange={(event) => set(product.product_id, { discount: Math.min(100, Math.max(0, Number(event.target.value))) })} />
                  <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`Remove ${product.name}`} onClick={() => setLines(lines.filter((line) => line.product !== product))}><Trash2 aria-hidden="true" /></Button>
                  {product.available !== null && quantity > product.available ? <p role="alert" className="col-span-3 text-sm text-destructive">Only {plain(product.available)} {product.unit} left.</p> : null}
                </div>
              ) : null}
            </li>
          ))}
          {!lines.length ? <li className="py-8 text-sm text-muted-foreground">Scan or choose the first item.</li> : null}
        </ul>
        <footer className="space-y-3 border-t p-3">
          <div className="flex items-center justify-between gap-3 text-sm"><label htmlFor="pos-whole">Discount on everything, %</label><Input id="pos-whole" type="number" inputMode="decimal" min={0} max={99} step="any" className="h-11 w-20 text-right" value={whole} onChange={(event) => setWhole(event.target.value)} /></div>
          <Rows rows={[["Before VAT", money(sum.subtotal - sum.discount_total)], ...(sum.discount_total ? [["Discount given", money(sum.discount_total)] as [string, string]] : []), ["VAT", money(sum.tax_total)]]} />
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-14" disabled={!online || (!lines.length && !heldSales.data?.length)} onClick={() => setOpen(lines.length ? "hold" : "held")}><Pause aria-hidden="true" />{lines.length ? "Hold" : `Held (${heldSales.data?.length ?? 0})`}</Button>
            <Button type="button" className="h-14 flex-1 text-lg tabular-nums" disabled={!lines.length || over || sum.total <= 0} onClick={() => setOpen("pay")}>Pay {money(sum.total)}</Button>
          </div>
        </footer>
      </section>

      {!cartShown ? (
        <div className="sticky -bottom-4 z-20 -mx-4 border-t bg-background p-3 pr-20 sm:-bottom-6 lg:hidden">
          <Button type="button" className="h-14 w-full justify-between text-lg tabular-nums" onClick={() => setCartShown(true)}><span className="flex items-center gap-2"><ShoppingCart aria-hidden="true" />{lines.length ? `${plain(count)} item${count === 1 ? "" : "s"}` : "Nothing yet"}</span>{money(sum.total)}</Button>
        </div>
      ) : null}

      {open === "pay" ? <PayDialog cart={body} online={online} local={sum} limit={options.my_discount_limit} walkIn={customer === register.customer_id} held={held}
        later={{ shift_id: shift.id, customer_id: customer, discount_percent: discount, total: sum.total, lines: lines.map(({ product, quantity, discount: off }) => ({ product_id: product.product_id, quantity, discount_percent: off, unit_price: product.unit_price, list_discount: product.discount_percent })) }}
        onDone={(value) => { setOpen(null); setDone(value); }} onClose={() => setOpen(null)} /> : null}
      <Dialog open={open === "hold"} onOpenChange={(value) => setOpen(value ? "hold" : null)}>
        <DialogContent><DialogHeader><DialogTitle>Hold this sale</DialogTitle><DialogDescription>It waits at this till. The goods are not reserved.</DialogDescription></DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => void hold(event)}><Field label="Name to find it by" required maxLength={120} autoFocus value={label} onChange={(event) => setLabel(event.target.value)} /><Problem>{error}</Problem><Button className="h-12">Hold</Button></form></DialogContent>
      </Dialog>
      <Dialog open={open === "held"} onOpenChange={(value) => setOpen(value ? "held" : null)}>
        <DialogContent><DialogHeader><DialogTitle>Held sales</DialogTitle><DialogDescription>Choose one to go on with it.</DialogDescription></DialogHeader>
          <ul className="divide-y">{heldSales.data?.map((one) => <li key={one.id} className="flex items-center gap-2 py-2"><button type="button" className="min-h-11 flex-1 text-left" onClick={() => { setLines(one.cart.lines); setCustomer(one.cart.customer ?? register.customer_id); setWhole(one.cart.discount ? String(one.cart.discount) : ""); setHeld(one.id); setOpen(null); }}><span className="block font-medium">{one.label}</span><span className="text-sm text-muted-foreground">{one.cart.lines.length} item(s), {when(one.created_at)}</span></button>
            <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`Delete ${one.label}`} onClick={() => void pos.dropHeld(one.id).then(() => heldSales.refetch())}><Trash2 aria-hidden="true" /></Button></li>)}</ul></DialogContent>
      </Dialog>
    </div>
  );
}

function Finished({ done, shift, onNext }: { done: Done; shift: Shift; onNext: () => void }) {
  const sale = "sale" in done ? done.sale : null, change = "sale" in done ? done.sale.change ?? 0 : done.change, total = sale?.total ?? ("waiting" in done ? done.waiting.total : 0);
  const [number, setNumber] = useState(""), [saved, setSaved] = useState(false), [error, setError] = useState("");
  const paper = shift.register.receipt_size;
  const print = (size: "80mm" | "a4") => void printPdf(`receipts/${sale!.receipt_id}/pdf`, size).catch((failure) => setError(getErrorMessage(failure, "The receipt could not be printed. It is in Receipts.")));
  return (
    <section aria-label="Sale finished" className="mx-auto w-full max-w-lg space-y-5 rounded-xl border bg-card p-6">
      <div role="status"><h2 className="text-xl font-semibold">{sale ? "Sale finished" : "Sale kept on this device"}</h2><p className="text-sm text-muted-foreground">{sale?.receipt_number ?? "It is sent when the connection is back. The receipt can be printed then."}</p></div>
      <Rows rows={[["Total", money(total)], ["Change", money(change), true]]} />
      {sale ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="h-12" onClick={() => print(paper)}>Print receipt</Button><Button variant="outline" className="h-12" onClick={() => print(paper === "a4" ? "80mm" : "a4")}>{paper === "a4" ? "On the small roll" : "On A4"}</Button></div>
          {shift.register.fiscal_machine_number ? (
            <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); setError(""); pos.fiscalNumber(sale.receipt_id, number.trim()).then(() => setSaved(true)).catch((failure) => setError(getErrorMessage(failure, "The number could not be saved."))); }}>
              <Field className="flex-1" label="Number on the fiscal machine’s receipt" required maxLength={80} value={number} onChange={(event) => { setNumber(event.target.value); setSaved(false); }} /><Button variant="outline" className="h-11">{saved ? "Saved" : "Save"}</Button>
            </form>
          ) : null}
        </>
      ) : null}
      <Problem>{error}</Problem>
      <Button autoFocus className="h-14 w-full text-lg" onClick={onNext}>Next customer</Button>
    </section>
  );
}
