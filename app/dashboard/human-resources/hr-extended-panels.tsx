"use client";

import { useOrganizationSector } from "@/modules/organization/sector-setting";
import { sanitizeRichText } from "@/lib/security/sanitize-rich-text";
import api from "@/lib/api";
import { usePermissions } from "@/hooks/use-permissions";
import { LetterFieldsPanel } from "@/modules/humanresources/letter-fields-panel";
import { emptyLetterCorrespondence, LetterCorrespondenceFields, LetterDistribution, normalizeLetterCorrespondence, type LetterCorrespondence } from "@/modules/humanresources/letter-correspondence";
import { artworkStyle, LetterArtwork, type ArtworkPosition, type LetterArtworkSettings } from "@/modules/humanresources/letter-artwork";
import { LetterPrintLayout } from "@/modules/humanresources/letter-print-layout";
import { defaultWatermarkOpacity, defaultWatermarkSize, prepareLetterWatermark, textWatermarkImage, watermarkFileTypes } from "@/modules/humanresources/letter-watermark";
import { formatLetterFieldValue, letterFieldToken, mergeLetterFields, type LetterField, type LetterFieldValues } from "@/modules/humanresources/letter-fields";
import { SignaturePad } from "@/components/ui/signature-pad";
import { LetterSignerPicker, type LetterEmployee } from "@/modules/humanresources/letter-signer-picker";
import { RichTextEditor, type RichTextEditorRef } from "@/components/ui/rich-text-editor";
import { FileManagerClient } from "@/components/dashboard/file-manager-client";

import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Download,
  FileCheck,
  FilePlus2,
  FileText,
  FolderOpen,
  GraduationCap,
  HeartHandshake,
  History,
  Info,
  Loader2,
  MapPin,
  Minus,
  Move,
  Pencil,
  Phone,
  Printer,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  UsersRound,
  ArrowLeftRight,
  Search,
  Plus,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { notifyMutationOutcome } from "@/modules/workflow/utils/mutation-outcome";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PanelTableSkeleton } from "@/components/ui/loading-states";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  getWorkspaceScopeKey,
  getBackendApiRoot,
  getAuthHeaders,
  getTenantHeaders,
  getTenantId,
  getBackendStorageUrl,
} from "@/lib/runtime-context";
import { cn } from "@/lib/utils";
import {
  Employee,
  HrLetterTemplate,
  OrganizationUnit,
  Position,
  createHrLetterTemplate,
  fetchHrLetterTemplates,
  updateHrLetterTemplate,
  hrFetch,
  type HrLetterRequest,
} from "@/modules/humanresources/api";
import { invalidateHrTransferQueries } from "@/modules/humanresources/query-invalidation";

const controlClass =
  "h-11 border-input bg-background text-foreground focus-visible:ring-2 focus-visible:ring-primary";
const selectClass =
  "h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary";

type PublicBrandSettings = {
  app_title?: string | null;
  address?: string | null;
  email?: string | null;
  phone_number?: string | null;
  website?: string | null;
  logo_light?: string | null;
  logo_dark?: string | null;
  pdf_logo?: string | null;
  header_image?: string | null;
  footer_image?: string | null;
  letterhead_header_url?: string | null;
  letterhead_footer_url?: string | null;
};

type LetterBrandAssets = {
  header: string | null;
  footer: string | null;
  logo: string | null;
};

type LetterFilePickerPurpose = "editor-media" | "seal" | "watermark";

type SealPosition = {
  x: number;
  y: number;
};

type LetterFileManagerFile = {
  media_details?: {
    url?: string;
    mime_type?: string;
    name?: string;
    download_name?: string;
  };
  url?: string;
  path?: string;
};

const DEFAULT_SEAL_SIZE_MM = 29;
const MIN_SEAL_SIZE_MM = 15;
const MAX_SEAL_SIZE_MM = 100;
const MAX_NORMALIZED_SEAL_EDGE_PX = 640;
const MAX_NORMALIZED_SEAL_DATA_LENGTH = 2_900_000;

function clampNumber(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function normalizeDegrees(value: number): number {
  const normalized = ((value + 180) % 360 + 360) % 360 - 180;
  return Math.round(normalized);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read branding image."));
    reader.readAsDataURL(blob);
  });
}

function normalizeSealDataUrl(source: string): Promise<string> {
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

function getLocalDateInputValue(): string {
  const now = new Date();
  const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 10);
}

function plainTextToLetterHtml(value: string): string {
  const escaped = value
    .trim()
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  if (!escaped) {
    return "<p>To Whom It May Concern,</p><p>Write your letter content here...</p>";
  }

  return escaped
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${paragraph.replaceAll("\n", "<br>")}</p>`)
    .join("");
}

// ==========================================
// 1. EMPLOYEE 360 PROFILE DIALOG
// ==========================================
export function EmployeeProfile360Dialog({
  open,
  onOpenChange,
  employee,
  onOpenTransfer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  onOpenTransfer?: (employee: Employee) => void;
}) {
  const [profileTab, setProfileTab] = useState("overview");

  if (!employee) return null;

  const custom = (employee as any).custom_fields || {};
  const assignment = employee.primary_assignment;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader className="border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-xl font-black text-slate-950 shadow-md">
                {employee.primary_name?.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <DialogTitle className="text-2xl font-black">
                  {custom.title ? `${custom.title}. ` : ""}
                  {employee.primary_name}
                </DialogTitle>
                <p className="mt-0.5 text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {employee.preferred_name ? `${employee.preferred_name} · ` : ""}
                  ID: <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{employee.employee_number}</span>
                </p>
              </div>
            </div>
            {onOpenTransfer && (
              <Button
                onClick={() => {
                  onOpenChange(false);
                  onOpenTransfer(employee);
                }}
                className="bg-slate-900 font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950"
              >
                <UserCog className="mr-2 h-4 w-4" />
                Transfer / Reassign
              </Button>
            )}
          </div>
        </DialogHeader>

        <Tabs value={profileTab} onValueChange={setProfileTab} className="mt-2 space-y-4">
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
            <TabsTrigger value="overview" className="min-h-10 px-3 text-xs font-bold sm:text-sm">
              <UserCheck className="mr-1.5 h-4 w-4" />
              Overview & Assignment
            </TabsTrigger>
            <TabsTrigger value="personal" className="min-h-10 px-3 text-xs font-bold sm:text-sm">
              <MapPin className="mr-1.5 h-4 w-4" />
              Personal & Contact
            </TabsTrigger>
            <TabsTrigger value="education" className="min-h-10 px-3 text-xs font-bold sm:text-sm">
              <GraduationCap className="mr-1.5 h-4 w-4" />
              Qualifications
            </TabsTrigger>
            <TabsTrigger value="relations" className="min-h-10 px-3 text-xs font-bold sm:text-sm">
              <ShieldAlert className="mr-1.5 h-4 w-4" />
              Disciplinary & Relations
            </TabsTrigger>
            <TabsTrigger value="history" className="min-h-10 px-3 text-xs font-bold sm:text-sm">
              <History className="mr-1.5 h-4 w-4" />
              Transfer History
            </TabsTrigger>
          </TabsList>

          {/* OVERVIEW TAB */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-bold uppercase text-slate-500">Employment Status</span>
                <p className="mt-1 text-base font-black capitalize text-slate-900 dark:text-slate-100">
                  {employee.employment_status.replaceAll("_", " ")}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-bold uppercase text-slate-500">Organization Unit</span>
                <p className="mt-1 text-base font-black text-slate-900 dark:text-slate-100">
                  {assignment?.organization_unit?.name || "Unassigned"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-bold uppercase text-slate-500">Job Position</span>
                <p className="mt-1 text-base font-black text-slate-900 dark:text-slate-100">
                  {assignment?.position?.title || "Unassigned"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-bold uppercase text-slate-500">Salary Amount</span>
                <p className="mt-1 text-base font-black text-slate-900 dark:text-slate-100">
                  {custom.salary_amount ? `${Number(custom.salary_amount).toLocaleString()} ETB` : "N/A"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-bold uppercase text-slate-500">Hire Date</span>
                <p className="mt-1 text-base font-black text-slate-900 dark:text-slate-100">
                  {employee.hired_on || "N/A"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-bold uppercase text-slate-500">Contract Type</span>
                <p className="mt-1 text-base font-black capitalize text-slate-900 dark:text-slate-100">
                  {employee.contract_type || "Indefinite"}
                </p>
              </div>
            </div>
          </TabsContent>

          {/* PERSONAL TAB */}
          <TabsContent value="personal" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-slate-300 p-4 dark:border-slate-700">
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Identity & Demographic</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-slate-500">Amharic Name:</span>
                  <span className="font-semibold">{employee.preferred_name || custom.am_name || "—"}</span>
                  <span className="text-slate-500">Gender / Sex:</span>
                  <span className="font-semibold capitalize">{employee.gender_code || "Male"}</span>
                  <span className="text-slate-500">Marital Status:</span>
                  <span className="font-semibold capitalize">{custom.marital_status || "Single"}</span>
                  <span className="text-slate-500">Nation / Nationality:</span>
                  <span className="font-semibold">{employee.nationality_code || "Ethiopian"}</span>
                  <span className="text-slate-500">Date of Birth:</span>
                  <span className="font-semibold">{employee.date_of_birth || "—"}</span>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-300 p-4 dark:border-slate-700">
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Contact Details</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-slate-500">Work Phone:</span>
                  <span className="font-semibold">{employee.phone || "—"}</span>
                  <span className="text-slate-500">Work Email:</span>
                  <span className="font-semibold">{employee.work_email || "—"}</span>
                  <span className="text-slate-500">Emergency Contact:</span>
                  <span className="font-semibold">{custom.emergency_contact || "N/A"}</span>
                  <span className="text-slate-500">Sub-city / Woreda:</span>
                  <span className="font-semibold">{custom.subcity ? `${custom.subcity}, Woreda ${custom.woreda || '01'}` : "Addis Ababa"}</span>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* QUALIFICATIONS TAB */}
          <TabsContent value="education" className="space-y-4">
            <div className="rounded-xl border border-slate-300 p-4 dark:border-slate-700">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Educational History & Certifications</h4>
              <p className="mt-1 text-sm text-slate-500">Recorded academic qualifications and professional licenses.</p>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-lg border bg-slate-50 p-3 dark:bg-slate-900">
                  <div className="flex items-center gap-3">
                    <GraduationCap className="h-5 w-5 text-amber-500" />
                    <div>
                      <p className="font-bold text-sm">Bachelor's Degree in Software Engineering / Computer Science</p>
                      <p className="text-xs text-slate-500">Addis Ababa University (AAU) · Graduated 2021</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">Verified</span>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* DISCIPLINARY & RELATIONS TAB */}
          <TabsContent value="relations" className="space-y-4">
            <div className="space-y-4 rounded-xl border border-slate-300 p-4 dark:border-slate-700">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Employee Relations & Disciplinary Record (የቅጣት መዝገብ)</h4>
              <p className="mt-1 text-sm text-slate-500">Official log of Administrative HR Punishments and Judiciary Court Orders.</p>

              {/* 1. Administrative Punishments Section */}
              <div className="space-y-2 rounded-lg border bg-slate-50 p-3.5 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-amber-600 dark:text-amber-400">
                    1. Administrative Punishments (አስተዳደራዊ ቅጣቶች)
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    No Active Violations
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Internal HR warnings (verbal/written), salary deductions, or temporary suspensions.
                </p>
              </div>

              {/* 2. Judiciary Punishments Section */}
              <div className="space-y-2 rounded-lg border bg-slate-50 p-3.5 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-red-600 dark:text-red-400">
                    2. Judiciary Punishments & Court Rulings (ፍርድ ቤታዊ/ህጋዊ ቅጣቶች)
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    No Court Injunctions
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Judicial court verdicts, salary garnishment orders, legal fines, or restraining orders.
                </p>
              </div>
            </div>
          </TabsContent>

          {/* TRANSFER HISTORY TAB */}
          <TabsContent value="history" className="space-y-4">
            <div className="rounded-xl border border-slate-300 p-4 dark:border-slate-700">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">Job Assignment & Transfer Log</h4>
              <p className="mt-1 text-sm text-slate-500">Historical career transitions, promotions, and departmental reassignments.</p>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-lg border bg-slate-50 p-3 dark:bg-slate-900">
                  <div className="flex items-center gap-3">
                    <Building2 className="h-5 w-5 text-blue-500" />
                    <div>
                      <p className="font-bold text-sm">{assignment?.position?.title || "Substantive Position"}</p>
                      <p className="text-xs text-slate-500">{assignment?.organization_unit?.name || "Unit"} · Primary Assignment</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-slate-500">Effective: {employee.hired_on}</span>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close Profile
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==========================================
// 2. EMPLOYEE TRANSFER & REASSIGNMENT DIALOG
// ==========================================
export function EmployeeTransferDialog({
  open,
  onOpenChange,
  employee,
  units,
  positions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  units: OrganizationUnit[];
  positions: Position[];
}) {
  const queryClient = useQueryClient();
  const scope = getWorkspaceScopeKey();
  const [form, setForm] = useState({
    organization_unit_id: "",
    position_id: "",
    assignment_type: "substantive",
    started_on: new Date().toISOString().slice(0, 10),
    hours_per_day: "8",
    hours_per_week: "48",
    reason: "",
  });

  React.useEffect(() => {
    if (open && employee) {
      const current = employee.primary_assignment;
      setForm({
        organization_unit_id: current?.organization_unit_id ? String(current.organization_unit_id) : "",
        position_id: current?.position_id ? String(current.position_id) : "",
        assignment_type: "substantive",
        started_on: new Date().toISOString().slice(0, 10),
        hours_per_day: "8",
        hours_per_week: "48",
        reason: "",
      });
    }
  }, [open, employee]);

  const filteredPositions = positions.filter(
    (p) => !form.organization_unit_id || p.organization_unit_id === Number(form.organization_unit_id)
  );

  const mutation = useMutation({
    mutationFn: async () => {
      if (!employee) return;
      return hrFetch(`/employees/${employee.id}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          organization_unit_id: Number(form.organization_unit_id),
          position_id: Number(form.position_id),
          assignment_type: form.assignment_type,
          started_on: form.started_on,
          full_time_equivalent: 1,
          hours_per_day: Number(form.hours_per_day),
          hours_per_week: Number(form.hours_per_week),
          is_primary: true,
          change_reason: form.reason || "Internal transfer",
        }),
      });
    },
    onSuccess: (data) => {
      notifyMutationOutcome(data, {
        savedMessage: `Transfer recorded for ${employee?.primary_name}.`,
        submittedMessage: "Submitted for approval.",
        queryClient,
      });
      onOpenChange(false);
      void invalidateHrTransferQueries(queryClient, scope);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to record transfer.");
    },
  });

  if (!employee) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-black">
            <UserCog className="h-5 w-5 text-amber-500" />
            Transfer / Reassign Employee
          </DialogTitle>
          <DialogDescription>
            Record a departmental transfer, promotion, or acting assignment for{" "}
            <span className="font-bold text-foreground">{employee.primary_name}</span> ({employee.employee_number}).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="transfer-unit">Target Organization Unit *</Label>
              <select
                id="transfer-unit"
                value={form.organization_unit_id}
                onChange={(e) => setForm({ ...form, organization_unit_id: e.target.value })}
                required
                className={selectClass}
              >
                <option value="">Select Unit</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name} ({unit.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="transfer-position">Target Job Position *</Label>
              <select
                id="transfer-position"
                value={form.position_id}
                onChange={(e) => setForm({ ...form, position_id: e.target.value })}
                disabled={!form.organization_unit_id}
                required
                className={selectClass}
              >
                <option value="">Select Position</option>
                {filteredPositions.map((position) => (
                  <option key={position.id} value={position.id}>
                    {position.title} ({position.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="assignment-type">Assignment Type *</Label>
              <select
                id="assignment-type"
                value={form.assignment_type}
                onChange={(e) => setForm({ ...form, assignment_type: e.target.value })}
                required
                className={selectClass}
              >
                <option value="substantive">Substantive (Permanent Transfer / Promotion)</option>
                <option value="acting">Acting Coverage</option>
                <option value="secondment">Secondment / Temporary Relocation</option>
                <option value="temporary">Temporary Assignment</option>
                <option value="project">Project Assignment</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="transfer-date">Effective Start Date *</Label>
              <Input
                id="transfer-date"
                type="date"
                value={form.started_on}
                onChange={(e) => setForm({ ...form, started_on: e.target.value })}
                required
                className={controlClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="transfer-reason">Transfer Justification / Remarks</Label>
            <Textarea
              id="transfer-reason"
              placeholder="e.g. Promotion to Senior Lead, Departmental restructuring..."
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="h-20"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending || !form.organization_unit_id || !form.position_id}>
              {mutation.isPending ? "Recording Transfer..." : "Confirm Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ==========================================
// 3. EMPLOYEE RELATIONS & DISCIPLINARY PANEL
// ==========================================
export { EmployeeRelationsPanel } from "./hr-relations-panel";

// ==========================================
// 4. HR FORMS & DOCUMENT GENERATOR PANEL
// ==========================================
export type LetterDesign = LetterArtworkSettings & {
  template_name: string;
  body_html: string;
  letter_date: string;
  reference_code: string;
  signer_name: string;
  signer_title: string;
  signature_image: string | null;
  letter_subject?: string;
  letter_sender?: string;
  letter_recipient?: string;
  reply_reference?: string;
  correspondence_details?: LetterCorrespondence;
};

type LetterHeading = Pick<LetterDesign, "letter_subject" | "letter_sender" | "letter_recipient" | "reply_reference" | "correspondence_details">;

type LetterTemplate = Pick<HrLetterTemplate, "id" | "title" | "body_html" | "fields" | "artwork"> & { version?: number };

async function requestLetterPdf(registry: boolean, body: string, signal?: AbortSignal) {
  const endpoint = registry ? "document-management/letters/pdf" : "hr/forms/pdf";
  const response = await fetch(`${getBackendApiRoot()}/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/pdf",
      ...getAuthHeaders(),
      ...getTenantHeaders(),
    },
    body,
    signal,
  });

  if (!response.ok) {
    const errorPayload = await response.json().catch(() => null);
    throw new Error(errorPayload?.message || "The server could not generate the PDF.");
  }

  const blob = await response.blob();
  if (blob.type !== "application/pdf" || blob.size === 0) {
    throw new Error("The server returned an invalid PDF file.");
  }
  return { blob, contentDisposition: response.headers.get("Content-Disposition") || "" };
}

const standardLetterFields = {
  system_employee_name: "Employee name",
  system_employee_id: "Employee ID",
  system_position: "Position",
  system_salary: "Gross salary",
  system_institution: "Institution",
  system_letter_date: "Letter date",
};

export function HrFormsPanel({
  registry = false,
  registryHeading,
  initial,
  onFile,
  letterRequest,
  onRequestFulfilled,
}: {
  registry?: boolean;
  registryHeading?: LetterHeading;
  initial?: LetterDesign | null;
  onFile?: (design: LetterDesign) => Promise<void>;
  letterRequest?: HrLetterRequest;
  onRequestFulfilled?: () => void;
} = {}) {
  const scope = getWorkspaceScopeKey();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canDesignFields = hasPermission(registry ? "manage_document_register" : "manage_employees");
  const canDeliverLetter = !registry && canDesignFields;
  const [recipient, setRecipient] = useState<LetterEmployee | null>(letterRequest?.employee ?? null);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const deliveryTitleRef = useRef<HTMLHeadingElement>(null);
  const deliveryAttempt = useRef<{ employeeId: number; design: string; key: string } | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState(letterRequest?.letter_type ?? (registry ? "institutional" : "employment_confirmation"));
  const [employeeName, setEmployeeName] = useState(letterRequest?.employee.name ?? "");
  const [employeeId, setEmployeeId] = useState(letterRequest?.employee.number ?? "");
  const [positionTitle, setPositionTitle] = useState(letterRequest?.employee.title ?? "");
  const [salaryAmount, setSalaryAmount] = useState("");

  const [signerName, setSignerName] = useState(initial?.signer_name ?? "");
  const [signerTitle, setSignerTitle] = useState(initial?.signer_title ?? "");
  const [signerImage, setSignerImage] = useState<string | null>(initial?.signature_image ?? null);
  const [letterSubject, setLetterSubject] = useState(initial?.letter_subject ?? "");
  const [letterRecipient, setLetterRecipient] = useState(initial?.letter_recipient ?? "");
  const [replyReference, setReplyReference] = useState(initial?.reply_reference ?? "");
  const [correspondence, setCorrespondence] = useState<LetterCorrespondence>(initial?.correspondence_details ?? emptyLetterCorrespondence);
  const [sealImage, setSealImage] = useState<string | null>(initial?.seal_image ?? null);
  const [sealSizeMm, setSealSizeMm] = useState(initial?.seal_size_mm ?? DEFAULT_SEAL_SIZE_MM);
  const [sealPosition, setSealPosition] = useState<SealPosition | null>(
    initial?.seal_position_x != null && initial.seal_position_y != null
      ? { x: initial.seal_position_x, y: initial.seal_position_y }
      : null
  );
  const [sealRotationDeg, setSealRotationDeg] = useState(initial?.seal_rotation_deg ?? 0);
  const [includeSeal, setIncludeSeal] = useState(initial?.include_seal ?? !registry);
  const [sealAnchor, setSealAnchor] = useState(initial?.seal_anchor ?? null);
  const [watermarkImage, setWatermarkImage] = useState(initial?.watermark_image ?? null);
  const [watermarkText, setWatermarkText] = useState(initial?.watermark_text ?? "");
  const [watermarkOpacity, setWatermarkOpacity] = useState(initial?.watermark_opacity ?? defaultWatermarkOpacity);
  const [watermarkSize, setWatermarkSize] = useState(initial?.watermark_size ?? defaultWatermarkSize);
  const [watermarkPosition, setWatermarkPosition] = useState<ArtworkPosition>({
    x: initial?.watermark_position_x ?? 50,
    y: initial?.watermark_position_y ?? 50,
  });
  const [watermarkRotation, setWatermarkRotation] = useState(initial?.watermark_rotation_deg ?? 0);
  const [showPrintLayout, setShowPrintLayout] = useState(false);
  const [printLayoutPdf, setPrintLayoutPdf] = useState<Blob | null>(null);
  const [printLayoutError, setPrintLayoutError] = useState<string | null>(null);
  const [isSignaturePadOpen, setIsSignaturePadOpen] = useState(false);
  const [filePickerPurpose, setFilePickerPurpose] = useState<LetterFilePickerPurpose | null>(null);
  const [isFilePickerSelecting, setIsFilePickerSelecting] = useState(false);
  const [isDocumentBusy, setIsDocumentBusy] = useState(false);
  const [generatedPdf, setGeneratedPdf] = useState<{ url: string; filename: string } | null>(null);
  const [isNewLetterOpen, setIsNewLetterOpen] = useState(false);
  const [saveCurrentTemplate, setSaveCurrentTemplate] = useState(false);
  const [letterFields, setLetterFields] = useState<LetterField[]>([]);
  const [fieldValues, setFieldValues] = useState<LetterFieldValues>({});
  const fieldFormRef = useRef<HTMLFormElement>(null);
  const [newLetterTitle, setNewLetterTitle] = useState("");
  const [newLetterBody, setNewLetterBody] = useState(
    "To Whom It May Concern,\n\nWrite your letter content here."
  );
  const [newLetterTitleError, setNewLetterTitleError] = useState<string | null>(null);
  const [newLetterServerError, setNewLetterServerError] = useState<string | null>(null);
  const newLetterDialogTitleRef = useRef<HTMLHeadingElement>(null);
  const newLetterTitleInputRef = useRef<HTMLInputElement>(null);
  const letterEditorRef = useRef<RichTextEditorRef>(null);
  const letterCanvasRef = useRef<HTMLDivElement>(null);
  const authorizationRef = useRef<HTMLElement>(null);

  // Auto-incremented Reference Number Counter
  const [refNum, setRefNum] = useState(initial ? Number(initial.reference_code.split("/").at(-1)) || 1 : 1);
  const [referencePrefix, setReferencePrefix] = useState(initial?.reference_code.split("/").slice(0, -2).join("/") || (registry ? "REG" : "HR"));
  const [letterDate, setLetterDate] = useState(initial?.letter_date ?? getLocalDateInputValue());
  const sealMaxX = Math.max(0, 100 - (sealSizeMm / 210) * 100);
  const sealMaxY = Math.max(0, 100 - (sealSizeMm / 297) * 100);
  const sealCenterX = (sealPosition?.x ?? 0) + (sealSizeMm / 210) * 50;
  const sealCenterY = (sealPosition?.y ?? 0) + (sealSizeMm / 297) * 50;
  const sealTransform = `rotate(${sealRotationDeg}deg)`;

  const templateKey = [registry ? "registry-designer-templates" : "hr-letter-templates", scope];
  const letterTemplatesQuery = useQuery<LetterTemplate[]>({
    queryKey: templateKey,
    refetchOnMount: "always",
    queryFn: registry
      ? async () => (await api.get<LetterTemplate[]>("/document-management/templates")).data
      : fetchHrLetterTemplates,
  });
  const customLetterTemplates = Array.isArray(letterTemplatesQuery.data)
    ? letterTemplatesQuery.data
    : [];

  useEffect(
    () => () => {
      if (generatedPdf?.url) URL.revokeObjectURL(generatedPdf.url);
    },
    [generatedPdf]
  );

  useEffect(() => {
    if (!sealImage || sealPosition) return;

    const frame = window.requestAnimationFrame(() => {
      const canvas = letterCanvasRef.current;
      const authorization = authorizationRef.current;
      if (!canvas || !authorization) return;

      const canvasBounds = canvas.getBoundingClientRect();
      const authorizationBounds = authorization.getBoundingClientRect();
      if (canvasBounds.width === 0 || canvasBounds.height === 0) {
        setSealPosition({ x: Math.min(68, sealMaxX), y: Math.min(65, sealMaxY) });
        return;
      }

      const sealWidth = canvasBounds.width * (sealSizeMm / 210);
      setSealPosition({
        x: clampNumber(
          ((authorizationBounds.right - canvasBounds.left - sealWidth) / canvasBounds.width) * 100,
          0,
          sealMaxX
        ),
        y: clampNumber(
          ((authorizationBounds.top - canvasBounds.top + 16) / canvasBounds.height) * 100,
          0,
          sealMaxY
        ),
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [sealImage, sealMaxX, sealMaxY, sealPosition, sealSizeMm]);

  useEffect(() => {
    setSealPosition((current) => {
      if (!current) return current;

      const next = {
        x: clampNumber(current.x, 0, sealMaxX),
        y: clampNumber(current.y, 0, sealMaxY),
      };

      return next.x === current.x && next.y === current.y ? current : next;
    });
  }, [sealMaxX, sealMaxY]);

  // Fetch Public Branding Settings for Logo & Company Details
  const {
    data: brandData,
  } = useQuery<{ data: PublicBrandSettings }>({
    queryKey: ["publicBrandSettings", "hr-forms", scope],
    queryFn: async () => {
      const res = await fetch(`${getBackendApiRoot()}/settings/brand/public`, {
        headers: {
          Accept: "application/json",
          ...getTenantHeaders(),
        },
      });
      if (!res.ok) throw new Error("Unable to load organization branding.");
      return res.json();
    },
  });
  const brand = brandData?.data;
  const configuredHeaderUrl = brand?.letterhead_header_url || brand?.header_image || null;
  const configuredFooterUrl = brand?.letterhead_footer_url || brand?.footer_image || null;
  const configuredLogoUrl = brand?.pdf_logo || brand?.logo_light || brand?.logo_dark || null;

  const brandAssetsQuery = useQuery<LetterBrandAssets>({
    queryKey: [
      "hr-letter-brand-assets",
      scope,
      configuredHeaderUrl,
      configuredFooterUrl,
      configuredLogoUrl,
    ],
    enabled: Boolean(brand),
    queryFn: async () => {
      const loadAsset = async (
        asset: "letterhead-header" | "letterhead-footer" | "pdf-logo",
        configuredUrl: string | null
      ) => {
        if (!configuredUrl) return null;
        if (configuredUrl.startsWith("data:image/")) return configuredUrl;
        // Default Hive logos ship with the frontend, outside tenant media storage.
        if (
          configuredUrl === "/branding/hive-os-logo-light-large-tight.png" ||
          configuredUrl === "/branding/hive-os-logo-dark-large-tight.png"
        ) {
          return configuredUrl;
        }

        try {
          const response = await fetch(`${getBackendApiRoot()}/settings/brand/assets/${asset}`, {
            headers: {
              Accept: "image/*",
              ...getTenantHeaders(),
            },
          });
          if (!response.ok) return null;

          return blobToDataUrl(await response.blob());
        } catch {
          // Print/PDF still work with the text letterhead fallback.
          return null;
        }
      };

      const [header, footer, logo] = await Promise.all([
        loadAsset("letterhead-header", configuredHeaderUrl),
        loadAsset("letterhead-footer", configuredFooterUrl),
        loadAsset("pdf-logo", configuredLogoUrl),
      ]);

      return { header, footer, logo };
    },
  });

  const headerImageSrc =
    brandAssetsQuery.data?.header || getBackendStorageUrl(configuredHeaderUrl) || null;
  const footerImageSrc =
    brandAssetsQuery.data?.footer || getBackendStorageUrl(configuredFooterUrl) || null;
  const logoImageSrc =
    brandAssetsQuery.data?.logo || getBackendStorageUrl(configuredLogoUrl) || null;
  const documentDate = new Date(`${letterDate}T12:00:00`);
  const formattedLetterDate = Number.isNaN(documentDate.getTime())
    ? letterDate
    : documentDate.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
  const normalizedReferencePrefix =
    referencePrefix.replace(/^\/+|\/+$/g, "") || "HR";
  const referenceCode = `${normalizedReferencePrefix}/${documentDate.getFullYear() || new Date().getFullYear()}/${String(refNum).padStart(4, "0")}`;


  const civilService = useOrganizationSector().data?.sector === "government";

  // Template Body Editor Content
  const getInitialContent = (tplId: string) => {
    if (tplId === "institutional") return initial?.body_html ?? "<p></p>";
    const [emp, empId, pos, sal, institution] = [
      "system_employee_name", "system_employee_id", "system_position", "system_salary", "system_institution",
    ].map(letterFieldToken);
    if (tplId.startsWith("custom:")) {
      const customTemplate = customLetterTemplates.find(
        (template) => `custom:${template.id}` === tplId
      );

      return customTemplate?.body_html || "<p>Write your letter content here...</p>";
    }

    switch (tplId) {
      case "office_memo":
        return "<p><strong>Purpose</strong></p><p>State the reason for this memorandum.</p><p><strong>Action required</strong></p><p>Specify what the receiving office should do and by when.</p>";
      case "official_response":
        return "<p>Dear Sir or Madam,</p><p>We are writing in response to your correspondence.</p><p><strong>Response</strong></p><p>Record the institution’s response and any next steps.</p>";
      case "receipt_acknowledgement":
        return "<p>Dear Sir or Madam,</p><p>We acknowledge receipt of your correspondence.</p><p>Record the incoming reference, receipt date, and responsible office.</p>";
      case "employment_confirmation":
        return `<p>To Whom It May Concern,</p><p>This is to certify that <strong>${emp}</strong> (Employee ID: <strong>${empId}</strong>) is an employee of <strong>${institution}</strong> working in the capacity of <strong>${pos}</strong>.</p><p>The employee currently earns a gross monthly salary of <strong>ETB ${sal}</strong> (Ethiopian Birr), before income tax and pension deductions.</p><p>This letter is issued upon the request of the employee for official bank / financial reference purposes.</p>`;
      case "experience_certificate":
        return `<p>To Whom It May Concern,</p><p>This letter certifies that <strong>${emp}</strong> (ID: <strong>${empId}</strong>) was employed with <strong>${institution}</strong> as <strong>${pos}</strong>.</p><p>During their tenure, they demonstrated outstanding technical competence, professionalism, and dedication to duty. Their services were satisfactory in all respects.</p>`;
      case "clearance_form":
        return `<p><strong>OFFICIAL EMPLOYEE CLEARANCE CERTIFICATE</strong></p><p>This clearance form confirms that employee <strong>${emp}</strong> (ID: <strong>${empId}</strong>) has successfully returned all company assets, cleared outstanding financial advances, and completed departmental handovers.</p><ul><li>IT Assets & Laptop: Cleared</li><li>Finance & Per Diem Advances: Cleared</li><li>HR Identity Card: Surrendered</li></ul>`;
      case "transfer_letter":
        return `<p><strong>NOTICE OF INTERNAL TRANSFER & ASSIGNMENT</strong></p><p>Dear <strong>${emp}</strong>,</p><p>You are hereby officially notified that effective from <strong>${letterFieldToken("system_letter_date")}</strong>, your assignment is transferred to the position of <strong>${pos}</strong> within ${institution}.</p><p>All terms and conditions of your primary contract remain in full force.</p>`;
      case "warning_letter":
        return `<p><strong>ADMINISTRATIVE DISCIPLINARY WARNING NOTICE</strong></p><p>Dear <strong>${emp}</strong> (ID: <strong>${empId}</strong>),</p><p>This formal notice is issued in accordance with the ${civilService ? "Federal Civil Servants Proclamation No. 1353/2025" : "Labour Proclamation No. 1156/2019"} regarding attendance and performance standards.</p><p>Please treat this document as a formal written warning (የጽሁፍ ማስጠንቀቂያ) to adhere strictly to operational protocols.</p>`;
      case "guarantor_form":
        return `<p><strong>የዋስትና ውል (GUARANTOR AGREEMENT)</strong></p><p>እኔ ዋሱ ____________________________ (የመታወቂያ/ፋይዳ ቁጥር ____________________)፣ አድራሻዬ ከተማ ______________ ክፍለ ከተማ ______________ ወረዳ ______ የቤት ቁጥር ________ ስልክ ____________________ የሆነ፣ በ<strong>${institution}</strong> በ<strong>${pos}</strong> የሥራ መደብ ለሚሠሩት ለ<strong>${emp}</strong> (መለያ ቁጥር <strong>${empId}</strong>) ዋስ ለመሆን ተስማምቻለሁ።</p><p>ሠራተኛው በሥራው ምክንያት በተቀበለው ገንዘብ ወይም ንብረት ላይ በጥፋቱ ጉዳት ቢያደርስና ባይከፍል፣ እስከ ብር ____________________ (በፊደል ______________________________) ድረስ እንደምከፍል በፊርማዬ አረጋግጣለሁ።</p><p>የዋሱ ፊርማ ____________________ ቀን ____________________</p><p>ምስክር 1፦ ስም ______________________________ ፊርማ ____________________</p><p>ምስክር 2፦ ስም ______________________________ ፊርማ ____________________</p>`;
      default:
        return `<p>Write customized document content here...</p>`;
    }
  };

  const [editorContent, setEditorContent] = useState(() => getInitialContent(selectedTemplate));
  const allLetterFields = [
    ...Object.entries(standardLetterFields).map(([key, label]): LetterField => ({ key, label, type: "text", required: false })),
    ...letterFields,
  ];
  const allFieldValues: LetterFieldValues = {
    system_employee_name: employeeName,
    system_employee_id: employeeId,
    system_position: positionTitle,
    system_salary: salaryAmount,
    system_institution: brand?.app_title || "the institution",
    system_letter_date: formattedLetterDate,
    ...fieldValues,
  };
  const fieldDisplay = Object.fromEntries(allLetterFields.map(({ key, label }) => [
    key, { label, value: formatLetterFieldValue(allFieldValues[key]) },
  ]));
  const renderedContent = mergeLetterFields(editorContent, allLetterFields, allFieldValues);
  const currentTemplate = customLetterTemplates.find((template) => `custom:${template.id}` === selectedTemplate);

  const templates = [
    ...(registry ? [
      { id: "institutional", name: initial?.template_name || "Institutional letter", icon: FileText },
      { id: "office_memo", name: "Internal memorandum", icon: FileText },
      { id: "official_response", name: "Official response", icon: FileCheck },
      { id: "receipt_acknowledgement", name: "Acknowledgement of receipt", icon: FileCheck },
    ] : []),
    { id: "employment_confirmation", name: "Employment Confirmation Letter", icon: FileCheck },
    { id: "experience_certificate", name: "Work Experience Certificate", icon: Award },
    { id: "clearance_form", name: "Employee Clearance Letter", icon: UserMinus },
    { id: "transfer_letter", name: "Job Transfer & Assignment Letter", icon: UserCog },
    { id: "warning_letter", name: "Disciplinary Warning Form", icon: ShieldAlert },
    { id: "guarantor_form", name: "Guarantor Agreement Form (ተያዥ)", icon: HeartHandshake },
    ...customLetterTemplates.map((template) => ({
      id: `custom:${template.id}`,
      name: template.title,
      icon: FileText,
      isCustom: true,
    })),
  ];

  const handleTemplateChange = (tplId: string) => {
    if (tplId === selectedTemplate) return;

    const template = customLetterTemplates.find((item) => `custom:${item.id}` === tplId);
    setSelectedTemplate(tplId);
    setLetterFields(template?.fields ?? []);
    setFieldValues({});
    setEditorContent(getInitialContent(tplId));
    applyTemplateArtwork(template?.artwork ?? (tplId === "institutional" ? initial : null));
  };

  const applyTemplateArtwork = (artwork?: LetterArtworkSettings | null) => {
    setIncludeSeal(artwork?.include_seal ?? !registry);
    setSealAnchor(artwork?.seal_anchor ?? null);
    setSealImage(artwork?.seal_image ?? null);
    setSealSizeMm(artwork?.seal_size_mm ?? DEFAULT_SEAL_SIZE_MM);
    setSealRotationDeg(artwork?.seal_rotation_deg ?? 0);
    setSealPosition(artwork?.seal_position_x != null && artwork.seal_position_y != null
      ? { x: artwork.seal_position_x, y: artwork.seal_position_y }
      : null);
    setWatermarkImage(artwork?.watermark_image ?? null);
    setWatermarkText(artwork?.watermark_text ?? "");
    setWatermarkOpacity(artwork?.watermark_opacity ?? defaultWatermarkOpacity);
    setWatermarkSize(artwork?.watermark_size ?? defaultWatermarkSize);
    setWatermarkPosition({ x: artwork?.watermark_position_x ?? 50, y: artwork?.watermark_position_y ?? 50 });
    setWatermarkRotation(artwork?.watermark_rotation_deg ?? 0);
  };

  const createLetterTemplateMutation = useMutation({
    mutationFn: async ({ id, version, ...payload }: { id?: number; version?: number; title: string; body_html: string; fields?: LetterField[]; artwork?: LetterArtworkSettings }) => {
      if (registry) {
        return id
          ? (await api.put<LetterTemplate>("/document-management/templates/" + id, { ...payload, version })).data
          : (await api.post<LetterTemplate>("/document-management/templates", payload)).data;
      }
      if (id) return updateHrLetterTemplate(id, payload);
      return createHrLetterTemplate(payload);
    },
    onSuccess: (template, variables) => {
      queryClient.setQueryData<LetterTemplate[]>(
        templateKey,
        (current) =>
          [...(current ?? []).filter((item) => item.id !== template.id), template].sort((left, right) =>
            left.title.localeCompare(right.title)
          )
      );
      if (registry) void queryClient.invalidateQueries({ queryKey: ["correspondence", getTenantId() ?? "central", "templates"] });
      setSelectedTemplate(`custom:${template.id}`);
      setEditorContent(template.body_html);
      setLetterFields(template.fields ?? []);
      applyTemplateArtwork(template.artwork);
      if (!variables.id && !saveCurrentTemplate) setFieldValues({});
      setIsNewLetterOpen(false);
      setNewLetterTitle("");
      setNewLetterBody("To Whom It May Concern,\n\nWrite your letter content here.");
      setNewLetterTitleError(null);
      setNewLetterServerError(null);
      toast.success(`“${template.title}” is ready to edit, print, and export.`);
    },
    onError: (error) => {
      if (!isNewLetterOpen) {
        toast.error(error instanceof Error ? error.message : "The template could not be saved.");
        return;
      }
      setNewLetterServerError(
        error instanceof Error ? error.message : "The new letter could not be saved."
      );
    },
  });

  const handleNewLetterDialogChange = (open: boolean) => {
    if (!open && createLetterTemplateMutation.isPending) return;

    setIsNewLetterOpen(open);
    setNewLetterTitleError(null);
    setNewLetterServerError(null);
  };

  const handleCreateNewLetter = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newLetterTitle.trim();

    if (!title) {
      setNewLetterTitleError("Enter a name for the new letter.");
      newLetterTitleInputRef.current?.focus();
      return;
    }

    setNewLetterTitleError(null);
    setNewLetterServerError(null);
    createLetterTemplateMutation.mutate({
      title,
      body_html: saveCurrentTemplate ? editorContent : plainTextToLetterHtml(newLetterBody),
      ...(saveCurrentTemplate ? { fields: letterFields, artwork: buildLetterArtwork(sealImage, includeSeal) } : {}),
    });
  };

  const handleFileManagerSelect = async (file: LetterFileManagerFile) => {
    const purpose = filePickerPurpose;
    if (!purpose) return;

    const rawUrl = file.media_details?.url || file.url || file.path;
    const mimeType = file.media_details?.mime_type || "";
    const fileName =
      file.media_details?.download_name || file.media_details?.name || "selected media";

    if (!rawUrl) {
      toast.error("The selected File Manager item does not have a usable media URL.");
      return;
    }

    const resolvedUrl = getBackendStorageUrl(rawUrl) || rawUrl;

    if (purpose === "watermark") {
      setIsFilePickerSelecting(true);
      try {
        const response = await fetch(resolvedUrl, {
          headers: {
            ...getAuthHeaders({ Accept: "image/*,application/pdf" }),
            ...getTenantHeaders(),
          },
        });
        if (!response.ok) throw new Error("File Manager could not load the watermark.");

        setWatermarkImage(await prepareLetterWatermark(await response.blob(), fileName));
        setWatermarkText("");
        setFilePickerPurpose(null);
        toast.success("Watermark added to the letter.");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Unable to prepare the watermark.");
      } finally {
        setIsFilePickerSelecting(false);
      }
      return;
    }

    if (purpose === "editor-media") {
      const normalizedName = fileName.toLowerCase();
      const isVideo =
        mimeType.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(normalizedName);
      const isAudio =
        mimeType.startsWith("audio/") || /\.(mp3|wav|ogg|m4a)$/i.test(normalizedName);
      const isImage =
        mimeType.startsWith("image/") ||
        /\.(png|jpe?g|webp|gif|svg)$/i.test(normalizedName);

      if (isVideo || isAudio || !isImage) {
        toast.error(
          "Letters only support image media on the paper and in PDF. Choose a PNG, JPEG, WEBP, or GIF.",
        );
        return;
      }

      setIsFilePickerSelecting(true);
      try {
        const response = await fetch(resolvedUrl, {
          headers: getAuthHeaders({ Accept: "image/*" }),
        });
        if (!response.ok) {
          throw new Error("The selected image could not be loaded from File Manager.");
        }

        const blob = await response.blob();
        if (!blob.type.startsWith("image/")) {
          throw new Error("The selected File Manager item is not an image.");
        }
        if (blob.size > 1_500_000) {
          throw new Error("Choose an image smaller than 1.5 MB for reliable letter PDF output.");
        }

        const dataUrl = await blobToDataUrl(blob);
        letterEditorRef.current?.insertMedia(dataUrl, "image", fileName);
        setFilePickerPurpose(null);
        toast.success(`${fileName} was added to the letter and will appear on print/PDF.`);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Unable to add the image to the letter.",
        );
      } finally {
        setIsFilePickerSelecting(false);
      }
      return;
    }

    const isImage =
      mimeType.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(fileName);
    if (!isImage) {
      toast.error("Select a PNG, JPEG, or WEBP image for the organization seal.");
      return;
    }

    setIsFilePickerSelecting(true);
    try {
      const response = await fetch(resolvedUrl, {
        headers: getAuthHeaders({ Accept: "image/*" }),
      });
      if (!response.ok) {
        throw new Error("The selected seal image could not be loaded from File Manager.");
      }

      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) {
        throw new Error("The selected File Manager item is not an image.");
      }
      if (blob.size > 2_000_000) {
        throw new Error("The seal image is too large. Select an image smaller than 2 MB.");
      }

      const selectedSeal = await blobToDataUrl(blob);
      setSealImage(await normalizeSealDataUrl(selectedSeal));
      setSealPosition(null);
      setSealAnchor("signer");
      setIncludeSeal(true);
      setFilePickerPurpose(null);
      toast.success("Organization seal selected from File Manager.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to select the seal image.");
    } finally {
      setIsFilePickerSelecting(false);
    }
  };

  const changeSealSize = (nextSize: number) => {
    setSealSizeMm(
      Math.round(clampNumber(nextSize, MIN_SEAL_SIZE_MM, MAX_SEAL_SIZE_MM)),
    );
  };

  const updateSealCenter = (position: ArtworkPosition) => {
    setSealPosition({
      x: clampNumber(position.x - sealSizeMm / 210 * 50, 0, sealMaxX),
      y: clampNumber(position.y - sealSizeMm / 297 * 50, 0, sealMaxY),
    });
  };

  const anchorSealIfBesideSigner = (seal: DOMRect) => {
    const signer = authorizationRef.current?.getBoundingClientRect();
    if (showPrintLayout || !signer) return;

    const x = seal.left + seal.width / 2;
    const y = seal.top + seal.height / 2;
    if (x >= signer.left + signer.width / 2 && x <= signer.right
      && y >= signer.top && y <= signer.bottom) {
      setSealAnchor("signer");
    }
  };

  const openPrintLayout = () => {
    if (showPrintLayout) return;
    setPrintLayoutPdf(null);
    setPrintLayoutError(null);
    setShowPrintLayout(true);
  };

  const updateWatermarkPosition = (position: ArtworkPosition) => {
    setWatermarkPosition({
      x: clampNumber(position.x, 0, 100),
      y: clampNumber(position.y, 0, 100),
    });
  };

  const buildLetterArtwork = (pdfSealImage: string | null, withSeal: boolean): LetterArtworkSettings => ({
    include_seal: withSeal,
    seal_anchor: pdfSealImage ? sealAnchor : null,
    seal_image: pdfSealImage,
    seal_size_mm: pdfSealImage ? sealSizeMm : null,
    seal_position_x: pdfSealImage ? sealPosition?.x ?? null : null,
    seal_position_y: pdfSealImage ? sealPosition?.y ?? null : null,
    seal_rotation_deg: pdfSealImage ? sealRotationDeg : null,
    watermark_image: watermarkImage,
    watermark_opacity: watermarkImage ? watermarkOpacity : null,
    watermark_size: watermarkImage ? watermarkSize : null,
    watermark_position_x: watermarkImage ? watermarkPosition.x : null,
    watermark_position_y: watermarkImage ? watermarkPosition.y : null,
    watermark_rotation_deg: watermarkImage ? watermarkRotation : null,
    watermark_text: watermarkImage ? watermarkText.trim() || null : null,
  });

  const heading = registryHeading ?? {
    letter_subject: letterSubject,
    letter_recipient: letterRecipient,
    reply_reference: replyReference,
    correspondence_details: correspondence,
  };
  const distribution = normalizeLetterCorrespondence(heading.correspondence_details ?? emptyLetterCorrespondence());

  const buildLetterDesign = (pdfSealImage: string | null, withSeal: boolean): LetterDesign => ({
    template_name: templates.find((template) => template.id === selectedTemplate)?.name || "HR Letter",
    body_html: renderedContent,
    letter_date: letterDate,
    reference_code: referenceCode,
    signer_name: signerName,
    signer_title: signerTitle,
    signature_image: signerImage,
    ...buildLetterArtwork(pdfSealImage, withSeal),
    ...heading,
    letter_subject: heading.letter_subject?.trim(),
    letter_sender: heading.letter_sender?.trim(),
    letter_recipient: heading.letter_recipient?.trim(),
    reply_reference: heading.reply_reference?.trim(),
    correspondence_details: distribution,
  });

  const layoutRequest = showPrintLayout ? JSON.stringify({
    ...buildLetterDesign(sealAnchor ? sealImage : null, includeSeal && Boolean(sealAnchor || !sealImage)),
    signer_name: signerName.trim() || "Signer name",
    watermark_image: null,
    watermark_opacity: null,
    watermark_size: null,
    watermark_position_x: null,
    watermark_position_y: null,
    watermark_rotation_deg: null,
    watermark_text: null,
  }) : null;

  useEffect(() => {
    if (!layoutRequest) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setPrintLayoutError(null);
      void requestLetterPdf(registry, layoutRequest, controller.signal)
        .then(({ blob }) => {
          if (!controller.signal.aborted) setPrintLayoutPdf(blob);
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setPrintLayoutError(error instanceof Error ? error.message : "The A4 layout could not be loaded.");
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [layoutRequest, registry, scope]);

  const deliveryMutation = useMutation({
    mutationFn: async (employee: LetterEmployee) => {
      const pdfSealImage = includeSeal && sealImage ? await normalizeSealDataUrl(sealImage) : null;
      const design = buildLetterDesign(pdfSealImage, includeSeal);
      const serialized = JSON.stringify(design);
      if (deliveryAttempt.current?.employeeId !== employee.id || deliveryAttempt.current.design !== serialized) {
        const randomBytes = crypto.getRandomValues(new Uint8Array(16));
        const key = Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
        deliveryAttempt.current = { employeeId: employee.id, design: serialized, key };
      }

      await hrFetch(`/forms/employees/${employee.id}/send`, {
        method: "POST",
        headers: getTenantHeaders(),
        body: JSON.stringify({
          ...design,
          employee_number: employee.number,
          letter_request_id: letterRequest?.id,
          delivery_key: deliveryAttempt.current.key,
        }),
      });
    },
    onSuccess: (_, employee) => {
      setDeliveryOpen(false);
      toast.success(`Letter sent to ${employee.name}’s profile. Hive notified them.`);
      void queryClient.invalidateQueries({ queryKey: ["hr-employee-profile", scope, String(employee.id)] });
      onRequestFulfilled?.();
    },
    onError: (error) => setDeliveryError(error.message),
  });

  const handleDownloadPdf = async (mode: "download" | "save" | "print" = "download") => {
    if (fieldFormRef.current && !fieldFormRef.current.reportValidity()) return;
    const preview = mode === "print" ? window.open("", "_blank") : null;
    if (preview) preview.opener = null;
    setIsDocumentBusy(true);
    try {
      const pdfSealImage =
        includeSeal && sealImage ? await normalizeSealDataUrl(sealImage) : null;
      const design = buildLetterDesign(pdfSealImage, includeSeal);
      if (mode === "save" && onFile) {
        await onFile(design);
        return;
      }
      const { blob, contentDisposition } = await requestLetterPdf(registry, JSON.stringify(design));
      const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
      const filename =
        filenameMatch?.[1] ||
        `Official_Letter_${selectedTemplate}_${referenceCode.replaceAll("/", "-")}.pdf`;
      const objectUrl = URL.createObjectURL(blob);
      if (preview && !preview.closed) {
        preview.location.replace(objectUrl);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        return;
      }
      setGeneratedPdf({ url: objectUrl, filename });
      window.requestAnimationFrame(() => {
        document.getElementById("hr-generated-pdf-download")?.click();
      });

      toast.success("A4 PDF is ready with the organization letterhead.");
    } catch (error) {
      preview?.close();
      toast.error(error instanceof Error ? error.message : "Unable to generate the PDF.");
    } finally {
      setIsDocumentBusy(false);
    }
  };

  const watermarkLayer = watermarkImage && (
    <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[210/297] overflow-hidden">
      <img
        src={watermarkImage}
        alt=""
        draggable={false}
        className="letter-watermark absolute aspect-square -translate-x-1/2 -translate-y-1/2 object-contain"
        style={{
          ...artworkStyle(watermarkPosition, watermarkSize),
          transform: `rotate(${watermarkRotation}deg)`,
          opacity: watermarkOpacity / 100,
        }}
      />
    </div>
  );
  const artworkControls = (
    <>
      {watermarkImage && (
        <LetterArtwork
          name="watermark"
          position={watermarkPosition}
          size={watermarkSize}
          rotation={watermarkRotation}
          onMove={updateWatermarkPosition}
          onResize={(size) => setWatermarkSize(Math.round(clampNumber(size, 15, 100)))}
          onRotate={(degrees) => setWatermarkRotation(normalizeDegrees(degrees))}
        />
      )}
      {includeSeal && sealImage && sealPosition && !sealAnchor && (
        <LetterArtwork
          name="seal"
          position={{ x: sealCenterX, y: sealCenterY }}
          size={sealSizeMm / 210 * 100}
          rotation={sealRotationDeg}
          onMove={updateSealCenter}
          onMoveEnd={anchorSealIfBesideSigner}
          onResize={(size) => changeSealSize(size / 100 * 210)}
          onRotate={(degrees) => setSealRotationDeg(normalizeDegrees(degrees))}
        >
          <img
            src={sealImage}
            alt={`${brand?.app_title || "Organization"} official seal`}
            draggable={false}
            className="pointer-events-none h-full w-full object-contain"
            style={{ transform: sealTransform }}
          />
        </LetterArtwork>
      )}
    </>
  );

  return (
    <Card className="border-slate-300 dark:border-slate-700">
      <CardContent className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
          <div>
            <h2 className="text-xl font-black flex items-center gap-2">
              <FileText aria-hidden="true" className="h-5 w-5 text-amber-500" />
              {registry ? "Letter designer" : "HR Form Templates & Official Letter Generator"}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Interactive Rich Text Editor for HR documents with digital signature & official company stamp.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onFile && (
              <Button type="button" disabled={isDocumentBusy} onClick={() => void handleDownloadPdf("save")}>
                Save designed draft
              </Button>
            )}
            <Button
              type="button"
              onClick={() => {
                setSaveCurrentTemplate(false);
                setIsNewLetterOpen(true);
              }}
              className="h-11 bg-slate-900 font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
            >
              <FilePlus2 aria-hidden="true" className="mr-2 h-4 w-4" />
              New letter
            </Button>
            {canDesignFields && (
              <Button type="button" variant="outline" disabled={createLetterTemplateMutation.isPending} onClick={() => {
                if (currentTemplate) {
                  createLetterTemplateMutation.mutate({ id: currentTemplate.id, version: currentTemplate.version, title: currentTemplate.title, body_html: editorContent, fields: letterFields, artwork: buildLetterArtwork(sealImage, includeSeal) });
                } else {
                  setSaveCurrentTemplate(true);
                  setNewLetterTitle("");
                  setIsNewLetterOpen(true);
                }
              }}>
                {currentTemplate ? "Save template changes" : "Save as reusable template"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={isDocumentBusy}
              onClick={() => {
                setEditorContent(getInitialContent(selectedTemplate));
                toast.info("Template content reset.");
              }}
            >
              Reset Template
            </Button>
            <Button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={isDocumentBusy}
              className="bg-emerald-700 font-bold text-white hover:bg-emerald-800"
            >
              <Download aria-hidden="true" className="mr-2 h-4 w-4" />
              {isDocumentBusy ? "Preparing…" : "Download PDF"}
            </Button>
            <Button
              type="button"
              onClick={() => void handleDownloadPdf("print")}
              disabled={isDocumentBusy}
              className="bg-amber-400 font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
            >
              <Printer aria-hidden="true" className="mr-2 h-4 w-4" />
              Print Letter (A4)
            </Button>
            {canDeliverLetter && (
              <Dialog open={deliveryOpen} onOpenChange={(open) => {
                if (deliveryMutation.isPending) return;
                if (open) {
                  if (fieldFormRef.current && !fieldFormRef.current.reportValidity()) return;
                  const missing = [
                    { key: "system_position", value: positionTitle, id: "tpl-pos", label: "Position" },
                    { key: "system_salary", value: salaryAmount, id: "tpl-sal", label: "Gross Salary" },
                  ].find(({ key, value }) => !value.trim() && editorContent.includes(letterFieldToken(key)));
                  if (missing) {
                    toast.error(`Enter ${missing.label} before sending this letter.`);
                    document.getElementById(missing.id)?.focus();
                    return;
                  }
                }
                setDeliveryError(null);
                setDeliveryOpen(open);
              }}>
                <DialogTrigger asChild>
                  <Button
                    type="button"
                    disabled={!recipient || isDocumentBusy}
                    className="h-auto min-h-9 whitespace-normal bg-slate-900 text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white dark:focus-visible:outline-blue-300"
                  >
                    Send to employee profile
                  </Button>
                </DialogTrigger>
                <DialogContent
                  showCloseButton={false}
                  onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    deliveryTitleRef.current?.focus();
                  }}
                >
                  <DialogHeader>
                    <DialogTitle ref={deliveryTitleRef} tabIndex={-1}>Send to employee profile</DialogTitle>
                    <DialogDescription className="text-slate-700 dark:text-slate-300">
                      Send letter {referenceCode} to <strong>{recipient?.name} ({recipient?.number})</strong>.
                      The employee can download it from Attached Files &amp; Documents.
                    </DialogDescription>
                  </DialogHeader>
                  {deliveryError && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{deliveryError}</p>}
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      aria-disabled={deliveryMutation.isPending}
                      className="aria-disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
                      onClick={() => { if (!deliveryMutation.isPending) setDeliveryOpen(false); }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      aria-disabled={deliveryMutation.isPending}
                      className="bg-slate-900 text-white hover:bg-slate-800 aria-disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white dark:focus-visible:outline-blue-300"
                      onClick={() => {
                        if (!recipient || deliveryMutation.isPending) return;
                        setDeliveryError(null);
                        deliveryMutation.mutate(recipient);
                      }}
                    >
                      {deliveryMutation.isPending ? "Sending letter…" : "Send letter"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
            {generatedPdf ? (
              <Button asChild type="button" variant="outline">
                <a
                  id="hr-generated-pdf-download"
                  href={generatedPdf.url}
                  download={generatedPdf.filename}
                >
                  <Download aria-hidden="true" className="mr-2 h-4 w-4" />
                  Save generated PDF
                </a>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
          {/* TEMPLATE & PARAMETER SIDEBAR */}
          <div className="min-w-0 space-y-4">
            {!registry && (
              <>
                <fieldset className="space-y-3 rounded-xl border border-slate-500 p-3 dark:border-slate-400">
                  <legend className="px-1 text-sm font-bold">Letter heading</legend>
                  <label className="block space-y-1 text-sm">
                    <span>Subject (optional)</span>
                    <Input value={letterSubject} maxLength={255} onChange={(event) => setLetterSubject(event.target.value)} />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span>To (optional)</span>
                    <Input value={letterRecipient} maxLength={255} onChange={(event) => setLetterRecipient(event.target.value)} />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span>In reply to (optional)</span>
                    <Input value={replyReference} maxLength={255} onChange={(event) => setReplyReference(event.target.value)} />
                  </label>
                </fieldset>
                <LetterCorrespondenceFields scope={scope} value={correspondence} onChange={setCorrespondence} />
              </>
            )}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                Available HR templates
              </h3>
              {letterTemplatesQuery.isError ? (
                <p className="rounded-lg border border-red-300 bg-red-50 p-2 text-xs font-semibold text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
                  Custom letters could not be loaded. Built-in letters are still available.
                </p>
              ) : null}
              {templates.map((tpl) => {
                const Icon = tpl.icon;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleTemplateChange(tpl.id)}
                    aria-current={selectedTemplate === tpl.id ? "true" : undefined}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 dark:focus-visible:ring-amber-300",
                      selectedTemplate === tpl.id
                        ? "border-amber-400 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                    )}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span className="flex-1">{tpl.name}</span>
                    {"isCustom" in tpl && tpl.isCustom ? (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] uppercase tracking-wide text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                        Custom
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 rounded-xl border p-4 bg-slate-50 dark:bg-slate-900">
              <h3 className="text-xs font-bold uppercase">Pre-fill Parameters</h3>
              {canDeliverLetter && !letterRequest && (
                <div className="space-y-1">
                  <LetterSignerPicker
                    registry={false}
                    scope={scope}
                    recipients
                    label={recipient ? `Recipient: ${recipient.name} (${recipient.number})` : "Select employee recipient"}
                    onSelect={(employee) => {
                      if (employeeName !== employee.name || employeeId !== employee.number) {
                        setPositionTitle(employee.title ?? "");
                        setSalaryAmount("");
                      }
                      setEmployeeName(employee.name);
                      setEmployeeId(employee.number);
                      setRecipient(employee);
                    }}
                  />
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    Select an employee with a linked Hive account to send this letter to their profile.
                  </p>
                </div>
              )}
              <div>
                <Label htmlFor="tpl-emp">Employee Name</Label>
                <Input
                  id="tpl-emp"
                  value={employeeName}
                  readOnly={Boolean(letterRequest)}
                  onChange={(e) => {
                    setEmployeeName(e.target.value);
                    setRecipient(null);
                  }}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="tpl-id">Employee ID</Label>
                <Input
                  id="tpl-id"
                  value={employeeId}
                  readOnly={Boolean(letterRequest)}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setRecipient(null);
                  }}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="tpl-pos">Position</Label>
                <Input
                  id="tpl-pos"
                  value={positionTitle}
                  onChange={(e) => {
                    setPositionTitle(e.target.value);
                  }}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="tpl-sal">Gross Salary (ETB)</Label>
                <Input
                  id="tpl-sal"
                  value={salaryAmount}
                  onChange={(e) => setSalaryAmount(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="letter-date">Letter date</Label>
                <Input
                  id="letter-date"
                  type="date"
                  value={letterDate}
                  onChange={(event) => setLetterDate(event.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="letter-reference-prefix">Reference prefix</Label>
                <Input
                  id="letter-reference-prefix"
                  value={referencePrefix}
                  maxLength={40}
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby="letter-reference-prefix-help"
                  onChange={(event) =>
                    setReferencePrefix(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9/_.-]/g, "")
                        .replace(/\/{2,}/g, "/")
                        .slice(0, 40),
                    )
                  }
                  onBlur={() =>
                    setReferencePrefix((current) =>
                      current.replace(/^\/+|\/+$/g, "") || "HR",
                    )
                  }
                  className="h-9 border-slate-500 font-mono text-xs uppercase focus-visible:ring-slate-700 dark:border-slate-400 dark:focus-visible:ring-amber-300"
                />
                <p
                  id="letter-reference-prefix-help"
                  className="mt-1 text-xs text-slate-600 dark:text-slate-300"
                >
                  Examples: HR, FIN/PR, or OPS.
                </p>
              </div>
              <div>
                <Label htmlFor="letter-reference">Reference sequence</Label>
                <div className="flex gap-2">
                  <Input
                    id="letter-reference"
                    type="number"
                    min={1}
                    value={refNum}
                    onChange={(event) => setRefNum(Math.max(1, Number(event.target.value) || 1))}
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRefNum((previous) => previous + 1)}
                    aria-label="Use next reference sequence"
                  >
                    Next
                  </Button>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Printed as <span className="font-mono font-semibold">{referenceCode}</span>
                </p>
              </div>

              {(canDesignFields || letterFields.length > 0) && (
                <div className="border-t pt-3">
                  <LetterFieldsPanel
                    fields={letterFields}
                    values={fieldValues}
                    canDesign={canDesignFields}
                    inputForm={fieldFormRef}
                    onAdd={(field) => {
                      setLetterFields((fields) => [...fields, field]);
                      letterEditorRef.current?.insertLetterField(field.key);
                    }}
                    onInsert={(field) => letterEditorRef.current?.insertLetterField(field.key)}
                    onRemove={(field) => {
                      setLetterFields((fields) => fields.filter((item) => item.key !== field.key));
                      setEditorContent((html) => html.replaceAll(letterFieldToken(field.key), ""));
                    }}
                    onValue={(key, value) => setFieldValues((current) => ({ ...current, [key]: value }))}
                  />
                </div>
              )}

              <section
                aria-labelledby="authorization-prefill-heading"
                className="space-y-3 border-t border-slate-400 pt-4 dark:border-slate-500"
              >
                <div>
                  <h3
                    id="authorization-prefill-heading"
                    className="text-xs font-black uppercase tracking-wide text-amber-700 dark:text-amber-300"
                  >
                    Authorized signature and seal
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Prefill the signer, signature, and organization seal used in the letter preview and exports.
                  </p>
                </div>
              <LetterSignerPicker
                registry={registry}
                scope={scope}
                onSelect={(signer) => {
                  setSignerName(signer.name);
                  setSignerTitle(signer.title ?? "");
                  setSignerImage(null);
                }}
              />

              <div>
                <Label htmlFor="sig-name">Signer Name</Label>
                <Input
                  id="sig-name"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="h-11 border-slate-500 text-xs dark:border-slate-400"
                />
              </div>
              <div>
                <Label htmlFor="sig-title">Signer Title</Label>
                <Input
                  id="sig-title"
                  value={signerTitle}
                  onChange={(e) => setSignerTitle(e.target.value)}
                  className="h-11 border-slate-500 text-xs dark:border-slate-400"
                />
              </div>

              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsSignaturePadOpen(true)}
                  className="min-h-11 w-full gap-2 border-amber-700 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-300 dark:text-amber-200 dark:hover:bg-amber-950"
                >
                  <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                  {signerImage ? "Replace digital signature" : "Draw digital signature"}
                </Button>
                {signerImage ? (
                  <div className="rounded-lg border border-slate-500 bg-white p-2">
                    <img
                      src={signerImage}
                      alt={`Signature preview for ${signerName}`}
                      className="h-14 w-full object-contain object-left"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-1 min-h-11 w-full text-xs font-bold text-red-700 hover:bg-red-50 hover:text-red-800"
                      onClick={() => setSignerImage(null)}
                    >
                      Remove signature
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    No drawn signature selected. The signer name will be used as the fallback signature.
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-500 p-3 dark:border-slate-400">
                <div>
                  <p id="seal-controls-heading" className="text-sm font-black">
                    Organization seal image
                  </p>
                  <p id="seal-position-help" className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Place the seal beside the signer or adjust it freely on the A4 print layout.
                  </p>
                </div>
                {sealImage ? (
                  <div className="space-y-3 overflow-hidden">
                    <div className="space-y-3 rounded-xl border border-slate-500 bg-white p-3 dark:border-slate-600 dark:bg-slate-950">
                      <div className="mx-auto flex h-28 w-28 items-center justify-center overflow-hidden rounded-xl border border-slate-500 bg-slate-100 p-3 dark:border-slate-600 dark:bg-slate-900">
                        <img
                          src={sealImage}
                          alt="Selected organization seal preview"
                          className="max-h-full max-w-full object-contain"
                          style={{ transform: `rotate(${sealRotationDeg}deg)` }}
                        />
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Output preview
                        </p>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {sealSizeMm} mm at {sealRotationDeg} degrees. Normalized to PNG for
                          reliable printing and PDF generation.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11 w-full border-red-700 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-400 dark:text-red-300 dark:hover:bg-red-950"
                          onClick={() => {
                            setSealImage(null);
                            setSealPosition(null);
                            setSealAnchor(null);
                          }}
                        >
                          Remove custom seal
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-4 overflow-hidden rounded-xl border border-slate-500 bg-slate-100 p-3 dark:border-slate-400 dark:bg-slate-950">
                      <div className="flex items-center justify-between gap-3">
                        <Label htmlFor="seal-size" className="text-xs font-bold">
                          Seal size
                        </Label>
                        <output
                          htmlFor="seal-size"
                          className="shrink-0 rounded-md bg-slate-800 px-2 py-1 font-mono text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-950"
                        >
                          {sealSizeMm} mm
                        </output>
                      </div>
                      <div className="grid grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-10 w-10 border-slate-600 focus-visible:ring-slate-700 dark:border-slate-300 dark:focus-visible:ring-amber-300"
                          onClick={() => changeSealSize(sealSizeMm - 5)}
                          disabled={sealSizeMm <= MIN_SEAL_SIZE_MM}
                          aria-label="Make seal smaller"
                        >
                          <Minus aria-hidden="true" className="h-4 w-4" />
                        </Button>
                        <input
                          id="seal-size"
                          type="range"
                          min={MIN_SEAL_SIZE_MM}
                          max={MAX_SEAL_SIZE_MM}
                          step={1}
                          value={sealSizeMm}
                          onChange={(event) => changeSealSize(Number(event.target.value))}
                          aria-describedby="seal-position-help"
                          aria-valuetext={`${sealSizeMm} millimetres`}
                          className="h-10 w-full min-w-0 cursor-pointer accent-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 dark:accent-cyan-300 dark:focus-visible:ring-amber-300"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-10 w-10 border-slate-600 focus-visible:ring-slate-700 dark:border-slate-300 dark:focus-visible:ring-amber-300"
                          onClick={() => changeSealSize(sealSizeMm + 5)}
                          disabled={sealSizeMm >= MAX_SEAL_SIZE_MM}
                          aria-label="Make seal bigger"
                        >
                          <Plus aria-hidden="true" className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Range: {MIN_SEAL_SIZE_MM}-{MAX_SEAL_SIZE_MM} mm
                      </p>

                      <div className="space-y-2 border-t border-slate-400 pt-3 dark:border-slate-600">
                        <div className="flex items-center justify-between gap-3">
                          <Label htmlFor="seal-rotation" className="text-xs font-bold">
                            Seal rotation
                          </Label>
                          <output
                            htmlFor="seal-rotation"
                            className="shrink-0 rounded-md bg-slate-800 px-2 py-1 font-mono text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-950"
                          >
                            {sealRotationDeg}°
                          </output>
                        </div>
                        <div className="grid grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 border-slate-600 focus-visible:ring-slate-700 dark:border-slate-300 dark:focus-visible:ring-amber-300"
                            onClick={() => setSealRotationDeg((current) => normalizeDegrees(current - 15))}
                            aria-label="Rotate seal 15 degrees counter-clockwise"
                          >
                            <RotateCcw aria-hidden="true" className="h-4 w-4" />
                          </Button>
                          <input
                            id="seal-rotation"
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={sealRotationDeg}
                            onChange={(event) =>
                              setSealRotationDeg(normalizeDegrees(Number(event.target.value)))
                            }
                            aria-describedby="seal-position-help"
                            aria-valuetext={`${sealRotationDeg} degrees`}
                            className="h-10 w-full min-w-0 cursor-pointer accent-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 dark:accent-cyan-300 dark:focus-visible:ring-amber-300"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 border-slate-600 focus-visible:ring-slate-700 dark:border-slate-300 dark:focus-visible:ring-amber-300"
                            onClick={() => setSealRotationDeg((current) => normalizeDegrees(current + 15))}
                            aria-label="Rotate seal 15 degrees clockwise"
                          >
                            <RotateCw aria-hidden="true" className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-3 border-t border-slate-400 pt-3 dark:border-slate-600">
                        <div className="space-y-1">
                          <Label htmlFor="seal-horizontal" className="text-xs font-bold">
                            Horizontal position
                          </Label>
                          <input
                            id="seal-horizontal"
                            type="range"
                            min={0}
                            max={sealMaxX}
                            step={0.25}
                            disabled={!includeSeal || !sealPosition || Boolean(sealAnchor)}
                            value={sealPosition?.x ?? 0}
                            onChange={(event) =>
                              setSealPosition((current) => ({
                                x: Number(event.target.value),
                                y: current?.y ?? 0,
                              }))
                            }
                            aria-describedby="seal-position-help"
                            className="h-10 w-full min-w-0 cursor-pointer accent-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 dark:accent-cyan-300 dark:focus-visible:ring-amber-300"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="seal-vertical" className="text-xs font-bold">
                            Vertical position
                          </Label>
                          <input
                            id="seal-vertical"
                            type="range"
                            min={0}
                            max={sealMaxY}
                            step={0.25}
                            disabled={!includeSeal || !sealPosition || Boolean(sealAnchor)}
                            value={sealPosition?.y ?? 0}
                            onChange={(event) =>
                              setSealPosition((current) => ({
                                x: current?.x ?? 0,
                                y: Number(event.target.value),
                              }))
                            }
                            aria-describedby="seal-position-help"
                            className="h-10 w-full min-w-0 cursor-pointer accent-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 dark:accent-cyan-300 dark:focus-visible:ring-amber-300"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="whitespace-normal"
                          disabled={!includeSeal}
                          onClick={() => {
                            if (showPrintLayout && sealAnchor) setPrintLayoutPdf(null);
                            setSealAnchor(null);
                            openPrintLayout();
                          }}
                        >
                          Position seal on printed page
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-auto min-h-11 w-full whitespace-normal border-slate-600 px-3 py-2 text-xs font-bold dark:border-slate-300"
                          onClick={() => {
                            setSealPosition(null);
                            setSealAnchor("signer");
                          }}
                        >
                          <Move aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
                          Reset position
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-auto min-h-11 w-full whitespace-normal border-slate-600 px-3 py-2 text-xs font-bold dark:border-slate-300"
                          onClick={() => {
                            setSealSizeMm(DEFAULT_SEAL_SIZE_MM);
                            setSealRotationDeg(0);
                          }}
                        >
                          <RotateCcw aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
                          Reset size & rotation
                        </Button>
                      </div>
                      <p
                        className="text-xs font-medium leading-relaxed text-slate-700 dark:text-slate-200"
                      >
                        Printing and PDF downloads use the selected size, rotation, and position.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {registry
                      ? "Select your institution’s seal to include it in the letter."
                      : "No uploaded seal selected. The generated organization stamp will be used."}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full border-cyan-700 text-xs font-bold text-cyan-800 hover:bg-cyan-50 dark:border-cyan-300 dark:text-cyan-200 dark:hover:bg-cyan-950"
                  onClick={() => setFilePickerPurpose("seal")}
                >
                  <FolderOpen aria-hidden="true" className="mr-2 h-4 w-4" />
                  Choose seal from File Manager
                </Button>
              </div>

              <div className="flex min-h-11 items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="inc-seal"
                  checked={includeSeal}
                  onChange={(e) => setIncludeSeal(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-600 text-amber-600 focus-visible:ring-2 focus-visible:ring-slate-700 dark:border-slate-300 dark:focus-visible:ring-amber-300"
                />
                <Label htmlFor="inc-seal" className="text-xs font-bold cursor-pointer">
                  Include Official Company Seal / Stamp
                </Label>
              </div>
              <fieldset className="space-y-3 rounded-xl border border-slate-500 p-3 dark:border-slate-400">
                <legend className="px-1 text-sm font-bold">Page watermark</legend>
                <div className="space-y-1">
                  <Label htmlFor="watermark-text">Watermark text</Label>
                  <Input
                    id="watermark-text"
                    value={watermarkText}
                    maxLength={100}
                    onChange={(event) => {
                      const text = event.target.value;
                      setWatermarkText(text);
                      setWatermarkImage(textWatermarkImage(text));
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full whitespace-normal"
                  onClick={() => setFilePickerPurpose("watermark")}
                >
                  <FolderOpen aria-hidden="true" className="mr-2 h-4 w-4" />
                  {watermarkImage ? "Replace with artwork from File Manager" : "Choose watermark from File Manager"}
                </Button>
                {watermarkImage && (
                  <>
                    <div>
                      <Label htmlFor="watermark-size">Watermark size</Label>
                      <input
                        id="watermark-size"
                        type="range"
                        min={15}
                        max={100}
                        value={watermarkSize}
                        aria-valuetext={`${watermarkSize}% of page width`}
                        onChange={(event) => setWatermarkSize(Number(event.target.value))}
                        className="h-10 w-full accent-cyan-800 focus-visible:ring-2 focus-visible:ring-slate-700 dark:accent-cyan-300 dark:focus-visible:ring-amber-300"
                      />
                      <output htmlFor="watermark-size" className="text-xs">{watermarkSize}% of page width</output>
                    </div>
                    <div>
                      <Label htmlFor="watermark-opacity">Watermark opacity</Label>
                      <input
                        id="watermark-opacity"
                        type="range"
                        min={5}
                        max={30}
                        value={watermarkOpacity}
                        aria-valuetext={`${watermarkOpacity}%`}
                        onChange={(event) => setWatermarkOpacity(Number(event.target.value))}
                        className="h-10 w-full accent-cyan-800 focus-visible:ring-2 focus-visible:ring-slate-700 dark:accent-cyan-300 dark:focus-visible:ring-amber-300"
                      />
                      <output htmlFor="watermark-opacity" className="text-xs">{watermarkOpacity}%</output>
                    </div>
                    <Button type="button" variant="outline" onClick={() => {
                      setWatermarkText("");
                      setWatermarkImage(null);
                    }}>
                      Remove watermark
                    </Button>
                  </>
                )}
              </fieldset>
              </section>
            </div>
          </div>

          {/* PRINT-ONLY & A4 SPECIFIC STYLES */}
          <style dangerouslySetInnerHTML={{ __html: `
            #hr-printable-letter .letter-rendered-body p {
              margin: 0 0 1rem;
            }
            #hr-printable-letter .letter-rendered-body img {
              display: block;
              max-width: 100%;
              height: auto;
              margin: 0.75rem 0;
            }
            #hr-printable-letter .letter-rendered-body ul,
            #hr-printable-letter .letter-rendered-body ol {
              margin: 0 0 1rem 1.25rem;
            }
            #hr-printable-letter .letter-rendered-body ul {
              list-style: disc;
            }
            #hr-printable-letter .letter-rendered-body ol {
              list-style: decimal;
            }
          ` }} />

          <div className="min-w-0 space-y-3">
            <div className="mx-auto flex max-w-[210mm] gap-2">
              <Button type="button" variant={showPrintLayout ? "outline" : "default"} aria-pressed={!showPrintLayout} onClick={() => setShowPrintLayout(false)}>
                Edit letter
              </Button>
              <Button type="button" variant={showPrintLayout ? "default" : "outline"} aria-pressed={showPrintLayout} onClick={openPrintLayout}>
                A4 print layout
              </Button>
            </div>
            {showPrintLayout && (
              <>
                <p className="mx-auto max-w-[210mm] text-sm">
                  {sealAnchor && includeSeal
                    ? "The seal follows the signer wherever the signature appears."
                    : "Place the seal and watermark on the first printed page."}
                </p>
                <div
                  role="group"
                  aria-label={sealAnchor && includeSeal ? "A4 signer page" : "First A4 print page"}
                  className="relative isolate mx-auto aspect-[210/297] w-full max-w-[210mm] overflow-hidden bg-white text-slate-950 shadow-xl ring-1 ring-slate-500"
                >
                  {printLayoutError ? (
                    <p role="alert" className="p-4 text-sm">{printLayoutError}</p>
                  ) : printLayoutPdf ? (
                    <>
                      {watermarkLayer}
                      <LetterPrintLayout pdf={printLayoutPdf} signerPage={Boolean(sealAnchor && includeSeal)} />
                      <div className="pointer-events-none absolute inset-0 z-20">{artworkControls}</div>
                    </>
                  ) : (
                    <p role="status" className="p-4 text-sm">Preparing the A4 page…</p>
                  )}
                </div>
              </>
            )}
          <article
            id="hr-printable-letter"
            hidden={showPrintLayout}
            aria-label={`${templates.find((template) => template.id === selectedTemplate)?.name || "HR letter"} preview`}
            className={cn("relative isolate mx-auto min-h-[297mm] w-full min-w-0 max-w-[210mm] flex-col rounded-2xl border border-slate-300 bg-white text-slate-950 shadow-2xl", !showPrintLayout && "flex")}
          >
            <div className="pointer-events-none absolute inset-0 -z-10">{watermarkLayer}</div>
            {registry && <p className="px-5 pt-3 text-xs font-medium text-slate-700">Draft preview</p>}

            <div ref={letterCanvasRef} className="pointer-events-none absolute inset-x-0 top-0 z-20 aspect-[210/297] overflow-hidden rounded-[inherit]">
              {artworkControls}
            </div>

            <header className="shrink-0">
              {headerImageSrc ? (
                <img
                  src={headerImageSrc}
                  alt={`${brand?.app_title || "Organization"} letterhead`}
                  className="block h-auto w-full object-contain"
                />
              ) : (
                <div className="mx-[15mm] border-b-2 border-slate-900 py-5 font-sans">
                  <div className="flex items-center gap-3">
                    {logoImageSrc ? (
                      <img
                        src={logoImageSrc}
                        alt={`${brand?.app_title || "Organization"} logo`}
                        className="h-12 w-auto object-contain"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-700 text-xl font-black text-white"
                      >
                        {(brand?.app_title || "H").slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-xl font-black uppercase tracking-wider">
                        {brand?.app_title || "HIVE.OS"}
                      </p>
                      <p className="text-xs font-bold text-cyan-800">
                        {registry ? "Institutional Correspondence" : "Human Resources Management Department"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <dl className="letter-metadata mx-[15mm] mt-2 space-y-1 text-right font-sans text-xs font-bold">
                <div className="flex items-center justify-end gap-2">
                  <dt className="text-slate-700">Date:</dt>
                  <dd className="min-w-40 border-b-2 border-cyan-700 px-2 pb-0.5 text-slate-950">
                    {formattedLetterDate}
                  </dd>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <dt className="text-slate-700">Reference No:</dt>
                  <dd className="min-w-40 border-b-2 border-cyan-700 px-2 pb-0.5 font-mono font-extrabold text-cyan-800">
                    {referenceCode}
                  </dd>
                </div>
              </dl>
            </header>

            <div className="flex min-h-0 flex-1 flex-col px-[15mm] pb-4 pt-5">
              {(heading.letter_sender || heading.letter_recipient || heading.reply_reference || distribution.attention || distribution.recipient_address) && (
                <div className="mb-4 space-y-1 break-words text-sm">
                  {heading.letter_sender && <p>From: {heading.letter_sender}</p>}
                  {heading.letter_recipient && <p>To: {heading.letter_recipient}</p>}
                  {distribution.attention && <p>Attention: {distribution.attention}</p>}
                  {distribution.recipient_address && <p className="whitespace-pre-line">{distribution.recipient_address}</p>}
                  {heading.reply_reference && <p>In reply to: {heading.reply_reference}</p>}
                </div>
              )}
              <h3 className="text-center font-sans text-lg font-bold underline">
                {heading.letter_subject?.trim() || templates.find((template) => template.id === selectedTemplate)?.name.toUpperCase()}
              </h3>

              <div className={cn("letter-editor-chrome mt-4 rounded-xl border border-slate-500", !watermarkImage && "bg-slate-50")}>
                <RichTextEditor
                  ref={letterEditorRef}
                  value={editorContent}
                  onChange={setEditorContent}
                  ariaLabel="Letter text"
                  placeholder="Edit your letter body content..."
                  appearance="document"
                  transparentDocument={Boolean(watermarkImage)}
                  letterFields={fieldDisplay}
                  onOpenMediaPicker={() => setFilePickerPurpose("editor-media")}
                />
              </div>
              <details className="mt-5">
                <summary className="cursor-pointer font-medium">Preview filled letter</summary>
                <div className="letter-rendered-body mt-3 font-serif text-[12.5px] leading-7 text-slate-950"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichText(renderedContent) }}
                />
              </details>

              <section
                ref={authorizationRef}
                aria-label="Authorization"
                className="mt-5 flex break-inside-avoid items-end justify-between gap-6 border-t border-slate-300 pt-4"
              >
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-700">Authorized signature and seal</p>
                  <div className="flex min-h-12 w-64 flex-col justify-end border-b-2 border-slate-900 pb-1">
                    {signerImage ? (
                      <img
                        src={signerImage}
                        alt={`Signature of ${signerName}`}
                        className="letter-signature-image h-12 w-auto object-contain object-left"
                      />
                    ) : (
                      <span className="font-serif text-lg font-bold italic text-amber-800">
                        {signerName}
                      </span>
                    )}
                  </div>
                  <p className="font-sans text-sm font-bold">{signerName}</p>
                  <p className="text-xs font-semibold text-slate-700">{signerTitle}</p>
                  <p className="letter-export-hidden font-mono text-[11px] text-slate-600">
                    {registry ? "Prepared" : "Workflow approved"} · {letterDate}
                  </p>
                </div>

                {includeSeal && (!registry || sealImage) ? (
                  sealImage ? (
                    sealPosition && !sealAnchor ? (
                      <div aria-hidden="true" className="h-24 w-24 shrink-0" />
                    ) : (
                      <img
                        src={sealImage}
                        alt={`${brand?.app_title || "Organization"} official seal`}
                        className="letter-seal-image aspect-square shrink-0 object-contain"
                        style={{ width: `${sealSizeMm / 180 * 100}%`, transform: sealTransform }}
                      />
                    )
                  ) : (
                    <div
                      aria-label="Generated official organization seal"
                      className="flex h-24 w-24 rotate-[-12deg] items-center justify-center rounded-full border-4 border-dashed border-red-700 p-2 text-center"
                    >
                      <div className="text-[11px] font-black uppercase leading-tight tracking-tighter text-red-700">
                        ★ OFFICIAL SEAL ★<br />
                        {brand?.app_title || "HIVE.OS"}<br />
                        ADDIS ABABA
                      </div>
                    </div>
                  )
                ) : null}
              </section>
              {(distribution.cc.length > 0 || distribution.enclosures.length > 0) && (
                <div className="mt-5">
                  <LetterDistribution value={distribution} />
                </div>
              )}
            </div>

            <footer className="mt-auto shrink-0">
              {footerImageSrc ? (
                <img
                  src={footerImageSrc}
                  alt={`${brand?.app_title || "Organization"} letterhead footer`}
                  className="block h-auto w-full object-contain"
                />
              ) : (
                <div className="mx-[15mm] border-t border-slate-300 py-4 text-right font-sans text-[11px] text-cyan-800">
                  {brand?.email ? <p className="font-bold">{brand.email}</p> : null}
                  {brand?.phone_number ? <p className="font-semibold">{brand.phone_number}</p> : null}
                  {brand?.address ? <p className="text-slate-700">{brand.address}</p> : null}
                  {brand?.website ? <p className="text-slate-700">{brand.website}</p> : null}
                </div>
              )}
            </footer>
          </article>
          </div>
        </div>

        <Dialog open={isNewLetterOpen} onOpenChange={handleNewLetterDialogChange}>
          <DialogContent
            className="max-h-[90vh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-xl"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              newLetterDialogTitleRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle ref={newLetterDialogTitleRef} tabIndex={-1}>
                {saveCurrentTemplate ? "Save as reusable template" : "Create a new letter"}
              </DialogTitle>
              <DialogDescription>
                {saveCurrentTemplate
                  ? "Name this template. Hive saves the layout and field definitions for reuse."
                  : "Give the letter a name and optional starting text. It will be saved in this workspace."}
              </DialogDescription>
            </DialogHeader>

            <form className="space-y-5" noValidate onSubmit={handleCreateNewLetter}>
              <div className="space-y-2">
                <Label htmlFor="new-letter-title">
                  Letter name <span aria-hidden="true">*</span>
                </Label>
                <Input
                  ref={newLetterTitleInputRef}
                  id="new-letter-title"
                  value={newLetterTitle}
                  onChange={(event) => {
                    setNewLetterTitle(event.target.value);
                    if (newLetterTitleError) setNewLetterTitleError(null);
                  }}
                  aria-invalid={newLetterTitleError ? "true" : undefined}
                  aria-describedby={
                    newLetterTitleError
                      ? "new-letter-title-hint new-letter-title-error"
                      : "new-letter-title-hint"
                  }
                  className={controlClass}
                />
                <p
                  id="new-letter-title-hint"
                  className="text-sm text-slate-600 dark:text-slate-300"
                >
                  Example: Salary adjustment letter
                </p>
                {newLetterTitleError ? (
                  <p
                    id="new-letter-title-error"
                    className="text-sm font-semibold text-red-700 dark:text-red-300"
                  >
                    {newLetterTitleError}
                  </p>
                ) : null}
              </div>

              {!saveCurrentTemplate && <div className="space-y-2">
                <Label htmlFor="new-letter-body">Starting text</Label>
                <Textarea
                  id="new-letter-body"
                  value={newLetterBody}
                  onChange={(event) => setNewLetterBody(event.target.value)}
                  aria-describedby="new-letter-body-hint"
                  className="min-h-40 border-slate-500 focus-visible:ring-slate-700 dark:border-slate-400 dark:focus-visible:ring-amber-300"
                />
                <p
                  id="new-letter-body-hint"
                  className="text-sm text-slate-600 dark:text-slate-300"
                >
                  You can fully format and edit this text after the letter is created.
                </p>
              </div>}

              {newLetterServerError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
                >
                  {newLetterServerError}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  disabled={createLetterTemplateMutation.isPending}
                  onClick={() => handleNewLetterDialogChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="h-11 bg-slate-900 font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
                  disabled={createLetterTemplateMutation.isPending}
                >
                  {createLetterTemplateMutation.isPending ? (
                    <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FilePlus2 aria-hidden="true" className="mr-2 h-4 w-4" />
                  )}
                  {createLetterTemplateMutation.isPending ? "Saving…" : saveCurrentTemplate ? "Save template" : "Create letter"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>


        <Dialog
          open={filePickerPurpose !== null}
          onOpenChange={(open) => {
            if (!open && !isFilePickerSelecting) {
              setFilePickerPurpose(null);
            }
          }}
        >
          <DialogContent className="flex h-[85vh] w-[calc(100vw-2rem)] max-w-6xl flex-col gap-0 overflow-hidden rounded-3xl border-slate-500 bg-background p-0 shadow-2xl">
            <DialogHeader className="shrink-0 border-b border-slate-300 px-6 py-4 text-left dark:border-slate-700">
              <DialogTitle>
                {filePickerPurpose === "seal"
                  ? "Select organization seal"
                  : filePickerPurpose === "watermark"
                    ? "Select page watermark"
                  : "Add letter media"}
              </DialogTitle>
              <DialogDescription>
                {filePickerPurpose === "seal"
                  ? "Select an existing image or upload a PNG, JPEG, or WEBP seal, then choose it."
                  : filePickerPurpose === "watermark"
                    ? "Choose or upload an image or PDF. For PDFs, the first page is used as the watermark."
                  : "Select an existing image, video, or audio file—or upload one—then choose it to add it at the editor cursor."}
              </DialogDescription>
            </DialogHeader>
            <div className="file-picker-wrapper relative min-h-0 flex-1 overflow-hidden p-4">
              <style
                dangerouslySetInnerHTML={{
                  __html: `
                    .file-picker-wrapper > div > div:nth-child(1),
                    .file-picker-wrapper > div > div:nth-child(2) > div:nth-child(2) {
                      display: none !important;
                    }
                    .file-picker-wrapper > div {
                      height: 100% !important;
                      min-height: 100% !important;
                      margin: 0 !important;
                    }
                  `,
                }}
              />
              <FileManagerClient
                isPickerMode
                onFileSelect={(file) => void handleFileManagerSelect(file)}
                access={{ canRead: true, canManage: true }}
                acceptedFileTypes={
                  filePickerPurpose === "seal"
                    ? "image/png,image/jpeg,image/webp"
                    : filePickerPurpose === "watermark"
                      ? watermarkFileTypes
                    : "image/*,video/*,audio/*"
                }
                acceptedFileDescription={
                  filePickerPurpose === "seal"
                    ? "PNG, JPEG, or WEBP images up to 2 MB"
                    : filePickerPurpose === "watermark"
                      ? "PNG, JPEG, WebP, GIF, SVG, or PDF files up to 10 MB"
                    : "images, video, or audio"
                }
              />
              {isFilePickerSelecting ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="absolute inset-0 flex items-center justify-center bg-background/90 backdrop-blur-sm"
                >
                  <div className="flex items-center gap-3 rounded-xl border border-slate-500 bg-background px-5 py-3 font-bold shadow-xl">
                    <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
                    Preparing selected file…
                  </div>
                </div>
              ) : null}
            </div>
          </DialogContent>
        </Dialog>

        {/* SIGNATURE PAD DIALOG */}
        <SignaturePad
          open={isSignaturePadOpen}
          onOpenChange={setIsSignaturePadOpen}
          onSave={(dataUrl: string) => {
            setSignerImage(dataUrl);
            setIsSignaturePadOpen(false);
            toast.success("Digital signature added to the authorization section.");
          }}
        />
      </CardContent>
    </Card>
  );
}

// ==========================================
// 5. EMPLOYEE PROFILE & PERSONAL INFO PANEL
// ==========================================
export { EmployeeProfileWorkspace } from "./hr-profile-panel";

export function EmployeeTransfersPanel() {
  const scope = getWorkspaceScopeKey();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("all");
  const [openModal, setOpenModal] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState<any>(null);

  const [formData, setFormData] = useState({
    employee_id: "",
    to_unit_id: "",
    to_position_id: "",
    left_reason: "",
    effective_date: new Date().toISOString().slice(0, 10),
    remarks: "",
  });

  const employeesQuery = useQuery({
    queryKey: ["hr-employees-list-transfers", scope],
    queryFn: () => hrFetch<any>("/employees?per_page=100"),
  });

  const unitsQuery = useQuery({
    queryKey: ["hr-units-transfers", scope],
    queryFn: () => hrFetch<any>("/organization-units?per_page=100"),
  });

  const positionsQuery = useQuery({
    queryKey: ["hr-positions-transfers", scope],
    queryFn: () => hrFetch<any>("/positions?per_page=100"),
  });

  const transfersQuery = useQuery({
    queryKey: ["hr-transfers-list", scope],
    queryFn: () => hrFetch<any>("/employee-transfers"),
  });

  const filteredTargetPositions = (positionsQuery.data?.data || []).filter(
    (p: any) =>
      !formData.to_unit_id ||
      Number(p.organization_unit_id) === Number(formData.to_unit_id),
  );

  const createTransferMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const employee =
        employeesQuery.data?.data?.find(
          (emp: any) => String(emp.id) === String(data.employee_id),
        ) ?? null;
      const current = employee?.primary_assignment;
      const changeReason = [data.left_reason, data.remarks].filter(Boolean).join(" — ");

      return hrFetch<any>(`/employees/${data.employee_id}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          organization_unit_id: Number(data.to_unit_id),
          position_id: Number(data.to_position_id),
          assignment_type: "substantive",
          started_on: data.effective_date,
          full_time_equivalent: current?.full_time_equivalent ?? 1,
          hours_per_day: current?.hours_per_day ?? 8,
          hours_per_week: current?.hours_per_week ?? 48,
          is_primary: true,
          change_reason: changeReason || "Internal transfer",
          reports_to_employee_id: current?.reports_to_employee_id ?? null,
        }),
      });
    },
    onSuccess: (data) => {
      notifyMutationOutcome(data, {
        savedMessage: "Employee transfer recorded successfully!",
        submittedMessage: "Submitted for approval.",
        queryClient,
      });
      void invalidateHrTransferQueries(queryClient, scope);
      setFormData({
        employee_id: "",
        to_unit_id: "",
        to_position_id: "",
        left_reason: "",
        effective_date: new Date().toISOString().slice(0, 10),
        remarks: "",
      });
      setOpenModal(false);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to record employee transfer.");
    },
  });

  const employees = employeesQuery.data?.data || [];
  const units = unitsQuery.data?.data || [];
  const transfers = transfersQuery.data?.data || [];

  const filteredTransfers = transfers.filter((t: any) => {
    const nameMatch = (t.employee_name || t.employee?.primary_name || "").toLowerCase().includes(search.toLowerCase());
    const unitMatch =
      unitFilter === "all" ||
      t.to_unit === unitFilter ||
      String(t.organization_unit_id) === String(unitFilter);
    return nameMatch && unitMatch;
  });

  return (
    <Card className="border-slate-300 dark:border-slate-700 shadow-md">
      <CardContent className="p-6 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-amber-500/10 p-2 text-amber-500">
                <ArrowLeftRight className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-foreground">Employee Transfers Submodule</h2>
                <p className="text-sm text-slate-500">
                  Manage organization transfers, internal reassignments, and position updates.
                </p>
              </div>
            </div>
          </div>
          <Button
            onClick={() => setOpenModal(true)}
            className="bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 gap-2 h-11 px-5 rounded-xl shadow"
          >
            <Plus className="h-4 w-4" /> Initiate Employee Transfer
          </Button>
        </div>

        {/* Filters and Search Bar */}
        <div className="grid gap-4 md:grid-cols-[1fr_250px]">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search transfer records by employee name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-11 border-slate-300 dark:border-slate-700"
            />
          </div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-11 rounded-lg border border-slate-300 bg-background px-3 text-sm text-foreground dark:border-slate-700"
          >
            <option value="all">All Organization Units</option>
            {units.map((u: any) => (
              <option key={u.id} value={String(u.id)}>
                {u.name}
              </option>
            ))}
          </select>
        </div>

        {/* Transfers DataTable */}
        {transfersQuery.isLoading ? (
          <PanelTableSkeleton rows={6} cols={8} />
        ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 dark:bg-slate-900 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b">
              <tr>
                <th className="p-4">#</th>
                <th className="p-4">Employee</th>
                <th className="p-4">From Unit & Position</th>
                <th className="p-4">To Unit & Position</th>
                <th className="p-4">Transfer Reason</th>
                <th className="p-4">Effective Date</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-medium">
              {filteredTransfers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    No transfer records found.
                  </td>
                </tr>
              ) : (
                filteredTransfers.map((item: any, idx: number) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="p-4 text-slate-400 font-bold">{idx + 1}</td>
                    <td className="p-4">
                      <div className="font-bold text-foreground">
                        {item.employee_name || item.employee?.primary_name || item.employees?.en_name || "Employee #" + item.id}
                      </div>
                      <div className="text-xs text-slate-400">{item.emp_id || "EMP-" + item.id}</div>
                    </td>
                    <td className="p-4">
                      <div className="text-slate-600 dark:text-slate-300 font-semibold">{item.from_unit || item.organization_unit?.name || "Previous Unit"}</div>
                      <div className="text-xs text-slate-400">{item.from_position || "Previous Position"}</div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5 text-amber-600 font-bold dark:text-amber-400">
                        <span>{item.to_unit || item.new_unit?.name || "Target Unit"}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                      <div className="text-xs text-slate-400">{item.to_position || "New Position"}</div>
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        {item.reason || item.left_reason || "Internal Transfer"}
                      </span>
                    </td>
                    <td className="p-4 text-slate-600 dark:text-slate-300">
                      {item.effective_date || item.start_date || "2026-07-01"}
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-extrabold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Completed
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedTransfer(item);
                          setPrintModalOpen(true);
                        }}
                        className="gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-amber-500/10 hover:text-amber-600"
                      >
                        <Printer className="h-3.5 w-3.5" /> Letter
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        )}

        {/* Initiate Transfer Modal */}
        <Dialog open={openModal} onOpenChange={setOpenModal}>
          <DialogContent className="sm:max-w-[650px]">
            <DialogHeader>
              <DialogTitle className="text-xl font-black flex items-center gap-2">
                <ArrowLeftRight className="h-5 w-5 text-amber-500" /> Initiate Employee Transfer
              </DialogTitle>
              <DialogDescription>
                Transfer an employee to a new Organization Unit, Position, and Salary Scale.
              </DialogDescription>
            </DialogHeader>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createTransferMutation.mutate(formData);
              }}
              className="space-y-4 py-2"
            >
              <div>
                <Label className="font-bold">Select Employee <span className="text-red-500">*</span></Label>
                <select
                  required
                  value={formData.employee_id}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      employee_id: e.target.value,
                      to_unit_id: "",
                      to_position_id: "",
                    })
                  }
                  className="mt-1 w-full h-11 rounded-lg border border-slate-300 bg-background px-3 text-sm dark:border-slate-700"
                  disabled={employeesQuery.isLoading}
                  aria-busy={employeesQuery.isLoading}
                >
                  {employeesQuery.isLoading ? (
                    <option value="">Loading employees...</option>
                  ) : employeesQuery.isError ? (
                    <option value="">Failed to load employees</option>
                  ) : (
                    <>
                      <option value="">-- Select Employee --</option>
                      {employees.map((emp: any) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.primary_name || emp.en_name} ({emp.employee_number || "EMP-" + emp.id})
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="font-bold">Target Organization Unit <span className="text-red-500">*</span></Label>
                  <select
                    required
                    value={formData.to_unit_id}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        to_unit_id: e.target.value,
                        to_position_id: "",
                      })
                    }
                    className="mt-1 w-full h-11 rounded-lg border border-slate-300 bg-background px-3 text-sm dark:border-slate-700"
                    disabled={unitsQuery.isLoading}
                    aria-busy={unitsQuery.isLoading}
                  >
                    {unitsQuery.isLoading ? (
                      <option value="">Loading organization units...</option>
                    ) : unitsQuery.isError ? (
                      <option value="">Failed to load units</option>
                    ) : (
                      <>
                        <option value="">-- Select Target Unit --</option>
                        {units.map((u: any) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <Label className="font-bold">Target Job Position <span className="text-red-500">*</span></Label>
                  <select
                    required
                    value={formData.to_position_id}
                    onChange={(e) => setFormData({ ...formData, to_position_id: e.target.value })}
                    className="mt-1 w-full h-11 rounded-lg border border-slate-300 bg-background px-3 text-sm dark:border-slate-700"
                    disabled={
                      !formData.to_unit_id ||
                      positionsQuery.isLoading ||
                      (!!formData.to_unit_id && filteredTargetPositions.length === 0)
                    }
                    aria-busy={positionsQuery.isLoading}
                  >
                    {positionsQuery.isLoading ? (
                      <option value="">Loading positions...</option>
                    ) : positionsQuery.isError ? (
                      <option value="">Failed to load positions</option>
                    ) : formData.to_unit_id && filteredTargetPositions.length === 0 ? (
                      <option value="">No positions for this organization</option>
                    ) : (
                      <>
                        <option value="">-- Select Target Position --</option>
                        {filteredTargetPositions.map((p: any) => (
                          <option key={p.id} value={p.id}>
                            {p.title || p.code || "Position #" + p.id}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="font-bold">Transfer Reason <span className="text-red-500">*</span></Label>
                  <Input
                    required
                    value={formData.left_reason}
                    onChange={(e) => setFormData({ ...formData, left_reason: e.target.value })}
                    placeholder="e.g. Internal Promotion, Departmental Restructuring"
                    className="mt-1 h-11"
                  />
                </div>
                <div>
                  <Label className="font-bold">Effective Date <span className="text-red-500">*</span></Label>
                  <Input
                    type="date"
                    required
                    value={formData.effective_date}
                    onChange={(e) => setFormData({ ...formData, effective_date: e.target.value })}
                    className="mt-1 h-11"
                  />
                </div>
              </div>

              <div>
                <Label className="font-bold">Remarks / Internal Notes</Label>
                <Textarea
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  placeholder="Additional transfer notes..."
                  className="mt-1 min-h-[80px]"
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createTransferMutation.isPending} className="bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                  {createTransferMutation.isPending ? "Processing..." : "Confirm & Save Transfer"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Print Letter Preview Modal */}
        <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
          <DialogContent className="sm:max-w-[700px]">
            <DialogHeader>
              <DialogTitle className="text-xl font-black flex items-center gap-2">
                <Printer className="h-5 w-5 text-amber-500" /> Official Transfer Notification Letter
              </DialogTitle>
            </DialogHeader>

            {selectedTransfer && (
              <div className="border rounded-xl p-6 bg-white text-slate-900 space-y-4 shadow-inner font-serif text-sm">
                <div className="text-center border-b pb-3 border-slate-300">
                  <h3 className="text-xl font-bold uppercase tracking-wider">HUMAN RESOURCES MANAGEMENT</h3>
                  <p className="text-xs text-slate-500 font-sans">Official Employee Transfer Document</p>
                </div>
                <div className="flex justify-between text-xs font-sans">
                  <span><strong>Ref:</strong> HR/TR/2026/{selectedTransfer.id}</span>
                  <span><strong>Date:</strong> {new Date().toLocaleDateString()}</span>
                </div>
                <div>
                  <p><strong>To:</strong> {selectedTransfer.employee_name || selectedTransfer.employees?.en_name || "Employee"}</p>
                  <p><strong>ID:</strong> {selectedTransfer.emp_id || "EMP-" + selectedTransfer.id}</p>
                </div>
                <div className="font-bold underline text-center uppercase tracking-wide py-1 font-sans">
                  Subject: Notice of Internal Employee Transfer
                </div>
                <p className="leading-relaxed">
                  This letter serves as official confirmation of your internal transfer to a new unit and position within the organization as specified below:
                </p>
                <table className="w-full border-collapse border border-slate-300 text-xs font-sans">
                  <tbody>
                    <tr className="border-b"><td className="p-2 font-bold bg-slate-100 w-1/3">Target Unit:</td><td className="p-2">{selectedTransfer.to_unit || selectedTransfer.new_unit?.name || "Target Unit"}</td></tr>
                    <tr className="border-b"><td className="p-2 font-bold bg-slate-100">New Position:</td><td className="p-2">{selectedTransfer.to_position || "New Position"}</td></tr>
                    <tr className="border-b"><td className="p-2 font-bold bg-slate-100">Transfer Reason:</td><td className="p-2">{selectedTransfer.reason || selectedTransfer.left_reason || "Internal Transfer"}</td></tr>
                    <tr><td className="p-2 font-bold bg-slate-100">Effective Date:</td><td className="p-2">{selectedTransfer.effective_date || "2026-07-01"}</td></tr>
                  </tbody>
                </table>
                <p className="leading-relaxed text-xs">
                  Please report to your new unit head on the effective date. We thank you for your continued dedication to the organization.
                </p>
                <div className="pt-8 text-right font-sans">
                  <div className="inline-block border-t border-slate-400 w-48 text-center pt-1 font-bold text-xs">
                    Authorized Signature<br /><span className="text-slate-500 font-normal">Human Resources Director</span>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setPrintModalOpen(false)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  window.print();
                }}
                className="bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 gap-2"
              >
                <Printer className="h-4 w-4" /> Print Document
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
