"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileManagerClient } from "@/components/dashboard/file-manager-client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { useTenantModuleAccess } from "@/hooks/use-tenant-module-access";
import axios from "axios";
import api from "@/lib/api";
import { getTenantId, isTenantSession } from "@/lib/runtime-context";

const MAX_PDF_BYTES = 4 * 1024 * 1024;

type PickerEntry = {
  id: number;
  media_details?: { name?: string; download_name?: string; size?: number };
};

export function LetterPdfAttachment({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: File | null;
  disabled?: boolean;
  onChange: (file: File | null) => void;
}) {
  const inputId = useId();
  const { hasAnyPermission } = usePermissions();
  const { hasModule } = useTenantModuleAccess();
  const canBrowse =
    hasAnyPermission(["view_storage", "manage_storage"]) &&
    (!isTenantSession() ||
      ["file_manager", "media_library", "video_player", "audio_player"].some(
        hasModule,
      ));
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  function changeDialog(next: boolean) {
    if (!next) {
      request.current?.abort();
      request.current = null;
      setLoading(false);
    }
    setError("");
    setOpen(next);
  }

  function chooseLocal(file?: File) {
    setError("");
    if (!file) return;
    if (file.size > MAX_PDF_BYTES || !file.size) {
      setError("Choose a PDF between 1 byte and 4 MB.");
      return;
    }
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Choose a PDF file.");
      return;
    }
    onChange(file);
  }

  async function chooseFromManager(entry: PickerEntry) {
    if (request.current) return;
    if (entry.media_details?.size && entry.media_details.size > MAX_PDF_BYTES) {
      setError("Choose a PDF up to 4 MB.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setLoading(true);
    try {
      // The standard download route enforces the selected file’s workspace and access permissions.
      const { data } = await api.get<Blob>("/files/" + entry.id + "/download", {
        responseType: "blob",
        signal: controller.signal,
      });
      if (!data.size || data.size > MAX_PDF_BYTES)
        throw new Error("Choose a PDF up to 4 MB.");
      const signature = await data.slice(0, 5).text();
      if (signature !== "%PDF-")
        throw new Error("The selected file is not a readable PDF.");
      if (controller.signal.aborted) return;
      const originalName =
        entry.media_details?.download_name ||
        entry.media_details?.name ||
        "selected-letter.pdf";
      const name = originalName.toLowerCase().endsWith(".pdf")
        ? originalName
        : originalName + ".pdf";
      if (input.current) input.current.value = "";
      onChange(new File([data], name, { type: "application/pdf" }));
      changeDialog(false);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error && !axios.isAxiosError(cause)
            ? cause.message
            : "Could not read that PDF from File Manager. Check whether you can still open it and try again.",
        );
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <fieldset className="space-y-2 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm" htmlFor={inputId}>
          Upload PDF from your device
          <Input
            id={inputId}
            ref={input}
            type="file"
            accept=".pdf,application/pdf"
            disabled={disabled}
            onChange={(event) => {
              chooseLocal(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {canBrowse && (
          <Dialog open={open} onOpenChange={changeDialog}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" disabled={disabled}>
                Choose from File Manager
              </Button>
            </DialogTrigger>
            <DialogContent
              className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-none overflow-auto sm:max-w-5xl"
              onSubmit={(event) => event.stopPropagation()}
            >
              <DialogHeader>
                <DialogTitle>Choose the original PDF</DialogTitle>
                <DialogDescription>
                  Choose a PDF up to 4 MB. The letter keeps a copy of the
                  original when you save the draft.
                </DialogDescription>
              </DialogHeader>
              {loading && <p role="status">Reading the selected PDF…</p>}
              {error && <p role="alert">{error}</p>}
              <FileManagerClient
                tenantName={getTenantId() ?? undefined}
                isPickerMode
                onFileSelect={(file) => void chooseFromManager(file)}
                acceptedFileTypes=".pdf,application/pdf"
                acceptedFileDescription="a PDF up to 4 MB"
              />
            </DialogContent>
          </Dialog>
        )}
      </div>
      {value && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="break-all text-sm">
            Selected PDF: {value.name}
          </p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            Remove selected PDF
          </Button>
        </div>
      )}
      {!open && error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
