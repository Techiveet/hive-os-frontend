"use client";

import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Barcode, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import http from "@/modules/shared/api/http";

const endpoint = "/sales/register";
const money = new Intl.NumberFormat("en-ET", { style: "currency", currency: "ETB" });
const paymentLabels = { cash: "Cash", card: "Card", telebirr: "Telebirr" } as const;

type PaymentMethod = keyof typeof paymentLabels;
type Option = { id: number; name: string; code: string };
type Product = { product_id: number; name: string; barcode: string; available: number; unit_price: number };
type CartLine = Product & { quantity: number };

type Cart = {
  warehouse_id: number;
  customer_id: number;
  lines: { product_id: number; quantity: number }[];
};

type PricedCart = {
  warehouse: string;
  customer: string;
  lines: { product_id: number; description: string; quantity: number; unit_price: number; discount_percent: number; tax_percent: number }[];
  subtotal: number;
  discount_total: number;
  tax_total: number;
  total: number;
};

type Quote = PricedCart & { quote_token: string; cash_payment_limit: number };
type Attempt = Cart & { quote_token: string; request_id: string; payment_method: PaymentMethod; payment_reference: string | null };
type Receipt = PricedCart & {
  receipt_number: string;
  sales_order_number: string;
  issued_at: string;
  payment_method: PaymentMethod;
  payment_reference: string | null;
};

function errorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError<{ message?: string; errors?: Record<string, string[]> }>(error)) return fallback;
  const body = error.response?.data;
  return (body?.errors && Object.values(body.errors).flat()[0]) || body?.message || fallback;
}

function recoveryStorageKey() {
  let cashier = "";
  try {
    cashier = String(JSON.parse(localStorage.getItem("hive_user") || "{}")?.id ?? "");
  } catch {
    // Session recovery is still scoped to the current Hive workspace and tab.
  }
  return `retail-register:${getWorkspaceScopeKey()}:${cashier}`;
}

function restoreAttempt(): Attempt | null {
  try {
    return JSON.parse(sessionStorage.getItem(recoveryStorageKey()) || "null") as Attempt | null;
  } catch {
    return null;
  }
}

function saveAttempt(attempt: Attempt | null) {
  try {
    if (attempt) sessionStorage.setItem(recoveryStorageKey(), JSON.stringify(attempt));
    else sessionStorage.removeItem(recoveryStorageKey());
  } catch {
    // Keep the retry available in memory if the browser restricts storage.
  }
}

function SaleTotals({ sale }: { sale: PricedCart }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm tabular-nums">
      <dt>Subtotal</dt><dd>{money.format(sale.subtotal)}</dd>
      <dt>Discount</dt><dd>{money.format(sale.discount_total)}</dd>
      <dt>Tax</dt><dd>{money.format(sale.tax_total)}</dd>
      <dt className="border-t pt-2 text-base font-semibold">Total</dt>
      <dd className="border-t pt-2 text-base font-semibold">{money.format(sale.total)}</dd>
    </dl>
  );
}

export default function RetailRegisterPage() {
  const queryClient = useQueryClient();
  const barcodeInput = useRef<HTMLInputElement>(null);
  const [warehouse, setWarehouse] = useState("");
  const [customer, setCustomer] = useState("");
  const [barcode, setBarcode] = useState("");
  const [lines, setLines] = useState<CartLine[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const recoveryKey = ["retail-register-recovery", recoveryStorageKey()] as const;
  const recovery = useQuery({
    queryKey: recoveryKey,
    queryFn: restoreAttempt,
    staleTime: Infinity,
  });
  const attempt = recovery.data ?? null;
  const saveRecovery = (value: Attempt | null) => {
    saveAttempt(value);
    queryClient.setQueryData(recoveryKey, value);
  };

  const options = useQuery({
    queryKey: ["retail-register-options", getWorkspaceScopeKey()],
    queryFn: async () => (await http.get<{ data: { warehouses: Option[]; customers: Option[] } }>(`${endpoint}/options`)).data.data,
  });
  const scan = useMutation({
    mutationFn: async (value: string) => (await http.get<{ data: Product }>(`${endpoint}/barcode`, {
      params: { warehouse_id: Number(warehouse), customer_id: Number(customer), barcode: value },
    })).data.data,
    onSuccess: (product) => {
      const current = lines.find((line) => line.product_id === product.product_id);
      const quantity = (current?.quantity ?? 0) + 1;
      if (quantity > product.available) {
        setError(`Only ${product.available} available at this warehouse for ${product.name}.`);
        return;
      }
      setLines((cart) => current
        ? cart.map((line) => line.product_id === product.product_id ? { ...product, quantity } : line)
        : [...cart, { ...product, quantity }]);
      setBarcode("");
      setQuote(null);
      setNotice(`Added ${product.name}.`);
    },
    onError: (failure) => setError(errorMessage(failure, "The barcode could not be looked up.")),
    onSettled: () => requestAnimationFrame(() => {
      barcodeInput.current?.focus();
      barcodeInput.current?.select();
    }),
  });
  const review = useMutation({
    mutationFn: async (cart: Cart) => (await http.post<{ data: Quote }>(`${endpoint}/quote`, cart)).data.data,
    onSuccess: (nextQuote) => {
      setQuote(nextQuote);
      if (nextQuote.total > nextQuote.cash_payment_limit && method === "cash") setMethod("card");
    },
    onError: (failure) => setError(errorMessage(failure, "The sale could not be priced.")),
  });
  const checkout = useMutation({
    mutationFn: async (value: Attempt) => (await http.post<{ data: Receipt }>(`${endpoint}/checkout`, value)).data.data,
    onSuccess: (sale) => {
      setReceipt(sale);
      saveRecovery(null);
      setLines([]);
      setQuote(null);
      setReference("");
      setNotice("");
      void queryClient.invalidateQueries({ queryKey: ["sales"] });
    },
    onError: (failure) => {
      const response = isAxiosError<{ errors?: { request_id?: string[] } }>(failure) ? failure.response : undefined;
      if (response?.status === 404 || (response?.status === 422 && !response.data?.errors?.request_id)) {
        saveRecovery(null);
        setQuote(null);
        setError(errorMessage(failure, "The sale could not be completed."));
        return;
      }
      setError(errorMessage(failure, "The sale could not be confirmed. Retry this same checkout."));
    },
  });

  const busy = scan.isPending || review.isPending || checkout.isPending;
  const locked = busy || !!attempt || recovery.isPending;
  const cashAvailable = !quote || quote.total <= quote.cash_payment_limit;
  const cartValid = lines.length > 0 && lines.every(({ quantity, available }) =>
    Number.isInteger(quantity) && quantity >= 1 && quantity <= Math.min(available, 9999));
  const cart = (): Cart => ({
    warehouse_id: Number(warehouse),
    customer_id: Number(customer),
    lines: lines.map(({ product_id, quantity }) => ({ product_id, quantity })),
  });

  const handleScan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!warehouse || !customer || !barcode.trim() || locked) return;
    setError("");
    setNotice("");
    scan.mutate(barcode.trim());
  };

  const reviewCart = () => {
    if (locked || !cartValid) return;
    setError("");
    setQuote(null);
    review.mutate(cart());
  };

  const completeSale = () => {
    if (locked || !quote || (method === "cash" ? !cashAvailable : !reference.trim())) return;
    const next: Attempt = {
      ...cart(),
      quote_token: quote.quote_token,
      request_id: crypto.randomUUID(),
      payment_method: method,
      payment_reference: method === "cash" ? null : reference.trim(),
    };
    setError("");
    saveRecovery(next);
    checkout.mutate(next);
  };

  if (receipt) {
    return (
      <main className="mx-auto max-w-2xl space-y-4 p-4 md:p-8">
        <div className="flex flex-wrap justify-end gap-2 print:hidden">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" /> Print receipt
          </Button>
          <Button onClick={() => { setReceipt(null); setMethod("cash"); setError(""); }}>New sale</Button>
        </div>
        <section id="retail-receipt" className="space-y-5 rounded-xl border bg-card p-6 print:border-0 print:bg-white print:text-black">
          <div>
            <h1 className="text-2xl font-semibold">Internal sales receipt</h1>
            <p className="text-sm">Official fiscal invoices are issued through the merchant’s authorized fiscal system.</p>
            <p className="font-mono">{receipt.receipt_number}</p>
            <p className="text-sm">{new Date(receipt.issued_at).toLocaleString()}</p>
          </div>
          <div className="space-y-1 text-sm">
            <p>Warehouse: {receipt.warehouse}</p>
            <p>Customer: {receipt.customer}</p>
            <p>Sales order: {receipt.sales_order_number}</p>
            <p>Payment: {paymentLabels[receipt.payment_method]} {receipt.payment_reference && `· ${receipt.payment_reference}`}</p>
          </div>
          <ul className="divide-y border-y text-sm">
            {receipt.lines.map((line) => (
              <li key={line.product_id} className="flex justify-between gap-3 py-3">
                <span>{line.description}</span>
                <span className="shrink-0">{line.quantity} × {money.format(line.unit_price)}</span>
              </li>
            ))}
          </ul>
          <SaleTotals sale={receipt} />
        </section>
        <style>{`@media print {
          body * { visibility: hidden; }
          #retail-receipt, #retail-receipt * { visibility: visible; }
          #retail-receipt { position: absolute; inset: 0 auto auto 0; width: 100%; }
        }`}</style>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <h1 className="text-2xl font-semibold">Retail register</h1>
      {options.isError && (
        <div role="alert" className="rounded-lg border border-destructive p-4">
          <p>{errorMessage(options.error, "Register settings could not be loaded.")}</p>
          <Button variant="outline" className="mt-2" onClick={() => void options.refetch()}>Retry</Button>
        </div>
      )}
      {options.isPending && <p role="status">Loading register settings…</p>}
      {options.data && (!options.data.warehouses.length || !options.data.customers.length) && (
        <p role="status">An active warehouse and Sales customer are required. Use a walk-in customer account for counter sales.</p>
      )}
      {error && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm">{error}</p>}
      {attempt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <p role="status">This sale has an unconfirmed result. Retry the same checkout to recover the receipt or finish the sale.</p>
          <Button disabled={checkout.isPending} onClick={() => { setError(""); checkout.mutate(attempt); }}>
            {checkout.isPending ? "Confirming…" : "Retry checkout"}
          </Button>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.65fr)]">
        <fieldset disabled={locked} className="min-w-0 space-y-4 rounded-xl border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Warehouse
              <select className="h-10 rounded-md border bg-background px-2" value={warehouse}
                disabled={lines.length > 0} onChange={(event) => setWarehouse(event.target.value)}>
                <option value="">Select warehouse</option>
                {options.data?.warehouses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Customer
              <select className="h-10 rounded-md border bg-background px-2" value={customer}
                disabled={lines.length > 0} onChange={(event) => setCustomer(event.target.value)}>
                <option value="">Select customer</option>
                {options.data?.customers.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
              </select>
            </label>
          </div>

          <form className="flex flex-wrap items-end gap-2" onSubmit={handleScan}>
            <label className="min-w-36 flex-1 text-sm">
              Barcode
              <Input ref={barcodeInput} value={barcode} onChange={(event) => setBarcode(event.target.value)}
                placeholder="Scan or enter barcode" autoComplete="off" maxLength={191} />
            </label>
            <Button type="submit" disabled={!warehouse || !customer || !barcode.trim() || locked}>
              <Barcode className="size-4" /> Add item
            </Button>
          </form>
          {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}

          <ul className="divide-y">
            {lines.map((line) => {
              const priced = quote?.lines.find((item) => item.product_id === line.product_id);
              return (
                <li key={line.product_id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-36 flex-1">
                    <p className="font-medium">{line.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {money.format(priced?.unit_price ?? line.unit_price)} per unit · {line.available} available
                    </p>
                  </div>
                  <Input className="w-20" aria-label={`Quantity for ${line.name}`} type="number" step="1" min="1"
                    max={Math.min(line.available, 9999)} value={line.quantity || ""}
                    onChange={(event) => {
                      const quantity = Number(event.target.value);
                      setLines((cart) => cart.map((item) => item.product_id === line.product_id ? { ...item, quantity } : item));
                      setQuote(null);
                    }} />
                  <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${line.name}`}
                    onClick={() => { setLines((cart) => cart.filter((item) => item.product_id !== line.product_id)); setQuote(null); }}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
          {!lines.length && <p className="text-sm text-muted-foreground">Scan an item to start the sale.</p>}
        </fieldset>

        <fieldset disabled={locked} className="self-start rounded-xl border bg-card p-4">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Payment</h2>
            {quote ? <SaleTotals sale={quote} /> : (
              <Button variant="outline" className="w-full" disabled={!cartValid || locked} onClick={reviewCart}>
                {review.isPending ? "Pricing…" : "Review total"}
              </Button>
            )}
            {quote && (
              <>
                <label className="grid gap-1 text-sm">
                  Payment method
                  <select className="h-10 rounded-md border bg-background px-2" value={method}
                    onChange={(event) => { setMethod(event.target.value as PaymentMethod); setReference(""); }}>
                    {Object.entries(paymentLabels).map(([value, label]) => (
                      <option key={value} value={value} disabled={value === "cash" && !cashAvailable}>{label}</option>
                    ))}
                  </select>
                </label>
                {!cashAvailable && (
                  <p className="text-sm">This sale exceeds the cash limit of {money.format(quote.cash_payment_limit)}. Use an authorized noncash method.</p>
                )}
                {method !== "cash" && (
                  <label className="grid gap-1 text-sm">
                    Reference from the completed external payment
                    <Input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={120} />
                  </label>
                )}
                <Button className="w-full" disabled={locked || (method === "cash" ? !cashAvailable : !reference.trim())} onClick={completeSale}>
                  {checkout.isPending ? "Completing…" : "Record payment and issue receipt"}
                </Button>
              </>
            )}
          </div>
        </fieldset>
      </div>
    </main>
  );
}
