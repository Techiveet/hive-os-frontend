"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { factoryApi, type RecipeItem } from "./api";
import { Amount, Check, Choose, failed, Field } from "./parts";

const empty = { quantity: "", reject_quantity: "", rework_quantity: "", reject_reason: "", minutes: "", shift: "day" };

/** What came off the line: goods go into the store, rejects and rework are kept apart. */
export function ReportForm({ order, unit, others, canFinish, onDone }: { order: number; unit: string; others: RecipeItem[]; canFinish: boolean; onDone?: () => void }) {
  const client = useQueryClient();
  const [values, setValues] = useState(empty);
  const [abnormal, setAbnormal] = useState(false);
  const [final, setFinal] = useState(false);
  const [more, setMore] = useState<Record<number, string>>({});
  const set = (change: Partial<typeof empty>) => setValues((now) => ({ ...now, ...change }));
  const save = useMutation({
    mutationFn: () => factoryApi.orderAct(order, "report", {
      ...(values.quantity === "" && final ? {} : { quantity: Number(values.quantity) || 0 }), reject_quantity: Number(values.reject_quantity) || 0, rework_quantity: Number(values.rework_quantity) || 0, reject_reason: values.reject_reason || null, abnormal,
      minutes: Number(values.minutes) || null, shift: values.shift, final, others: others.filter((item) => Number(more[item.good_id]) > 0).map((item) => ({ good_id: item.good_id, quantity: Number(more[item.good_id]) })),
    }),
    onSuccess: () => { setValues(empty); setMore({}); setFinal(false); setAbnormal(false); void client.invalidateQueries({ queryKey: ["factory"] }); toast.success(final ? "The order is finished." : "What was made is in the store."); onDone?.(); },
    onError: failed("The report could not be saved."),
  });
  const lost = Number(values.reject_quantity) > 0 || Number(values.rework_quantity) > 0;
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Amount label={`Good (${unit})`} value={values.quantity} onChange={(quantity) => set({ quantity })} />
        <Amount label={`Rejected (${unit})`} value={values.reject_quantity} onChange={(reject_quantity) => set({ reject_quantity })} />
        <Amount label={`To be put right (${unit})`} value={values.rework_quantity} onChange={(rework_quantity) => set({ rework_quantity })} />
        {others.map((item) => <Amount key={item.id} label={`${item.good?.name} (${item.uom})`} value={more[item.good_id] ?? ""} onChange={(value) => setMore((now) => ({ ...now, [item.good_id]: value }))} />)}
        <Amount label="Minutes the line ran" value={values.minutes} onChange={(minutes) => set({ minutes })} hint="For the shift report and OEE" />
        {values.minutes ? <Choose label="Shift" value={values.shift} onChange={(shift) => set({ shift })} options={[["day", "Day"], ["night", "Night"], ["a", "A"], ["b", "B"], ["c", "C"]]} /> : null}
        {lost ? <Field label="Why"><Input required maxLength={200} value={values.reject_reason} onChange={(event) => set({ reject_reason: event.target.value })} /></Field> : null}
      </div>
      {Number(values.reject_quantity) > 0 ? <Check checked={abnormal} onChange={setAbnormal}>This was more than the usual loss, so it is an expense and not part of the cost of the good ones</Check> : null}
      {canFinish ? <Check checked={final} onChange={setFinal}>This was the last of the order: close it and settle its real cost</Check> : null}
      <Button className="h-12" disabled={save.isPending}>{save.isPending ? "Saving…" : final ? "Save and finish the order" : "Save what was made"}</Button>
    </form>
  );
}
