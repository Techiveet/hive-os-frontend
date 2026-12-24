"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { prepareLetterWatermark, textWatermarkImage, watermarkFileTypes } from "@/modules/humanresources/letter-watermark";
import api from "@/modules/shared/api/http";
import { documentKinds, fetchDocumentRules, type DocumentKind, type DocumentRule, type DocumentRules, type Watermark } from "@/modules/shared/documents/rules";

const choices = [
  { key: "letterhead", label: "Header and footer" },
  { key: "watermark", label: "Watermark" },
  { key: "seal", label: "Official seal" },
  { key: "signing", label: "Must be signed first" },
] as const;

/** What every kind of document carries and who signs it, for all modules together. */
export function DocumentSettings() {
  const query = useQuery({ queryKey: ["document-rules", getWorkspaceScopeKey()], queryFn: fetchDocumentRules, retry: false });

  if (query.isError) return <p role="alert">{getErrorMessage(query.error, "The document settings could not be loaded.")}</p>;
  if (!query.data) return <p role="status">Loading document settings…</p>;
  return <SettingsForm key={query.dataUpdatedAt} saved={query.data} />;
}

function SettingsForm({ saved }: { saved: DocumentRules }) {
  const client = useQueryClient();
  const [kinds, setKinds] = useState(saved.kinds);
  const [mark, setMark] = useState<Watermark>(saved.watermark);
  const save = useMutation({
    mutationFn: async () => {
      const { image, ...watermark } = mark;
      return (await api.put<DocumentRules>("/settings/document-rules", { kinds, watermark, ...(image === saved.watermark.image ? {} : { image: image ?? "" }) })).data;
    },
    onSuccess: (data) => { client.setQueryData(["document-rules", getWorkspaceScopeKey()], data); toast.success("The document settings are saved."); },
    onError: (error) => toast.error(getErrorMessage(error, "The document settings could not be saved.")),
  });
  const set = (kind: DocumentKind, change: Partial<DocumentRule>) => setKinds((now) => ({ ...now, [kind]: { ...now[kind], ...change } }));

  async function choose(file?: File) {
    if (!file) return;
    try {
      const image = await prepareLetterWatermark(file, file.name);
      setMark((now) => ({ ...now, image, text: null }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The picture could not be prepared.");
    }
  }

  return (
    <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <section className="space-y-4 rounded-xl border bg-card p-5 text-card-foreground">
        <div>
          <h2 className="text-xl font-semibold">What each document carries</h2>
          <p className="max-w-prose text-sm text-muted-foreground">These choices are ready when someone downloads a document, and can still be changed for one document. The header, footer and seal come from <Link className="underline" href="/dashboard/settings">Settings, Branding</Link>. Without a footer picture, the address, telephone, email and TIN are taken from your organization profile.</p>
        </div>
        <ul className="divide-y">
          {(Object.entries(documentKinds) as [DocumentKind, string][]).map(([kind, label]) => (
            <li key={kind} className="py-4">
              <fieldset className="space-y-3">
                <legend className="font-medium">{label}</legend>
                <div className="flex flex-wrap gap-x-6 gap-y-1">
                  {choices.map((choice) => (
                    <label key={choice.key} className="flex min-h-11 items-center gap-2 text-sm">
                      <Checkbox checked={kinds[kind][choice.key]} onCheckedChange={(value) => set(kind, { [choice.key]: value === true })} />
                      {choice.label}
                    </label>
                  ))}
                </div>
                <label className="grid max-w-md gap-1 text-sm">
                  Signed by
                  <select className="h-11 rounded-md border border-input bg-background px-2" value={kinds[kind].workflow_id ?? ""} onChange={(event) => set(kind, { workflow_id: event.target.value ? Number(event.target.value) : null })}>
                    <option value="">The first workflow that matches</option>
                    {saved.workflows.map((workflow) => <option key={workflow.id} value={workflow.id}>{workflow.name}</option>)}
                  </select>
                </label>
              </fieldset>
            </li>
          ))}
        </ul>
        <p className="max-w-prose text-sm text-muted-foreground">The people who sign are chosen in <Link className="underline" href="/dashboard/workflow">Workflow</Link>, in a rule for Document and Letter Management.{saved.workflows.length === 0 ? " There is no such rule yet, so a reviewer of the register approves the document." : ""}</p>
      </section>

      <section className="grid gap-5 rounded-xl border bg-card p-5 text-card-foreground sm:grid-cols-[12rem_1fr]">
        <div className="relative flex aspect-[210/297] w-full max-w-48 items-center justify-center overflow-hidden rounded-lg border bg-white text-xs text-neutral-600">
          {mark.image ? <img src={mark.image} alt="Watermark on a page" className="object-contain" style={{ width: `${mark.size}%`, opacity: mark.opacity / 100, transform: `rotate(${mark.rotation}deg)` }} /> : "No watermark yet"}
        </div>
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Watermark</h2>
          <label className="grid max-w-md gap-1 text-sm">
            Words behind the page
            <Input maxLength={60} value={mark.text ?? ""} placeholder="Confidential" onChange={(event) => setMark((now) => ({ ...now, text: event.target.value, image: textWatermarkImage(event.target.value) }))} />
          </label>
          <label className="grid max-w-md gap-1 text-sm">
            Or a picture, such as your logo
            <Input type="file" accept={watermarkFileTypes} onChange={(event) => void choose(event.target.files?.[0])} />
          </label>
          <div className="grid max-w-md gap-3">
            {([["size", "Size", 15, 100], ["opacity", "Strength", 5, 30], ["rotation", "Turn", -90, 90]] as const).map(([key, label, min, max]) => (
              <label key={key} className="grid grid-cols-[5rem_1fr_3rem] items-center gap-3 text-sm">
                {label}
                <input type="range" className="h-11 accent-primary" min={min} max={max} value={mark[key]} onChange={(event) => setMark((now) => ({ ...now, [key]: Number(event.target.value) }))} />
                <span className="text-right tabular-nums">{Math.round(mark[key])}{key === "rotation" ? "°" : "%"}</span>
              </label>
            ))}
          </div>
          {mark.image ? <Button type="button" variant="ghost" className="min-h-11" onClick={() => setMark((now) => ({ ...now, image: null, text: null }))}>Remove watermark</Button> : null}
        </div>
      </section>
      <Button className="min-h-11" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save document settings"}</Button>
    </form>
  );
}
