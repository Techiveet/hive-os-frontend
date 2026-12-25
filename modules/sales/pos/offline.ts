"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { isAxiosError } from "axios";
import { onlineManager } from "@tanstack/react-query";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { pos, type OfflineSale, type Options, type Product, type SyncAnswer } from "./api";

/**
 * What a till needs to go on selling when the connection is gone: its settings, its products with their prices, and the
 * sales that still have to be sent. Everything belongs to one workspace and one cashier on this device.
 */
type Kept = { options: Options; products: Product[]; at: string };

function key(part: "kept" | "sales") {
  let cashier = "";
  try { cashier = String(JSON.parse(localStorage.getItem("hive_user") || "{}")?.id ?? ""); } catch { /* not signed in */ }
  return `hive-till:${part}:${getWorkspaceScopeKey()}:${cashier}`;
}
function read<T>(name: string, other: T): T {
  try { return (JSON.parse(localStorage.getItem(name) || "null") as T | null) ?? other; } catch { return other; }
}

export const noConnection = (error: unknown) => isAxiosError(error) && (!error.response || [502, 503, 504].includes(error.response.status));

export const kept = {
  read: () => read<Kept | null>(key("kept"), null),
  write(value: Partial<Kept>) {
    const now = kept.read();
    if (!value.options && !now) return;
    try { localStorage.setItem(key("kept"), JSON.stringify({ products: [], ...now, ...value, at: new Date().toISOString() })); } catch { /* the device is full: selling online still works */ }
  },
};

const listeners = new Set<() => void>();
let shown: { name: string; raw: string | null; sales: OfflineSale[] } = { name: "", raw: null, sales: [] };
const none: OfflineSale[] = [];
const snapshot = () => {
  const name = key("sales"), raw = localStorage.getItem(name);
  if (raw !== shown.raw || name !== shown.name) shown = { name, raw, sales: read<OfflineSale[]>(name, []) };
  return shown.sales;
};
const store = (sales: OfflineSale[]) => { localStorage.setItem(key("sales"), JSON.stringify(sales)); listeners.forEach((tell) => tell()); };

export const unsent = {
  /** Throws when the device cannot keep it, so that a sale is never shown as done and then lost. */
  add(sale: OfflineSale) { if (!snapshot().some((one) => one.request_id === sale.request_id)) store([...snapshot(), sale]); },
  remove(ids: string[]) { store(snapshot().filter((sale) => !ids.includes(sale.request_id))); },
};

const subscribe = (tell: () => void) => { listeners.add(tell); window.addEventListener("storage", tell); return () => { listeners.delete(tell); window.removeEventListener("storage", tell); }; };
export const useUnsent = () => useSyncExternalStore(subscribe, snapshot, () => none);
export const useOnline = () => useSyncExternalStore((tell) => onlineManager.subscribe(tell), () => onlineManager.isOnline(), () => true);

let sending: Promise<SyncAnswer[]> | null = null;
/** Sends what is waiting, oldest first. The server knows each sale by its number, so sending twice books it once. */
export function send(): Promise<SyncAnswer[]> {
  sending ??= (async () => {
    const answers: SyncAnswer[] = [];
    try {
      for (let rest = snapshot(); rest.length; rest = snapshot()) {
        const shift = rest[0].shift_id, batch = rest.filter((sale) => sale.shift_id === shift).slice(0, 25);
        const got = await pos.sync(shift, batch);
        answers.push(...got);
        const done = got.map((answer) => answer.request_id);
        if (!done.length) break;
        unsent.remove(done);
      }
    } finally { sending = null; }
    return answers;
  })();
  return sending;
}

/** Sends waiting sales when the connection is back, and tries again every half minute. */
export function useSending(onSent: (answers: SyncAnswer[]) => void) {
  const waiting = useUnsent().length, online = useOnline();
  const [problem, setProblem] = useState("");
  const go = useCallback(async () => {
    try { const answers = await send(); setProblem(""); if (answers.length) onSent(answers); } catch (error) { setProblem(noConnection(error) ? "" : getErrorMessage(error, "The sales could not be sent.")); }
  }, [onSent]);
  useEffect(() => {
    if (!waiting || !online) return;
    const first = setTimeout(() => void go(), 0), again = setInterval(() => void go(), 30_000);
    return () => { clearTimeout(first); clearInterval(again); };
  }, [waiting, online, go]);
  return { waiting, problem, go };
}
