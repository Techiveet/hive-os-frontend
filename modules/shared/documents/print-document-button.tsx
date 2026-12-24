"use client";

import { useState, type ComponentProps } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintDocumentDialog } from "./print-document-dialog";

/** A button that opens the print window of one document. */
export function PrintDocumentButton({ label, ...document }: { label: string } & Omit<ComponentProps<typeof PrintDocumentDialog>, "onClose">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Printer className="size-4" aria-hidden="true" />{label}</Button>
      {open ? <PrintDocumentDialog {...document} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
