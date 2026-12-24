"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";

export function LetterPrintLayout({ pdf, signerPage = false, onSize }: { pdf: Blob; signerPage?: boolean; onSize?: (width: number, height: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let active = true;
    let load: PDFDocumentLoadingTask | undefined;
    let render: RenderTask | undefined;

    async function draw() {
      const [pdfjs, data] = await Promise.all([import("pdfjs-dist"), pdf.arrayBuffer()]);
      if (!active || !canvas) return;

      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      load = pdfjs.getDocument({ data });
      const document = await load.promise;
      let page = await document.getPage(signerPage ? document.numPages : 1);
      if (signerPage) {
        for (let number = document.numPages; number >= 1 && active; number--) {
          const candidate = number === document.numPages ? page : await document.getPage(number);
          const content = await candidate.getTextContent();
          const text = content.items.map((item) => "str" in item ? item.str : "").join(" ");
          if (/Authorized\s+signature\s+and\s+seal/i.test(text)) {
            page = candidate;
            break;
          }
        }
      }
      if (!active) return;

      const viewport = page.getViewport({ scale: 1.5 });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      onSize?.(viewport.width, viewport.height);
      const canvasContext = canvas.getContext("2d", { alpha: true });
      if (!canvasContext) throw new Error("The browser could not prepare the A4 page.");
      render = page.render({ canvas, canvasContext, viewport, background: "rgba(0, 0, 0, 0)" });
      await render.promise;
      if (active) setStatus("ready");
    }

    void draw().catch(() => {
      if (active) setStatus("error");
    });
    return () => {
      active = false;
      render?.cancel();
      void load?.destroy();
    };
  }, [pdf, signerPage, onSize]);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" data-layout-status={status} className="pointer-events-none absolute inset-0 z-10 block h-full w-full" />
      {status === "loading" && <p role="status" className="relative z-10 p-4 text-sm">Rendering the A4 page…</p>}
      {status === "error" && <p role="alert" className="relative z-10 p-4 text-sm">The A4 page could not be displayed.</p>}
    </>
  );
}
