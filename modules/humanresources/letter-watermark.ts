export const watermarkFileTypes = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml,application/pdf";
export const defaultWatermarkSize = 60;
export const defaultWatermarkOpacity = 15;

const maxSourceBytes = 10_000_000;
const maxEdge = 720;

export function textWatermarkImage(text: string): string | null {
  if (!text.trim()) return null;

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;

  const font = (size: number) => `700 ${size}px system-ui, sans-serif`;
  context.font = font(80);
  const originalWidth = context.measureText(text).width;
  const size = Math.min(80, 80 * (maxEdge - 8) / Math.max(1, originalWidth));
  context.font = font(size);
  const metrics = context.measureText(text);
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent);
  const descent = Math.ceil(metrics.actualBoundingBoxDescent);
  const left = Math.max(0, Math.ceil(metrics.actualBoundingBoxLeft));
  const right = Math.max(Math.ceil(metrics.width), Math.ceil(metrics.actualBoundingBoxRight));
  canvas.width = Math.min(maxEdge, left + right + 8);
  canvas.height = Math.max(1, ascent + descent + 8);
  context.font = font(size);
  context.fillStyle = "#334155";
  context.textAlign = "left";
  context.fillText(text, left + 4, ascent + 4, canvas.width - left - 4);

  return canvas.toDataURL("image/png");
}

export async function prepareLetterWatermark(file: Blob, name: string) {
  if (file.size > maxSourceBytes) throw new Error("Choose watermark artwork under 10 MB.");

  const canvas = document.createElement("canvas");
  if (file.type === "application/pdf" || /\.pdf$/i.test(name)) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    const load = pdfjs.getDocument({ data: await file.arrayBuffer() });

    try {
      const pdf = await load.promise;
      const page = await pdf.getPage(1);
      const original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: maxEdge / Math.max(original.width, original.height) });
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
    } finally {
      await load.destroy();
    }
  } else {
    const type = file.type.toLowerCase().split(";")[0];
    if (!watermarkFileTypes.split(",").includes(type)) {
      throw new Error("Choose a PNG, JPEG, WebP, GIF, SVG, or PDF file.");
    }

    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The browser could not prepare the watermark.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return canvas.toDataURL("image/png");
}
