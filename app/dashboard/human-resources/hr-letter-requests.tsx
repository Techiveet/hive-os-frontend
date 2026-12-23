"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";
import { downloadEmployeeProfileDocument, hrFetch, type HrLetterRequest } from "@/modules/humanresources/api";
import { WorkflowDecisionDialog, type WorkflowApprovalDecisionStatus } from "@/modules/workflow/components/workflow-decision-dialog";
import { HrFormsPanel } from "./hr-extended-panels";

const letterTypes = {
  employment_confirmation: "Employment confirmation",
  experience_certificate: "Work experience certificate",
  clearance_form: "Employee clearance",
  other: "Other letter",
};

const letterStatuses = {
  pending: "Awaiting Workflow approval",
  approved: "Approved · HR is preparing the letter",
  rejected: "Rejected",
  fulfilled: "Sent to your profile",
};

const formsPath = "/dashboard/human-resources/forms";
const focusOutline = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

export function EmployeeLetterRequests({ employeeId }: { employeeId: string }) {
  const scope = getWorkspaceScopeKey();
  const queryClient = useQueryClient();
  const [linkedRequest, setLinkedRequest] = useState<string | null>(null);
  const queryKey = ["hr-letter-requests", scope, "mine", employeeId];
  const requestListKey = [...queryKey, linkedRequest];
  const [open, setOpen] = useState(false);
  const [letterType, setLetterType] = useState<HrLetterRequest["letter_type"] | "">("");
  const [details, setDetails] = useState("");
  const [editing, setEditing] = useState<HrLetterRequest | null>(null);
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const typeRef = useRef<HTMLSelectElement>(null);
  const newRequestButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const focusedRequest = useRef<string | null>(null);

  useEffect(() => {
    const readLinkedRequest = () => setLinkedRequest(/^#letter-request-(\d+)$/.exec(window.location.hash)?.[1] ?? null);
    readLinkedRequest();
    window.addEventListener("hashchange", readLinkedRequest);
    return () => window.removeEventListener("hashchange", readLinkedRequest);
  }, []);

  const requests = useQuery({
    queryKey: requestListKey,
    queryFn: () => hrFetch<{ data: HrLetterRequest[] }>(
      linkedRequest ? `/forms/requests/mine?focus=${linkedRequest}` : "/forms/requests/mine",
      { cache: "no-store" },
    ),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: (query) => query.state.data?.data.some((request) => request.status === "pending" || request.status === "approved") ? 15_000 : false,
  });

  useEffect(() => {
    if (!linkedRequest || !requests.data || focusedRequest.current === linkedRequest) return;
    const target = document.getElementById(`letter-request-${linkedRequest}`);
    if (!target) return;

    const frame = window.requestAnimationFrame(() => {
      target.focus();
      focusedRequest.current = linkedRequest;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [linkedRequest, requests.data]);

  const submit = useMutation({
    mutationFn: () => {
      const signature = JSON.stringify([editing?.id, letterType, details.trim()]);
      if (attempt.current?.signature !== signature) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        attempt.current = {
          signature,
          key: Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(""),
        };
      }
      const endpoint = editing ? `/forms/requests/mine/${editing.id}/resubmit` : "/forms/requests/mine";
      return hrFetch<{ data: HrLetterRequest }>(endpoint, {
        method: "POST",
        body: JSON.stringify({ letter_type: letterType, details: details.trim(), request_key: attempt.current.key }),
      });
    },
    onSuccess: ({ data: saved }) => {
      attempt.current = null;
      if (editing) returnFocus.current = newRequestButton.current;
      setLetterType("");
      setDetails("");
      setOpen(false);
      queryClient.setQueryData<{ data: HrLetterRequest[] }>(requestListKey, (current) => current ? {
        data: [
          saved,
          ...current.data.filter((request) => request.id !== saved.id).map((request) =>
            request.id === saved.resubmitted_from_id ? { ...request, resubmitted_to_id: saved.id } : request),
        ],
      } : current);
      void queryClient.invalidateQueries({ queryKey });
      toast.success(editing ? "Your revised letter request was sent to HR." : "Your letter request was sent to HR.");
    },
  });

  return (
    <section aria-labelledby="my-letter-requests" className="mt-5 space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="my-letter-requests" className="font-bold">My letter requests</h3>
        <Dialog open={open} onOpenChange={(next) => {
          if (submit.isPending) return;
          if (next) {
            submit.reset();
            if (editing) {
              setEditing(null);
              setLetterType("");
              setDetails("");
            }
            returnFocus.current = newRequestButton.current;
          }
          setOpen(next);
        }}>
          <DialogTrigger asChild>
            <Button ref={newRequestButton} type="button" className={focusOutline}>Request a letter</Button>
          </DialogTrigger>
          <DialogContent
            showCloseButton={false}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              typeRef.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              const target = returnFocus.current?.isConnected ? returnFocus.current : newRequestButton.current;
              if (target) {
                event.preventDefault();
                target.focus();
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>{editing ? "Edit and resubmit letter request" : "Request a letter"}</DialogTitle>
              <DialogDescription className="text-slate-700 dark:text-slate-300">
                {editing
                  ? "Update your request and send it back to HR for a new Workflow decision."
                  : "HR will receive your request. When the letter is ready, Hive will notify you."}
              </DialogDescription>
            </DialogHeader>
            {editing?.rejection_reason && (
              <div>
                <p className="text-sm font-semibold">Previous rejection reason</p>
                <p className="whitespace-pre-wrap break-words text-sm">{editing.rejection_reason}</p>
              </div>
            )}
            <form className="space-y-4" onSubmit={(event) => {
              event.preventDefault();
              if (!submit.isPending) submit.mutate();
            }}>
              <div className="space-y-1.5">
                <Label htmlFor="requested-letter-type">Letter type (required)</Label>
                <select
                  id="requested-letter-type"
                  ref={typeRef}
                  required
                  value={letterType}
                  onChange={(event) => setLetterType(event.target.value as typeof letterType)}
                  className={`min-h-10 w-full rounded-md border border-slate-500 bg-background px-3 text-sm dark:border-slate-400 ${focusOutline}`}
                >
                  <option value="">Choose a letter type</option>
                  {Object.entries(letterTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="letter-request-details">Details for HR {letterType === "other" ? "(required)" : "(optional)"}</Label>
                <Textarea
                  id="letter-request-details"
                  aria-describedby="letter-request-details-help"
                  required={letterType === "other"}
                  maxLength={1000}
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  className={`border-slate-500 dark:border-slate-400 ${focusOutline}`}
                />
                <p id="letter-request-details-help" className="text-sm text-slate-700 dark:text-slate-300">
                  Include the purpose of the letter and any details HR should use.
                </p>
              </div>
              {submit.error && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{submit.error.message}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" aria-disabled={submit.isPending} className={focusOutline}
                  onClick={() => { if (!submit.isPending) setOpen(false); }}>
                  Cancel
                </Button>
                <Button type="submit" aria-disabled={submit.isPending} className={focusOutline}>
                  {submit.isPending ? "Sending request…" : editing ? "Resubmit request" : "Send request"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {requests.isPending ? (
        <p role="status" className="text-sm">Loading letter requests…</p>
      ) : requests.isError ? (
        <p role="alert" className="text-sm text-red-800 dark:text-red-300">Could not load your letter requests.</p>
      ) : requests.data?.data.length ? (
        <ul className="divide-y">
          {requests.data.data.map((request) => (
            <li
              key={request.id}
              id={`letter-request-${request.id}`}
              tabIndex={-1}
              className={`flex scroll-mt-24 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2 text-sm ${focusOutline}`}
            >
              <div className="min-w-0">
                <p className="font-medium">{letterTypes[request.letter_type]}</p>
                <p className="text-slate-700 dark:text-slate-300">
                  {request.resubmitted_to_id ? "Rejected · Resubmitted" : letterStatuses[request.status]}
                  {" · "}{new Date(request.created_at).toLocaleDateString()}
                </p>
                {request.rejection_reason && (
                  <p className="whitespace-pre-wrap break-words text-slate-700 dark:text-slate-300">{request.rejection_reason}</p>
                )}
              </div>
              {request.status === "rejected" && !request.resubmitted_to_id && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className={focusOutline}
                  aria-label={`Edit and resubmit ${letterTypes[request.letter_type]}`}
                  onClick={(event) => {
                    returnFocus.current = event.currentTarget;
                    submit.reset();
                    setEditing(request);
                    setLetterType(request.letter_type);
                    setDetails(request.details ?? "");
                    setOpen(true);
                  }}
                >
                  Edit and resubmit
                </Button>
              )}
              {request.document_id && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className={focusOutline}
                  aria-label={`Download ${letterTypes[request.letter_type]} (PDF)`}
                  onClick={() => {
                    if (request.document_id) {
                      void downloadEmployeeProfileDocument(employeeId, request.document_id, "hr-letter.pdf")
                        .catch((error: Error) => toast.error(error.message));
                    }
                  }}
                >
                  Download
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-700 dark:text-slate-300">You have no letter requests yet.</p>
      )}
    </section>
  );
}

export function HrLetterFormsWorkspace({ canManage }: { canManage: boolean }) {
  const scope = getWorkspaceScopeKey();
  const requestId = useSearchParams().get("request");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [decision, setDecision] = useState<WorkflowApprovalDecisionStatus | null>(null);
  const queue = useQuery({
    queryKey: ["hr-letter-requests", scope, "queue", page],
    queryFn: () => hrFetch<{ data: HrLetterRequest[]; last_page: number; total: number }>(
      `/forms/requests?page=${page}`, { cache: "no-store" },
    ),
    enabled: canManage && !requestId,
    refetchOnWindowFocus: true,
  });
  const selected = useQuery({
    queryKey: ["hr-letter-requests", scope, "detail", requestId],
    queryFn: () => hrFetch<{ data: HrLetterRequest }>(`/forms/requests/${encodeURIComponent(requestId ?? "")}`, { cache: "no-store" }),
    enabled: canManage && Boolean(requestId),
  });

  if (!canManage) return <HrFormsPanel />;

  if (requestId) {
    const request = selected.data?.data;
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-2 p-4">
            <Button asChild variant="outline" className={focusOutline}><Link href={formsPath}>Back to letter requests</Link></Button>
            {selected.isPending ? <p role="status">Loading letter request…</p> : request ? (
              <>
                <h2 className="font-bold">{letterTypes[request.letter_type]}</h2>
                <p>{request.employee.name} ({request.employee.number})</p>
                {request.details && <p className="whitespace-pre-wrap break-words text-sm">{request.details}</p>}
                <p className="text-sm">{request.resubmitted_to_id ? "Rejected · Resubmitted" : letterStatuses[request.status]}</p>
                {request.resubmitted_from_id && (
                  <Link className={`inline-block text-sm underline underline-offset-2 ${focusOutline}`} href={`${formsPath}?request=${request.resubmitted_from_id}`}>
                    View previous request #{request.resubmitted_from_id}
                  </Link>
                )}
                {request.resubmitted_to_id && (
                  <Link className={`inline-block text-sm underline underline-offset-2 ${focusOutline}`} href={`${formsPath}?request=${request.resubmitted_to_id}`}>
                    View revised request #{request.resubmitted_to_id}
                  </Link>
                )}
                {request.rejection_reason && <p className="whitespace-pre-wrap break-words text-sm">{request.rejection_reason}</p>}
                {request.workflow_review && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button type="button" className={focusOutline} onClick={() => setDecision("approved")}>Approve request</Button>
                    <Button type="button" variant="outline" className={focusOutline} onClick={() => setDecision("rejected")}>Reject request</Button>
                  </div>
                )}
              </>
            ) : <p role="alert">Could not open the letter request.</p>}
          </CardContent>
        </Card>
        {request?.workflow_review && (
          <WorkflowDecisionDialog
            open={decision !== null}
            approval={request.workflow_review}
            status={decision}
            onOpenChange={(open) => { if (!open) setDecision(null); }}
            submitDecision={(approvalId, status, payload) => hrFetch(
              `/forms/requests/${request.id}/review/${approvalId}`,
              { method: "PUT", body: JSON.stringify({ status, ...payload }) },
            )}
            onSubmitted={() => {
              void queryClient.invalidateQueries({ queryKey: ["hr-letter-requests", scope] });
              void queryClient.invalidateQueries({ queryKey: ["workflow", "approvals"] });
            }}
          />
        )}
        {request?.status === "approved" && (
          <HrFormsPanel
            key={request.id}
            letterRequest={request}
            onRequestFulfilled={() => {
              void queryClient.invalidateQueries({ queryKey: ["hr-letter-requests", scope, "queue"] });
              void queryClient.invalidateQueries({ queryKey: ["hr-letter-requests", scope, "detail", requestId] });
              router.replace(formsPath);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-bold">Employee letter requests</h2>
          {queue.isPending ? <p role="status">Loading letter requests…</p> : queue.isError ? (
            <p role="alert">Could not load letter requests.</p>
          ) : queue.data.data.length ? (
            <ul className="divide-y">
              {queue.data.data.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">{letterTypes[request.letter_type]}</p>
                    <p>{request.employee.name} ({request.employee.number}) · {new Date(request.created_at).toLocaleDateString()}</p>
                    <p>{letterStatuses[request.status]}</p>
                  </div>
                  <Button asChild variant="outline" size="sm" className={focusOutline}>
                    <Link
                      href={`${formsPath}?request=${request.id}`}
                      aria-label={`${request.status === "approved" ? "Prepare letter" : "Review request"} for ${request.employee.name} (${letterTypes[request.letter_type]})`}
                    >
                      {request.status === "approved" ? "Prepare letter" : "Review request"}
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm">No letter requests to review or prepare.</p>}
          {(page > 1 || (queue.data?.last_page ?? 1) > 1) && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm">Page {page}</span>
              <Button type="button" variant="outline" disabled={page >= (queue.data?.last_page ?? 1)} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </CardContent>
      </Card>
      <HrFormsPanel />
    </div>
  );
}
