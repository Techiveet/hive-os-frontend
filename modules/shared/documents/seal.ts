import api from "@/modules/shared/api/http";

const MAX_NORMALIZED_SEAL_EDGE_PX = 640;
const MAX_NORMALIZED_SEAL_DATA_LENGTH = 2_900_000;

/** The official seal saved in Settings. x and y are its middle in percent of the page, size is in millimetres. */
export type DocumentSeal = { configured: boolean; image: string | null; size: number; x: number; y: number; rotation: number };

export async function fetchDocumentSeal(): Promise<DocumentSeal> {
  return (await api.get<DocumentSeal>("/settings/document-seal")).data;
}

/** Stamps are often photographed on white paper. Without this the paper would hide the words under the seal. */
function clearPaper(context: CanvasRenderingContext2D, edge: number) {
  const pixels = context.getImageData(0, 0, edge, edge);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const darkest = Math.min(data[i], data[i + 1], data[i + 2]);
    if (darkest > 175) data[i + 3] = Math.min(data[i + 3], Math.max(0, Math.round(((235 - darkest) / 60) * 255)));
  }
  context.putImageData(pixels, 0, 0);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read branding image."));
    reader.readAsDataURL(blob);
  });
}

/** A square PNG with the seal in the middle; the paper around a photographed or scanned stamp becomes clear. */
export function normalizeSealDataUrl(source: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const naturalWidth = image.naturalWidth;
      const naturalHeight = image.naturalHeight;
      if (naturalWidth < 1 || naturalHeight < 1) {
        reject(new Error("The selected seal image has invalid dimensions."));
        return;
      }

      const longestEdge = Math.max(naturalWidth, naturalHeight);
      const canvasEdge = Math.max(1, Math.min(MAX_NORMALIZED_SEAL_EDGE_PX, longestEdge));
      const scale = canvasEdge / longestEdge;
      const drawWidth = Math.max(1, Math.round(naturalWidth * scale));
      const drawHeight = Math.max(1, Math.round(naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = canvasEdge;
      canvas.height = canvasEdge;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("The browser could not prepare the seal image."));
        return;
      }

      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(
        image,
        Math.round((canvasEdge - drawWidth) / 2),
        Math.round((canvasEdge - drawHeight) / 2),
        drawWidth,
        drawHeight,
      );
      clearPaper(context, canvasEdge);
      const normalized = canvas.toDataURL("image/png");
      if (normalized.length > MAX_NORMALIZED_SEAL_DATA_LENGTH) {
        reject(new Error("The seal image is too detailed for reliable PDF output."));
        return;
      }

      resolve(normalized);
    };
    image.onerror = () => reject(new Error("The selected seal image could not be decoded."));
    image.src = source;
  });
}
