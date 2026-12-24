"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { LetterArtwork } from "@/modules/humanresources/letter-artwork";
import { LetterPrintLayout } from "@/modules/humanresources/letter-print-layout";
import api from "@/modules/shared/api/http";
import { fetchDocumentSeal } from "./seal";

type Params = Record<string, string | number | undefined>;
type Place = { x: number; y: number; size: number; rotation: number };
const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

async function fetchPdf(path: string, params: Params): Promise<Blob> {
  try {
    return (await api.get<Blob>(path, { params, responseType: "blob" })).data;
  } catch (error) {
    const reply = isAxiosError(error) && error.response?.data instanceof Blob ? await error.response.data.text().then(JSON.parse).catch(() => null) : null;
    throw new Error(reply?.message || "The PDF could not be prepared.");
  }
}

/** Shows a PDF before it is downloaded and lets the person add the letterhead and the seal kept in Settings. */
export function PrintDocumentDialog({ path, params, filename, canSeal, sealNote, onClose }: {
  path: string;
  params?: Params;
  filename: string;
  canSeal: boolean;
  /** Why this document cannot be stamped yet. */
  sealNote?: string;
  onClose: () => void;
}) {
  const id = useId();
  const [letterhead, setLetterhead] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [moved, setMoved] = useState<Partial<Place>>({});
  const [paper, setPaper] = useState({ width: 210, height: 297 });
  const [busy, setBusy] = useState(false);
  const seal = useQuery({ queryKey: ["document-seal", getWorkspaceScopeKey()], queryFn: fetchDocumentSeal, enabled: canSeal, retry: false });
  const paperParams = useMemo<Params>(() => ({ ...params, letterhead: letterhead ? 1 : undefined }), [params, letterhead]);
  const pdf = useQuery({ queryKey: ["document-pdf", getWorkspaceScopeKey(), path, paperParams], queryFn: () => fetchPdf(path, paperParams), retry: false, gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false });
  const onSize = useCallback((width: number, height: number) => setPaper(width > height ? { width: 297, height: 210 } : { width: 210, height: 297 }), []);

  const image = seal.data?.image ?? null;
  const note = sealNote ?? (seal.data && !image ? "Add the official seal in Settings, Branding first." : undefined);
  const place: Place = { x: 76, y: 78, size: 32, rotation: 0, ...(seal.data ? { x: seal.data.x, y: seal.data.y, size: seal.data.size, rotation: seal.data.rotation } : {}), ...moved };
  // The server keeps the whole seal on the paper, so the picture stops at the edges too.
  const keep = (next: Partial<Place>) => setMoved((now) => {
    const size = next.size ?? place.size;
    const [halfX, halfY] = [size / paper.width * 50, size / paper.height * 50];
    return { ...now, ...next, x: between(next.x ?? place.x, halfX, 100 - halfX), y: between(next.y ?? place.y, halfY, 100 - halfY) };
  });

  async function download() {
    setBusy(true);
    try {
      const blob = stamped && image
        ? await fetchPdf(path, { ...paperParams, seal: 1, seal_x: place.x, seal_y: place.y, seal_size: place.size, seal_rotation: place.rotation })
        : pdf.data ?? await fetchPdf(path, paperParams);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The PDF could not be downloaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="block max-h-[92vh] space-y-4 overflow-y-auto pb-0 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Download PDF</DialogTitle>
          <DialogDescription>Choose what goes on {filename}. The header, footer and seal come from Settings.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label htmlFor={`${id}-head`} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium">
            <Checkbox id={`${id}-head`} checked={letterhead} onCheckedChange={(value) => setLetterhead(value === true)} />
            Header and footer
          </label>
          {canSeal ? (
            <label htmlFor={`${id}-seal`} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium has-[:disabled]:text-muted-foreground">
              <Checkbox id={`${id}-seal`} checked={stamped} disabled={!image || Boolean(note)} aria-describedby={note ? `${id}-note` : undefined} onCheckedChange={(value) => setStamped(value === true)} />
              Official seal
            </label>
          ) : null}
        </div>
        {canSeal && note ? <p id={`${id}-note`} className="text-sm text-muted-foreground">{note}</p> : null}
        {canSeal && seal.isError ? <p role="alert" className="text-sm text-destructive">The seal could not be loaded.</p> : null}
        {stamped ? <p className="text-sm text-muted-foreground">Drag the seal to where it belongs. The buttons beside it move, resize and turn it. It goes on the last page.</p> : null}
        <div className="relative w-full overflow-hidden rounded-lg border bg-white text-neutral-900" style={{ aspectRatio: `${paper.width} / ${paper.height}` }} aria-label="Last page of the document" role="group">
          {pdf.isError ? <p role="alert" className="p-4 text-sm">{pdf.error.message}</p> : null}
          {pdf.isPending ? <p role="status" className="p-4 text-sm">Preparing the PDF…</p> : null}
          {pdf.data ? <LetterPrintLayout key={pdf.dataUpdatedAt} pdf={pdf.data} signerPage onSize={onSize} /> : null}
          {pdf.data && stamped && image ? (
            <div className="absolute inset-0 z-20">
              <LetterArtwork
                name="seal"
                position={place}
                size={place.size / paper.width * 100}
                rotation={place.rotation}
                onMove={(position) => keep(position)}
                onResize={(size) => keep({ size: Math.round(between(size / 100 * paper.width, 15, 100)) })}
                onRotate={(degrees) => keep({ rotation: Math.round(((degrees + 180) % 360 + 360) % 360 - 180) })}
              >

                <img src={image} alt="Official seal" draggable={false} className="pointer-events-none h-full w-full object-contain" style={{ transform: `rotate(${place.rotation}deg)` }} />
              </LetterArtwork>
            </div>
          ) : null}
        </div>
        <DialogFooter className="sticky bottom-0 z-30 border-t bg-background py-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || pdf.isPending || pdf.isError} onClick={() => void download()}><Download aria-hidden="true" />{busy ? "Preparing…" : "Download"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
