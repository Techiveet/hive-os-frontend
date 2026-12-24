"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import Link from "next/link";
import { PdfDocumentButton } from "@/components/documents/pdf-document-button";
import type { LetterField } from "@/modules/humanresources/letter-fields";
import type { LetterArtworkSettings } from "@/modules/humanresources/letter-artwork";
import { emptyLetterCorrespondence, LetterCorrespondenceFields, LetterDistribution, normalizeLetterCorrespondence, type LetterCorrespondence } from "@/modules/humanresources/letter-correspondence";
import { DocumentSettings } from "@/modules/document-management/document-settings";
import { LetterPdfAttachment } from "@/modules/document-management/letter-pdf-attachment";
import {
  HrFormsPanel,
  type LetterDesign,
} from "../human-resources/hr-extended-panels";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { fetchHrLetterTemplates } from "@/modules/humanresources/api";
import { getTenantId, getWorkspaceScopeKey } from "@/lib/runtime-context";
import api from "@/lib/api";

const base = "/document-management";
const statuses = [
  "draft",
  "review",
  "approved",
  "registered",
  "archived",
] as const;
type Status = (typeof statuses)[number];
const statusLabels: Record<Status, string> = {
  draft: "Draft",
  review: "In review",
  approved: "Ready to file",
  registered: "Filed",
  archived: "Archived",
};

const registerViews = [
  { label: "All letters", status: "", direction: "", overdue: false },
  { label: "Incoming", status: "", direction: "incoming", overdue: false },
  { label: "Outgoing", status: "", direction: "outgoing", overdue: false },
  { label: "Drafts", status: "draft", direction: "", overdue: false },
  { label: "In review", status: "review", direction: "", overdue: false },
  { label: "Ready to file", status: "approved", direction: "", overdue: false },
  { label: "Filed", status: "registered", direction: "", overdue: false },
  { label: "Overdue", status: "", direction: "", overdue: true },
  { label: "Archive", status: "archived", direction: "", overdue: false },
] as const;
type Draft = {
  subject: string;
  direction: string;
  sender: string;
  recipient: string;
  document_date: string;
  related_reference: string;
  body_html: string;
  template_id: string;
  office: string;
  priority: string;
  due_date: string;
  source_module: string;
  correspondence_details: LetterCorrespondence;
};
type Summary = Omit<Draft, "template_id" | "body_html" | "correspondence_details"> & {
  id: number;
  version: number;
  reference: string;
  status: Status;
  attachment_name: string | null;
  template_id: number | null;
};
type Detail = Summary & {
  body_html: string;
  correspondence_details?: LetterCorrespondence;
  letter_design: LetterDesign | null;
  workflow_run_id: string | null;
  document_kind: string | null;
  waiting_for: string;
  dispatched_at: string | null;
  acknowledged_at: string | null;
  registered_pdf_sha256: string | null;
  history: {
    version: number;
    action: string;
    actor_name: string;
    created_at: string;
    note?: string;
    snapshot: Omit<Detail, "history">;
  }[];
};
type Template = {
  id: number;
  title: string;
  body_html: string;
  version: number;
  fields?: LetterField[];
  artwork?: LetterArtworkSettings | null;
};
type Page = {
  data: Summary[];
  current_page: number;
  last_page: number;
  total: number;
};
function blank(): Draft {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return {
    subject: "",
    direction: "outgoing",
    sender: "",
    recipient: "",
    correspondence_details: emptyLetterCorrespondence(),
    document_date: now.toISOString().slice(0, 10),
    related_reference: "",
    body_html: "",
    template_id: "",
    office: "",
    priority: "normal",
    due_date: "",
    source_module: "",
  };
}
function message(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    return (
      Object.values(data?.errors ?? {})
        .flat()
        .join(" ") ||
      data?.message ||
      error.message
    );
  }
  return "The request could not be completed.";
}
const field = "grid gap-1 text-sm font-medium";
const select =
  "rounded-md border border-input bg-background p-2 text-foreground";
const panel = "space-y-4 rounded-xl border bg-card p-5 text-card-foreground";
const actions: Record<Status, string[]> = {
  draft: ["submit"],
  review: ["approve", "return"],
  approved: ["register"],
  registered: ["archive"],
  archived: [],
};

const sources = {
  inventory: { label: "Inventory", href: "/dashboard/inventory/documents" },
  procurement: {
    label: "Procurement receipts",
    href: "/dashboard/procurement/receiving",
  },
  "human-resources": {
    label: "Human Resources",
    href: "/dashboard/human-resources/forms",
  },
  warehouse: {
    label: "Warehouse movements",
    href: "/dashboard/warehouse/movements",
  },
  finance: { label: "Finance", href: "/dashboard/finance" },
  "project-management": {
    label: "Project Management",
    href: "/dashboard/project-management",
  },
};

export function DocumentRegister({
  initialRecord,
  initialSource,
  initialReference,
}: {
  initialRecord: number | null;
  initialSource: string;
  initialReference: string;
}) {
  const { hasPermission } = usePermissions();
  const scope = getTenantId() ?? "central";
  const [importHr, setImportHr] = useState(false);
  const hr = useQuery({
    queryKey: ["correspondence", scope, "hr"],
    enabled: importHr && modeIsAllowed(),
    queryFn: fetchHrLetterTemplates,
  });
  function modeIsAllowed() {
    return (
      hasPermission("manage_document_register") &&
      (hasPermission("view_employees") || hasPermission("manage_employees"))
    );
  }
  const manage = hasPermission("manage_document_register");
  const review = hasPermission("review_document_register");
  const cache = useQueryClient();
  const [mode, setMode] = useState<
    "register" | "record" | "editor" | "templates" | "settings"
  >(initialRecord ? "record" : "register");
  const [key, setKey] = useState<number | null>(initialRecord);
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [direction, setDirection] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [overdue, setOverdue] = useState(false);
  const filters = {
    q: query,
    status,
    direction,
    from,
    until,
    priority: priorityFilter,
    overdue: overdue ? 1 : undefined,
  };
  const [draft, setDraft] = useState<Draft>(blank);
  const [useDesigner, setUseDesigner] = useState(false);
  const [initialDesign, setInitialDesign] = useState<LetterDesign | null>(null);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [template, setTemplate] = useState<Template>({
    id: 0,
    title: "",
    body_html: "",
    version: 0,
  });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useQuery({
    queryKey: ["correspondence", scope, "list", filters, page],
    enabled: mode === "register",
    staleTime: 0,
    queryFn: async () =>
      (
        await api.get<Page>(base + "/records", {
          params: { ...filters, page },
        })
      ).data,
  });
  const templates = useQuery({
    queryKey: ["correspondence", scope, "templates"],
    enabled: mode === "editor" || mode === "templates",
    queryFn: async () => (await api.get<Template[]>(base + "/templates")).data,
  });
  const detail = useQuery({
    queryKey: ["correspondence", scope, "record", key],
    enabled: mode === "record" && key !== null,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async () => (await api.get<Detail>(base + "/records/" + key)).data,
  });
  function changeMode(next: typeof mode) {
    setError("");
    setNote("");
    setDeliveryNote("");
    setMode(next);
  }
  function openRecord(record: Detail) {
    cache.setQueryData(["correspondence", scope, "record", record.id], record);
    setKey(record.id);
    changeMode("record");
  }
  async function act(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
      await cache.invalidateQueries({ queryKey: ["correspondence"] });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function edit(record?: Detail, designer = false, direction = "outgoing") {
    setKey(record?.id ?? null);
    setVersion(record?.version ?? 0);
    setFile(null);
    setUseDesigner(designer || Boolean(record?.letter_design));
    setInitialDesign(record?.letter_design ?? null);
    setDraft(
      record
        ? {
            subject: record.subject,
            direction: record.direction,
            sender: record.sender,
            recipient: record.recipient,
            document_date: record.document_date,
            related_reference: record.related_reference ?? "",
            correspondence_details: record.correspondence_details ?? emptyLetterCorrespondence(),
            body_html: record.body_html,
            template_id: String(record.template_id ?? ""),
            office: record.office ?? "",
            priority: record.priority ?? "normal",
            due_date: record.due_date ?? "",
            source_module: record.source_module ?? "",
          }
        : {
            ...blank(),
            direction,
            related_reference: initialReference,
            source_module: Object.hasOwn(sources, initialSource)
              ? initialSource
              : "",
          },
    );
    changeMode("editor");
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!useDesigner) void act(() => saveDraft());
  }
  async function saveDraft(design?: LetterDesign) {
    const correspondence_details = normalizeLetterCorrespondence(draft.correspondence_details);
    const payload = design
      ? {
          ...draft,
          correspondence_details,
          body_html: design.body_html,
          document_date: design.letter_date,
          letter_design: design,
        }
      : {
          ...draft,
          correspondence_details,
          body_html:
            draft.direction === "incoming" &&
            file &&
            !draft.body_html.replace(/<[^>]*>/g, "").trim()
              ? "<p>See the attached original.</p>"
              : draft.body_html,
        };
    if (key) {
      openRecord(
        (
          await api.put<Detail>(base + "/records/" + key, {
            ...payload,
            version,
          })
        ).data,
      );
    } else if (file) {
      const form = new FormData();
      const append = (name: string, value: unknown) => {
        if (value == null) return;
        if (typeof value === "object") {
          Object.entries(value).forEach(([key, item]) => append(`${name}[${key}]`, item));
        } else {
          form.append(name, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
        }
      };
      Object.entries(payload).forEach(([name, value]) => append(name, value));
      form.append("attachment", file);
      openRecord((await api.post<Detail>(base + "/records", form)).data);
    } else {
      openRecord((await api.post<Detail>(base + "/records", payload)).data);
    }
    await cache.invalidateQueries({ queryKey: ["correspondence", scope] });
  }
  async function download(record: Detail, kind: "attachment" | "pdf") {
    const response = await api.get<Blob>(
      base + "/records/" + record.id + "/" + kind,
      { responseType: "blob" },
    );
    saveDownload(
      response.data,
      record.reference + (kind === "attachment" ? "-original" : "") + ".pdf",
    );
  }
  function saveDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const record = detail.data;
  const source =
    record?.source_module && Object.hasOwn(sources, record.source_module)
      ? sources[record.source_module as keyof typeof sources]
      : undefined;
  function deliver(action: "dispatch" | "acknowledge", record: Detail) {
    void act(async () =>
      openRecord(
        (
          await api.post<Detail>(
            base + "/records/" + record.id + "/transition",
            { action, version: record.version, note: deliveryNote },
          )
        ).data,
      ),
    );
  }
  const loadError =
    mode === "register"
      ? list.error
      : mode === "record"
        ? detail.error
        : templates.error;
  return (
    <div
      className={
        useDesigner && mode === "editor"
          ? "mx-auto max-w-7xl space-y-5 p-4 md:p-8"
          : "mx-auto max-w-5xl space-y-5 p-4 md:p-8"
      }
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">
          Documents and letters
        </h1>
        <div className="flex flex-wrap gap-2">
          {mode !== "register" && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => changeMode("register")}
            >
              Back to register
            </Button>
          )}
          {mode === "register" && (
            <Button variant="outline" onClick={() => changeMode("templates")}>
              Letter templates
            </Button>
          )}
          {mode === "register" && (manage || hasPermission("manage_brand_settings")) && (
            <Button variant="outline" onClick={() => changeMode("settings")}>
              Document settings
            </Button>
          )}
          {manage && mode === "register" && (
            <>
              <Button
                variant="outline"
                onClick={() => edit(undefined, false, "incoming")}
              >
                Receive a letter
              </Button>
              <Button onClick={() => edit(undefined, true)}>
                Write a letter
              </Button>
            </>
          )}
        </div>
      </header>
      {(error || loadError) && (
        <p role="alert">{error || message(loadError)}</p>
      )}
      {mode === "register" && (
        <section className={panel}>
          <h2 className="text-xl font-semibold">Correspondence register</h2>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Register views"
          >
            {registerViews.map((view) => {
              const selected =
                view.status === status &&
                view.direction === direction &&
                view.overdue === overdue;
              return (
                <Button
                  key={view.label}
                  type="button"
                  size="sm"
                  variant={selected ? "default" : "outline"}
                  aria-pressed={selected}
                  onClick={() => {
                    setStatus(view.status);
                    setDirection(view.direction);
                    setOverdue(view.overdue);
                    setPage(1);
                  }}
                >
                  {view.label}
                </Button>
              );
            })}
          </div>
          {initialReference && (
            <p>Source record selected: {initialReference}</p>
          )}
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search);
              setPage(1);
            }}
          >
            <label className={field}>
              Search by subject, reference, party or office
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label className={field}>
              Status
              <select
                className={select}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {statusLabels[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              Direction
              <select
                className={select}
                value={direction}
                onChange={(e) => {
                  setDirection(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All directions</option>
                {["incoming", "outgoing", "internal"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className={field}>
              From date
              <Input
                type="date"
                value={from}
                max={until || undefined}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label className={field}>
              Through date
              <Input
                type="date"
                value={until}
                min={from || undefined}
                onChange={(e) => {
                  setUntil(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label className={field}>
              Priority
              <select
                className={select}
                value={priorityFilter}
                onChange={(event) => {
                  setPriorityFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All priorities</option>
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
                <option value="immediate">Immediate</option>
              </select>
            </label>
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={overdue}
                onChange={(event) => {
                  setOverdue(event.target.checked);
                  setPage(1);
                }}
              />
              Overdue only
            </label>
            <Button variant="outline">Search</Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || list.isError}
              onClick={() =>
                void act(async () => {
                  const result = await api.get<Blob>(base + "/records/export", {
                    params: filters,
                    responseType: "blob",
                  });
                  saveDownload(result.data, "correspondence-register.csv");
                })
              }
            >
              Export filtered CSV
            </Button>
          </form>
          {list.isLoading && <p role="status">Loading register…</p>}
          {list.data && (
            <>
              <p role="status">{list.data.total} matching documents</p>
              <ul className="divide-y">
                {list.data.data.map((r) => (
                  <li key={r.id} className="py-3">
                    <button
                      className="text-left font-semibold underline"
                      onClick={() => {
                        setKey(r.id);
                        changeMode("record");
                      }}
                    >
                      {r.subject}
                    </button>
                    <p className="text-sm">
                      {r.reference} · {r.direction} · {statusLabels[r.status]}
                    </p>
                    {r.office && (
                      <p className="text-sm">
                        Office: {r.office}
                        {r.due_date && ` · Due: ${r.due_date}`}
                      </p>
                    )}
                    <p>
                      {r.sender} → {r.recipient} · {r.document_date}
                    </p>
                  </li>
                ))}
              </ul>
              {list.data.last_page > 1 && (
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  {page} / {list.data.last_page}
                  <Button
                    variant="outline"
                    disabled={page >= list.data.last_page}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {mode === "editor" && (
        <>
          <form className={panel} onSubmit={save}>
            <h2 className="text-xl font-semibold">
              {key
                ? "Edit draft"
                : useDesigner
                  ? "Letter registration details"
                  : draft.direction === "incoming"
                    ? "Receive a letter"
                    : "New document"}
            </h2>
            {!key && (
              <LetterPdfAttachment
                label={
                  !useDesigner && draft.direction === "incoming"
                    ? "Received PDF (optional)"
                    : "Original PDF (optional)"
                }
                value={file}
                disabled={busy}
                onChange={(attachment) => {
                  setFile(attachment);
                  if (
                    attachment &&
                    !useDesigner &&
                    draft.direction === "incoming"
                  ) {
                    setDraft((current) => ({
                      ...current,
                      subject:
                        current.subject ||
                        attachment.name.replace(/\.pdf$/i, "").slice(0, 255),
                    }));
                  }
                }}
              />
            )}
            {!useDesigner && (
              <label className={field}>
                Start from a template
                <select
                  className={select}
                  value={draft.template_id}
                  onChange={(e) => {
                    const t = templates.data?.find(
                      (x) => x.id === Number(e.target.value),
                    );
                    setDraft({
                      ...draft,
                      template_id: e.target.value,
                      body_html: t?.body_html ?? draft.body_html,
                    });
                  }}
                >
                  <option value="">No template</option>
                  {templates.data
                    ?.filter((t) => !t.fields?.length)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={field}>
                Direction
                <select
                  className={select}
                  value={draft.direction}
                  onChange={(e) =>
                    setDraft({ ...draft, direction: e.target.value })
                  }
                >
                  {["incoming", "outgoing", "internal"].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              {!useDesigner && (
                <label className={field}>
                  Document date
                  <Input
                    type="date"
                    required
                    value={draft.document_date}
                    onChange={(e) =>
                      setDraft({ ...draft, document_date: e.target.value })
                    }
                  />
                </label>
              )}
              {(
                [
                  ["subject", "Subject"],
                  ["sender", "From"],
                  ["recipient", "To"],
                  ["related_reference", "Related record reference (optional)"],
                  ["office", "Responsible office (optional)"],
                ] as const
              ).map(([name, label]) => (
                <label className={field} key={name}>
                  {label}
                  <Input
                    required={
                      name === "subject" ||
                      name === "sender" ||
                      name === "recipient"
                    }
                    maxLength={255}
                    value={draft[name]}
                    onChange={(e) =>
                      setDraft({ ...draft, [name]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label className={field}>
                Source module
                <select
                  className={select}
                  value={draft.source_module}
                  onChange={(e) =>
                    setDraft({ ...draft, source_module: e.target.value })
                  }
                >
                  <option value="">No linked module</option>
                  {Object.entries(sources).map(([value, item]) => (
                    <option key={value} value={value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={field}>
                Priority
                <select
                  className={select}
                  value={draft.priority}
                  onChange={(e) =>
                    setDraft({ ...draft, priority: e.target.value })
                  }
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                  <option value="immediate">Immediate</option>
                </select>
              </label>
              <label className={field}>
                Response due
                <Input
                  type="date"
                  value={draft.due_date}
                  onChange={(e) =>
                    setDraft({ ...draft, due_date: e.target.value })
                  }
                />
              </label>
            </div>
            <LetterCorrespondenceFields
              registry
              scope={getWorkspaceScopeKey()}
              value={draft.correspondence_details}
              onChange={(correspondence_details) => setDraft((current) => ({ ...current, correspondence_details }))}
            />
            {!useDesigner && (
              <fieldset>
                <legend className="font-medium">Document text</legend>
                <RichTextEditor
                  ariaLabel="Document text"
                  appearance="document"
                  value={draft.body_html}
                  onChange={(body_html) =>
                    setDraft((d) => ({ ...d, body_html }))
                  }
                />
              </fieldset>
            )}
            {!useDesigner && <Button disabled={busy}>Save draft</Button>}
          </form>
          {useDesigner && (
            <HrFormsPanel
              key={key ?? "new"}
              registry
              registryHeading={{
                letter_subject: draft.subject,
                letter_sender: draft.sender,
                letter_recipient: draft.recipient,
                reply_reference: draft.related_reference,
                correspondence_details: draft.correspondence_details,
              }}
              initial={initialDesign}
              onFile={async (design) => {
                if (
                  ![draft.subject, draft.sender, draft.recipient].every(
                    (value) => value.trim(),
                  )
                ) {
                  throw new Error(
                    "Enter the subject, sender and recipient above.",
                  );
                }
                await saveDraft(design);
              }}
            />
          )}
        </>
      )}
      {mode === "record" && !record && !detail.error && (
        <p role="status">Loading document…</p>
      )}
      {mode === "record" && record && (
        <>
          <article className={panel}>
            <p>
              {record.reference} · {statusLabels[record.status]} · Revision{" "}
              {record.version}
            </p>
            <h2 className="text-2xl font-semibold">{record.subject}</h2>
            <p>
              From {record.sender} · To {record.recipient}
            </p>
            {record.correspondence_details?.attention && <p>Attention: {record.correspondence_details.attention}</p>}
            {record.correspondence_details?.recipient_address && (
              <p className="whitespace-pre-line">{record.correspondence_details.recipient_address}</p>
            )}
            <p>
              {record.direction} · {record.document_date}
            </p>
            {record.related_reference && (
              <p>
                Related record: {record.related_reference}{" "}
                {source && (
                  <Link className="underline" href={source.href}>
                    Open {source.label}
                  </Link>
                )}
              </p>
            )}
            <p>
              Priority: {record.priority}
              {record.office && ` · Office: ${record.office}`}
              {record.due_date && ` · Response due: ${record.due_date}`}
            </p>
            {record.dispatched_at && <p>Dispatched {record.dispatched_at}</p>}
            {record.acknowledged_at && (
              <p>Receipt acknowledged {record.acknowledged_at}</p>
            )}
            {record.registered_pdf_sha256 && (
              <details>
                <summary className="cursor-pointer text-sm">
                  Registered PDF checksum
                </summary>
                <code className="break-all text-sm">
                  {record.registered_pdf_sha256}
                </code>
              </details>
            )}
            {record.waiting_for && <p>Waiting for the signature of {record.waiting_for}.</p>}
            {record.workflow_run_id && (
              <p>
                <Link
                  className="underline"
                  href="/dashboard/workflow/approvals"
                >
                  Open assigned Workflow approval
                </Link>
              </p>
            )}
            {record.status === "draft" && manage && (
              <p>{record.document_kind ? "This document was returned. Correct it where it was made, then send it for signing again." : "Next step: submit this draft for review."}</p>
            )}
            {record.status === "approved" && manage && (
              <p>
                Next step: file the approved letter. Hive preserves an exact PDF
                copy.
              </p>
            )}
            <div
              className="prose max-w-none dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: record.body_html }}
            />
            {record.correspondence_details && <LetterDistribution value={record.correspondence_details} />}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void act(() => download(record, "pdf"))}
              >
                Download PDF
              </Button>
              <PdfDocumentButton
                mode="print"
                label="Print letter (A4)"
                filename={record.reference + ".pdf"}
                loadPdf={async () =>
                  (
                    await api.get<Blob>(
                      base + "/records/" + record.id + "/pdf",
                      { responseType: "blob" },
                    )
                  ).data
                }
                errorMessage="Could not open the letter PDF for printing."
              />
              {record.attachment_name && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void act(() => download(record, "attachment"))}
                >
                  Download original PDF
                </Button>
              )}
              {manage && record.status === "draft" && !record.document_kind && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => edit(record)}
                >
                  Edit draft
                </Button>
              )}
            </div>
            {record.status === "review" &&
              review &&
              !record.workflow_run_id && (
                <label className={field}>
                  Review note (required to return)
                  <Input
                    maxLength={2000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
              )}
            {manage &&
              record.status !== "archived" &&
              record.status !== "review" && (
                <details>
                  <summary className="cursor-pointer font-medium">
                    Route to an office
                  </summary>
                  <form
                    key={record.version}
                    className="mt-3 flex flex-wrap items-end gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      void act(async () =>
                        openRecord(
                          (
                            await api.post<Detail>(
                              base + "/records/" + record.id + "/transition",
                              {
                                ...Object.fromEntries(data),
                                action: "route",
                                version: record.version,
                              },
                            )
                          ).data,
                        ),
                      );
                    }}
                  >
                    <label className={field}>
                      Responsible office
                      <Input
                        name="office"
                        defaultValue={record.office ?? ""}
                        maxLength={255}
                        required
                      />
                    </label>
                    <label className={field}>
                      Response due
                      <Input
                        name="due_date"
                        type="date"
                        defaultValue={record.due_date ?? ""}
                      />
                    </label>
                    <label className={field}>
                      Routing priority
                      <select
                        name="priority"
                        className={select}
                        defaultValue={record.priority}
                      >
                        <option value="normal">Normal</option>
                        <option value="urgent">Urgent</option>
                        <option value="immediate">Immediate</option>
                      </select>
                    </label>
                    <Button variant="outline" disabled={busy}>
                      Save routing
                    </Button>
                  </form>
                </details>
              )}
            {manage &&
              record.status === "registered" &&
              record.direction !== "incoming" &&
              !record.acknowledged_at && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className={field}>
                    Delivery evidence or receipt reference
                    <Input
                      maxLength={2000}
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || !deliveryNote.trim()}
                    onClick={() =>
                      deliver(
                        record.dispatched_at ? "acknowledge" : "dispatch",
                        record,
                      )
                    }
                  >
                    {record.dispatched_at
                      ? "Acknowledge receipt"
                      : "Record dispatch"}
                  </Button>
                </div>
              )}
            <div className="flex flex-wrap gap-2">
              {actions[record.status]
                .filter((a) =>
                  a === "approve" || a === "return"
                    ? review && !record.workflow_run_id
                    : manage && !(a === "submit" && record.document_kind),
                )
                .map((a) => (
                  <Button
                    key={a}
                    disabled={busy || (a === "return" && !note.trim())}
                    onClick={() =>
                      void act(async () =>
                        openRecord(
                          (
                            await api.post<Detail>(
                              base + "/records/" + record.id + "/transition",
                              { action: a, version: record.version, note },
                            )
                          ).data,
                        ),
                      )
                    }
                  >
                    {
                      {
                        submit: "Submit for review",
                        approve: "Approve",
                        return: "Return to draft",
                        register: "File approved letter",
                        archive: "Archive",
                      }[a]
                    }
                  </Button>
                ))}
            </div>
          </article>
          <section className={panel}>
            <h2 className="text-xl font-semibold">Revision history</h2>
            <ol className="space-y-2">
              {record.history.map((h) => (
                <li key={h.version}>
                  <details>
                    <summary className="cursor-pointer">
                      Revision {h.version} · {h.action} · {h.actor_name} ·{" "}
                      {h.created_at}
                    </summary>
                    {h.note && <p>{h.note}</p>}
                    <p>
                      {h.snapshot.subject} · {h.snapshot.sender} →{" "}
                      {h.snapshot.recipient}
                    </p>
                    <div
                      dangerouslySetInnerHTML={{ __html: h.snapshot.body_html }}
                    />
                  </details>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
      {mode === "settings" && <DocumentSettings />}
      {mode === "templates" && (
        <section className={panel}>
          <h2 className="text-xl font-semibold">Letter templates</h2>
          <ul className="space-y-2">
            {templates.data?.map((t) => (
              <li key={t.id}>
                <details>
                  <summary>{t.title}</summary>
                  <div dangerouslySetInnerHTML={{ __html: t.body_html }} />
                  {manage && (
                    <Button variant="outline" onClick={() => setTemplate(t)}>
                      Edit template
                    </Button>
                  )}
                </details>
              </li>
            ))}
          </ul>
          {templates.data?.length === 0 && <p>No templates yet.</p>}
          {modeIsAllowed() && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportHr(!importHr)}
              >
                {importHr
                  ? "Close HR templates"
                  : "Import an HR letter template"}
              </Button>
              {importHr && (
                <div>
                  {hr.error && <p role="alert">{message(hr.error)}</p>}
                  {hr.isLoading && <p role="status">Loading HR templates…</p>}
                  {hr.data && (
                    <label className={field}>
                      Copy a saved HR template
                      <select
                        className={select}
                        defaultValue=""
                        onChange={(e) => {
                          const t = hr.data?.find(
                            (item) => String(item.id) === e.target.value,
                          );
                          if (t) {
                            setTemplate({
                              id: 0,
                              title: t.title,
                              body_html: t.body_html,
                              fields: t.fields,
                              artwork: t.artwork,
                              version: 0,
                            });
                            setImportHr(false);
                          }
                        }}
                      >
                        <option value="">Choose a template</option>
                        {hr.data.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
            </>
          )}
          {manage && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  const data = {
                    title: template.title,
                    body_html: template.body_html,
                    ...(template.fields ? { fields: template.fields } : {}),
                    ...(template.artwork ? { artwork: template.artwork } : {}),
                  };
                  if (template.id)
                    await api.put(base + "/templates/" + template.id, {
                      ...data,
                      version: template.version,
                    });
                  else await api.post(base + "/templates", data);
                  void cache.invalidateQueries({ queryKey: ["registry-designer-templates", getWorkspaceScopeKey()] });
                  setTemplate({ id: 0, title: "", body_html: "", version: 0 });
                });
              }}
            >
              <h3 className="font-semibold">
                {template.id ? "Edit template" : "Create template"}
              </h3>
              <label className={field}>
                Template name
                <Input
                  required
                  maxLength={255}
                  value={template.title}
                  onChange={(e) =>
                    setTemplate({ ...template, title: e.target.value })
                  }
                />
              </label>
              <fieldset>
                <legend>Template text</legend>
                <RichTextEditor
                  ariaLabel="Template text"
                  appearance="document"
                  value={template.body_html}
                  onChange={(body_html) =>
                    setTemplate((t) => ({ ...t, body_html }))
                  }
                />
              </fieldset>
              <Button disabled={busy}>Save template</Button>{" "}
              {template.id > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setTemplate({ id: 0, title: "", body_html: "", version: 0 })
                  }
                >
                  Cancel edit
                </Button>
              )}
            </form>
          )}
        </section>
      )}
    </div>
  );
}
