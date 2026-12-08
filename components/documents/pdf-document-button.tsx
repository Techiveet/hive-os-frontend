"use client";

import { useRef, useState } from "react";
import { Download, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Props = {
  filename: string;
  label: string;
  loadPdf: () => Promise<Blob>;
  errorMessage: string;
  mode?: "download" | "print";
};

export function PdfDocumentButton({ filename, label, loadPdf, errorMessage, mode = "download" }: Props) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const Icon = mode === "print" ? Printer : Download;

  const openDocument = async () => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    const preview = mode === "print" ? window.open("", "_blank") : null;
    if (preview) preview.opener = null;

    try {
      const blob = await loadPdf();
      if (blob.type !== "application/pdf") throw new Error("The server did not return a PDF.");

      const url = URL.createObjectURL(blob);
      if (preview && !preview.closed) {
        preview.location.replace(url);
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename.replace(/[^\w.-]/g, "-");
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      preview?.close();
      toast.error(errorMessage);
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return (
    <Button type="button" size="sm" variant="outline" disabled={pending} aria-busy={pending} onClick={() => void openDocument()}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
      {label}
    </Button>
  );
}
