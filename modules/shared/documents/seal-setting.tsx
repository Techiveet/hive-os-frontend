"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import { getAuthHeaders, getBackendStorageUrl, getWorkspaceScopeKey } from "@/lib/runtime-context";
import api from "@/modules/shared/api/http";
import { blobToDataUrl, fetchDocumentSeal, normalizeSealDataUrl, type DocumentSeal } from "./seal";

/** The official seal beside the letterhead banners. It is kept apart from them because those can be read without signing in. */
export function SealSetting({ picker }: { picker: (isOpen: boolean, onClose: () => void, onSelect: (url: string) => void) => ReactNode }) {
  const client = useQueryClient();
  const key = ["document-seal", getWorkspaceScopeKey()];
  const [open, setOpen] = useState(false);
  const query = useQuery({ queryKey: key, queryFn: fetchDocumentSeal, retry: false });
  const seal = query.data;
  const save = useMutation({
    mutationFn: async (url: string) => {
      const response = await fetch(getBackendStorageUrl(url) || url, { headers: getAuthHeaders({ Accept: "image/*" }) });
      const blob = response.ok ? await response.blob() : null;
      if (!blob || !["image/png", "image/jpeg", "image/webp"].includes(blob.type)) throw new Error("Choose a PNG, JPEG or WEBP picture of the seal.");
      if (blob.size > 5_000_000) throw new Error("Choose a picture smaller than 5 MB.");
      const image = await normalizeSealDataUrl(await blobToDataUrl(blob));
      return (await api.put<DocumentSeal>("/settings/document-seal", { image, size: seal?.size ?? 32, x: seal?.x ?? 76, y: seal?.y ?? 78, rotation: seal?.rotation ?? 0 })).data;
    },
    onSuccess: (data) => { client.setQueryData(key, data); setOpen(false); toast.success("The official seal is saved."); },
    onError: (error) => toast.error(getErrorMessage(error, "The seal could not be saved.")),
  });
  const size = useMutation({
    mutationFn: async (next: number) => (await api.put<DocumentSeal>("/settings/document-seal", { size: next, x: seal!.x, y: seal!.y, rotation: seal!.rotation })).data,
    onSuccess: (data) => client.setQueryData(key, data),
    onError: (error) => toast.error(getErrorMessage(error, "The size could not be saved.")),
  });
  const remove = useMutation({
    mutationFn: async () => (await api.delete<DocumentSeal>("/settings/document-seal")).data,
    onSuccess: (data) => { client.setQueryData(key, data); toast.success("The seal was removed."); },
    onError: (error) => toast.error(getErrorMessage(error, "The seal could not be removed.")),
  });
  const busy = save.isPending || remove.isPending || size.isPending;

  return (
    <div className="mb-8 flex flex-col gap-5 rounded-2xl border border-border/50 p-5 sm:flex-row sm:items-center">
      <div className="flex size-32 shrink-0 items-center justify-center self-center rounded-xl border-2 border-dashed border-border bg-white p-2 text-center text-xs text-neutral-600">

        {seal?.image ? <img src={seal.image} alt="Official seal" className="h-full w-full object-contain" /> : query.isPending ? "Loading…" : "No seal yet"}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h3 className="font-semibold">Official seal</h3>
          <p className="text-sm text-muted-foreground">Choose or upload a picture of the seal. A photo on white paper works: the paper is cleared. It is only put on a document when someone selects it, and only people who manage that kind of document can do so.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={busy || query.isPending} onClick={() => setOpen(true)}>{save.isPending ? "Saving…" : seal?.configured ? "Change seal" : "Add seal"}</Button>
          {seal?.configured ? <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={() => remove.mutate()}>Remove</Button> : null}
          {seal?.configured ? (
            <label className="flex min-h-11 items-center gap-2 text-sm">Size
              <select className="h-11 rounded-md border border-input bg-background px-2" disabled={busy} value={seal.size} onChange={(event) => size.mutate(Number(event.target.value))}>
                {[...new Set([25, 30, 32, 35, 40, 45, 50, seal.size])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value} mm</option>)}
              </select>
            </label>
          ) : null}
        </div>
      </div>
      {picker(open, () => setOpen(false), (url) => { if (!save.isPending) save.mutate(url); })}
    </div>
  );
}
