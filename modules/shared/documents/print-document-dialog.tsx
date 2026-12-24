"use client";

import { useCallback, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Download, PenLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { LetterArtwork } from "@/modules/humanresources/letter-artwork";
import { LetterPrintLayout } from "@/modules/humanresources/letter-print-layout";
import api from "@/modules/shared/api/http";
import { fetchDocumentRules, type DocumentKind } from "./rules";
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

/** Shows a PDF before it is downloaded, with what the document settings ask for, and can send it to the people who sign it. */
export function PrintDocumentDialog({ kind, path, params, filename, canSeal, sealNote, onClose }: {
  kind: DocumentKind;
  path: string;
  params?: Params;
  filename: string;
  canSeal: boolean;
  /** Why this document cannot be stamped yet. */
  sealNote?: string;
  onClose: () => void;
}) {
  const id = useId();
  const client = useQueryClient();
  const [chosen, setChosen] = useState<{ letterhead?: boolean; watermark?: boolean; seal?: boolean }>({});
  const [sent, setSent] = useState<{ id: number; reference: string; waiting_for: string } | null>(null);
  const [moved, setMoved] = useState<Partial<Place>>({});
  const [paper, setPaper] = useState({ width: 210, height: 297 });
  const [busy, setBusy] = useState(false);
  const seal = useQuery({ queryKey: ["document-seal", getWorkspaceScopeKey()], queryFn: fetchDocumentSeal, enabled: canSeal, retry: false });
  const rules = useQuery({ queryKey: ["document-rules", getWorkspaceScopeKey()], queryFn: fetchDocumentRules, retry: false });
  const rule = rules.data?.kinds[kind];
  const hasWatermark = Boolean(rules.data?.watermark.image);
  const letterhead = chosen.letterhead ?? rule?.letterhead ?? false;
  const watermark = hasWatermark && (chosen.watermark ?? rule?.watermark ?? false);
  const paperParams = useMemo<Params>(() => ({ ...params, letterhead: letterhead ? 1 : undefined, watermark: watermark ? 1 : undefined }), [params, letterhead, watermark]);
  const pdf = useQuery({ queryKey: ["document-pdf", getWorkspaceScopeKey(), path, paperParams], queryFn: () => fetchPdf(path, paperParams), enabled: !rules.isPending, retry: false, gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false });
  const onSize = useCallback((width: number, height: number) => setPaper(width > height ? { width: 297, height: 210 } : { width: 210, height: 297 }), []);

  const image = seal.data?.image ?? null;
  const note = sealNote ?? (seal.data && !image ? "Add the official seal in Settings, Branding first." : undefined);
  const stamped = Boolean(canSeal && image && !note && (chosen.seal ?? rule?.seal ?? false));
  const canSend = canSeal && !sealNote && Boolean(rules.data?.can_send_for_signing);
  const signFirst = Boolean(rule?.signing);
  const place: Place = { x: 76, y: 78, size: 32, rotation: 0, ...(seal.data ? { x: seal.data.x, y: seal.data.y, size: seal.data.size, rotation: seal.data.rotation } : {}), ...moved };
  const sealParams: Params = stamped ? { seal: 1, seal_x: place.x, seal_y: place.y, seal_size: place.size, seal_rotation: place.rotation } : {};
  // The server keeps the whole seal on the paper, so the picture stops at the edges too.
  const keep = (next: Partial<Place>) => setMoved((now) => {
    const size = next.size ?? place.size;
    const [halfX, halfY] = [size / paper.width * 50, size / paper.height * 50];
    return { ...now, ...next, x: between(next.x ?? place.x, halfX, 100 - halfX), y: between(next.y ?? place.y, halfY, 100 - halfY) };
  });

  async function download() {
    setBusy(true);
    try {
      const blob = stamped && !signFirst
        ? await fetchPdf(path, { ...paperParams, ...sealParams })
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

  async function send() {
    setBusy(true);
    try {
      setSent((await api.post<{ id: number; reference: string; waiting_for: string }>(path, null, { params: { ...paperParams, ...sealParams } })).data);
      void client.invalidateQueries({ queryKey: ["correspondence"] });
    } catch (error) {
      toast.error(getErrorMessage(error, "The document could not be sent for signing."));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sent for signing</DialogTitle>
            <DialogDescription>{sent.waiting_for ? `Waiting for ${sent.waiting_for}.` : "Waiting for a reviewer of the document register."} The signed copy will be in Document Management as {sent.reference}.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" asChild><Link href={`/dashboard/document-management?record=${sent.id}`}>Open it</Link></Button>
            <Button onClick={onClose}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="block max-h-[92vh] space-y-4 overflow-y-auto pb-0 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Download PDF</DialogTitle>
          <DialogDescription>Choose what goes on {filename}. The header, footer, watermark and seal come from Settings.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label htmlFor={`${id}-head`} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium">
            <Checkbox id={`${id}-head`} checked={letterhead} onCheckedChange={(value) => setChosen((now) => ({ ...now, letterhead: value === true }))} />
            Header and footer
          </label>
          {hasWatermark ? (
            <label htmlFor={`${id}-mark`} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium">
              <Checkbox id={`${id}-mark`} checked={watermark} onCheckedChange={(value) => setChosen((now) => ({ ...now, watermark: value === true }))} />
              Watermark
            </label>
          ) : null}
          {canSeal ? (
            <label htmlFor={`${id}-seal`} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 text-sm font-medium has-[:disabled]:text-muted-foreground">
              <Checkbox id={`${id}-seal`} checked={stamped} disabled={!image || Boolean(note)} aria-describedby={note ? `${id}-note` : undefined} onCheckedChange={(value) => setChosen((now) => ({ ...now, seal: value === true }))} />
              {signFirst ? "Official seal, after signing" : "Official seal"}
            </label>
          ) : null}
        </div>
        {canSeal && note ? <p id={`${id}-note`} className="text-sm text-muted-foreground">{note}</p> : null}
        {canSeal && seal.isError ? <p role="alert" className="text-sm text-destructive">The seal could not be loaded.</p> : null}
        {signFirst ? <p className="text-sm text-muted-foreground">This kind of document is signed before it is stamped. {canSend ? "Send it for signing, or download a copy without the seal." : "What you download here has no seal."}</p> : null}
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
          {canSend ? <Button variant={signFirst ? "default" : "outline"} disabled={busy || pdf.isPending || pdf.isError} onClick={() => void send()}><PenLine aria-hidden="true" />Send for signing</Button> : null}
          <Button variant={signFirst && canSend ? "outline" : "default"} disabled={busy || pdf.isPending || pdf.isError} onClick={() => void download()}><Download aria-hidden="true" />{busy ? "Preparing…" : "Download"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
