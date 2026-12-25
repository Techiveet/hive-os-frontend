"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { factoryApi, type Check, type Parameter, type TestPlan } from "./api";
import { Amount, Choose, failed, Field, num } from "./parts";

export const limits = (test: Pick<Parameter, "minimum" | "maximum" | "unit">) => {
  const unit = test.unit ? ` ${test.unit}` : "";
  if (test.minimum === null && test.maximum === null) return "";
  if (test.minimum === null) return `at most ${num(test.maximum)}${unit}`;
  return test.maximum === null ? `at least ${num(test.minimum)}${unit}` : `${num(test.minimum)} to ${num(test.maximum)}${unit}`;
};

/** One test sheet: every line is filled in, the limits decide. */
export function CheckForm({ plan, body, onSaved, onCancel }: { plan: TestPlan; body: object; onSaved: (check: Check) => void; onCancel: () => void }) {
  const client = useQueryClient();
  const [values, setValues] = useState<Record<number, string>>({});
  const [sample, setSample] = useState("");
  const [notes, setNotes] = useState("");
  const save = useMutation({
    mutationFn: () => factoryApi.recordCheck({ ...body, quality_plan_id: plan.id, values, sample: sample || null, notes: notes || null }),
    onSuccess: (check) => { void client.invalidateQueries({ queryKey: ["factory"] }); if (check.result === "passed") toast.success(`${check.number} passed.`); else toast.error(`${check.number} failed.`); onSaved(check); },
    onError: failed("The test could not be saved."),
  });
  return (
    <form className="space-y-4 rounded-lg border p-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <div><h3 className="font-semibold">{plan.name}</h3>{plan.sampling ? <p className="text-sm text-muted-foreground">Sample: {plan.sampling}</p> : null}</div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plan.parameters.map((test) => {
          const set = (value: string) => setValues((now) => ({ ...now, [test.id]: value }));
          const hint = [limits(test), test.method, test.is_critical ? null : "does not block the lot"].filter(Boolean).join(", ");
          return test.kind === "yes_no" ? <Choose key={test.id} label={test.name} hint={hint} required value={values[test.id] ?? ""} onChange={set} empty="Choose" options={[["yes", "Yes"], ["no", "No"]]} />
            : test.kind === "number" ? <Amount key={test.id} label={`${test.name}${test.unit ? ` (${test.unit})` : ""}`} hint={hint} required min={-1000000} value={values[test.id] ?? ""} onChange={set} />
              : <Field key={test.id} label={test.name} hint={hint}><Input required maxLength={300} value={values[test.id] ?? ""} onChange={(event) => set(event.target.value)} /></Field>;
        })}
        <Field label="Sample taken from"><Input maxLength={160} value={sample} onChange={(event) => setSample(event.target.value)} /></Field>
      </div>
      <Field label="Notes"><Textarea rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      <div className="flex flex-wrap gap-3"><Button disabled={save.isPending}>{save.isPending ? "Saving…" : "Save results"}</Button><Button type="button" variant="outline" onClick={onCancel}>Back</Button></div>
    </form>
  );
}

export function CheckResults({ check }: { check: Check }) {
  return (
    <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      {check.results.map((test) => <li key={test.name} className="flex justify-between gap-3"><span>{test.name}</span><span className={test.passed === false ? "font-semibold text-destructive" : "tabular-nums"}>{typeof test.value === "boolean" ? (test.value ? "Yes" : "No") : typeof test.value === "number" ? num(test.value) : test.value} {test.unit}{test.passed === false ? " (outside the limit)" : ""}</span></li>)}
    </ul>
  );
}
