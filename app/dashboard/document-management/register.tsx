"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/use-permissions";
import { fetchHrLetterTemplates } from "@/modules/humanresources/api";
import { getTenantId } from "@/lib/runtime-context";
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
type Draft = {
  subject: string;
  direction: string;
  sender: string;
  recipient: string;
  document_date: string;
  related_reference: string;
  body_html: string;
  template_id: string;
};
type Summary = Omit<Draft, "template_id" | "body_html"> & {
  id: number;
  version: number;
  reference: string;
  status: Status;
  attachment_name: string | null;
  template_id: number | null;
};
type Detail = Summary & {
  body_html: string;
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
    document_date: now.toISOString().slice(0, 10),
    related_reference: "",
    body_html: "",
    template_id: "",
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

export function DocumentRegister() {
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
    "register" | "record" | "editor" | "templates"
  >("register");
  const [key, setKey] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [direction, setDirection] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const filters = { q: query, status, direction, from, until };
  const [draft, setDraft] = useState<Draft>(blank);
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
  function edit(record?: Detail) {
    setKey(record?.id ?? null);
    setVersion(record?.version ?? 0);
    setFile(null);
    setDraft(
      record
        ? {
            subject: record.subject,
            direction: record.direction,
            sender: record.sender,
            recipient: record.recipient,
            document_date: record.document_date,
            related_reference: record.related_reference ?? "",
            body_html: record.body_html,
            template_id: String(record.template_id ?? ""),
          }
        : blank(),
    );
    changeMode("editor");
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void act(async () => {
      if (key) {
        openRecord(
          (
            await api.put<Detail>(base + "/records/" + key, {
              ...draft,
              version,
            })
          ).data,
        );
        return;
      }
      const form = new FormData();
      Object.entries(draft).forEach(([name, value]) =>
        form.append(name, value),
      );
      if (file) form.append("attachment", file);
      openRecord((await api.post<Detail>(base + "/records", form)).data);
    });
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
  const loadError =
    mode === "register"
      ? list.error
      : mode === "record"
        ? detail.error
        : templates.error;
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-8">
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
              Templates
            </Button>
          )}
          {manage && mode === "register" && (
            <Button onClick={() => edit()}>New document</Button>
          )}
        </div>
      </header>
      {(error || loadError) && (
        <p role="alert">{error || message(loadError)}</p>
      )}
      {mode === "register" && (
        <section className={panel}>
          <h2 className="text-xl font-semibold">Correspondence register</h2>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search);
              setPage(1);
            }}
          >
            <label className={field}>
              Search by subject, reference or party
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
                  <option key={s}>{s}</option>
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
                      {r.reference} · {r.direction} · {r.status}
                    </p>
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
        <form className={panel} onSubmit={save}>
          <h2 className="text-xl font-semibold">
            {key ? "Edit draft" : "New document"}
          </h2>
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
              {templates.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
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
            {(
              [
                ["subject", "Subject"],
                ["sender", "From"],
                ["recipient", "To"],
                ["related_reference", "Related record reference (optional)"],
              ] as const
            ).map(([name, label]) => (
              <label className={field} key={name}>
                {label}
                <Input
                  required={name !== "related_reference"}
                  maxLength={255}
                  value={draft[name]}
                  onChange={(e) =>
                    setDraft({ ...draft, [name]: e.target.value })
                  }
                />
              </label>
            ))}
          </div>
          <fieldset>
            <legend className="font-medium">Document text</legend>
            <RichTextEditor
              ariaLabel="Document text"
              appearance="document"
              value={draft.body_html}
              onChange={(body_html) => setDraft((d) => ({ ...d, body_html }))}
            />
          </fieldset>
          {!key && (
            <label className={field}>
              Original PDF (optional, up to 4 MB)
              <Input
                type="file"
                accept="application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          )}
          <Button disabled={busy}>Save draft</Button>
        </form>
      )}
      {mode === "record" && !record && !detail.error && (
        <p role="status">Loading document…</p>
      )}
      {mode === "record" && record && (
        <>
          <article className={panel}>
            <p>
              {record.reference} · {record.status} · Revision {record.version}
            </p>
            <h2 className="text-2xl font-semibold">{record.subject}</h2>
            <p>
              From {record.sender} · To {record.recipient}
            </p>
            <p>
              {record.direction} · {record.document_date}
            </p>
            {record.related_reference && (
              <p>Related record: {record.related_reference}</p>
            )}
            <div
              className="prose max-w-none dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: record.body_html }}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void act(() => download(record, "pdf"))}
              >
                Download PDF
              </Button>
              {record.attachment_name && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void act(() => download(record, "attachment"))}
                >
                  Download original PDF
                </Button>
              )}
              {manage && record.status === "draft" && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => edit(record)}
                >
                  Edit draft
                </Button>
              )}
            </div>
            {record.status === "review" && review && (
              <label className={field}>
                Review note (required to return)
                <Input
                  maxLength={2000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              {actions[record.status]
                .filter((a) =>
                  a === "approve" || a === "return" ? review : manage,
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
                        register: "Mark registered",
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
                  };
                  if (template.id)
                    await api.put(base + "/templates/" + template.id, {
                      ...data,
                      version: template.version,
                    });
                  else await api.post(base + "/templates", data);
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
