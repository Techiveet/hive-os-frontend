"use client";

import * as React from "react";
import { Fragment } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ShieldCheck, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError } from "@/modules/logistics/constants";
import type { PublicQuotation } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const STAGE_RANK: Record<string, number> = { origin: 0, main: 1, destination: 2, other: 3 };

/**
 * The page a customer opens from the emailed link. No login: the private link is the credential. It shows sell
 * prices only, and a recorded answer (accept or decline) is final, so the customer is asked to confirm explicitly.
 */
export default function PublicQuotationPage() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const token = useParams<{ token: string }>().token;
  const [optionId, setOptionId] = React.useState<number | null>(null);
  const [mode, setMode] = React.useState<"accept" | "reject">("accept");
  const [error, setError] = React.useState("");
  const query = useQuery({ queryKey: ["public-quotation", token], enabled: Boolean(token), retry: false, queryFn: () => logisticsApi.publicQuotation(token).then((response) => response.data.data as PublicQuotation) });
  const respond = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.respondPublicQuotation(token, payload),
    onSuccess: async () => { setError(""); await cache.invalidateQueries({ queryKey: ["public-quotation", token] }); },
    onError: (value) => setError(apiError(value, t("logistics.public_quote.error", "Your answer could not be saved. Please try again."))),
  });

  const quote = query.data;
  const selectedOptionId = optionId ?? (quote?.options.length === 1 ? quote.options[0].id : null);
  const money = (amount: string | number) => `${quote?.currency ?? ""} ${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const date = (value?: string | null) => (value ? new Date(value).toLocaleDateString() : "—");
  const list = (value?: string | null) => (value ?? "").split("\n").map((item) => item.trim()).filter(Boolean);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget); const text = (name: string) => (String(data.get(name) ?? "").trim() || null);
    if (mode === "accept" && selectedOptionId === null) { setError(t("logistics.public_quote.choose_option", "Choose the option you want to accept.")); return; }
    respond.mutate({ action: mode, quotation_option_id: mode === "accept" ? selectedOptionId : null, name: text("name"), email: text("email"), note: text("note"), agree: data.get("agree") === "on" });
  };

  const shell = (children: React.ReactNode) => <main className="min-h-screen bg-muted/40 px-4 py-8 sm:py-12"><div className="mx-auto flex max-w-3xl flex-col gap-6">{children}</div></main>;
  if (query.isLoading) return shell(<p role="status" className="flex items-center gap-2 rounded-2xl border bg-card p-6"><Spinner />{t("logistics.public_quote.loading", "Opening your quotation…")}</p>);
  if (query.isError || !quote) {
    const gone = (query.error as { response?: { status?: number } } | null)?.response?.status === 410;
    return shell(<Alert variant="destructive"><XCircle aria-hidden="true" /><AlertTitle>{gone ? t("logistics.public_quote.expired_title", "This quotation link has expired") : t("logistics.public_quote.invalid_title", "This link is not valid")}</AlertTitle><AlertDescription>{gone ? t("logistics.public_quote.expired", "Please contact your freight forwarder for an updated quotation.") : t("logistics.public_quote.invalid", "The link may have been withdrawn or copied incompletely. Please contact your freight forwarder.")}</AlertDescription></Alert>);
  }

  const groups = [["inclusions", t("logistics.fields.inclusions", "Inclusions")], ["exclusions", t("logistics.fields.exclusions", "Exclusions")], ["free_time_terms", t("logistics.fields.free_time_terms", "Free time and demurrage terms")]] as const;
  return shell(<>
    <header className="rounded-2xl border bg-card p-6">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"><ShieldCheck className="size-4" aria-hidden="true" />{t("logistics.quotations.document_title", "Freight quotation")}</p>
      <h1 className="mt-1 font-mono text-3xl font-black">{quote.quotation_number}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{quote.customer ? `${quote.customer} · ` : ""}{t("logistics.fields.valid_until", "Valid until")} {date(quote.valid_until)}</p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.origin", "Origin")}</dt><dd className="font-semibold">{quote.origin ?? "—"}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.destination", "Destination")}</dt><dd className="font-semibold">{quote.destination ?? "—"}</dd></div>{quote.incoterm ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.incoterm", "Incoterm")}</dt><dd className="font-semibold">{quote.incoterm.code} — {quote.incoterm.name}</dd></div> : null}{quote.service_type ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.service", "Service")}</dt><dd className="font-semibold">{t(`logistics.service_type.${quote.service_type}`, quote.service_type.replaceAll("_", " "))}</dd></div> : null}</dl>
    </header>

    {quote.response ? <Alert><CheckCircle2 aria-hidden="true" /><AlertTitle>{quote.response.type === "rejected" ? t("logistics.public_quote.declined", "You declined this quotation") : t("logistics.public_quote.accepted", "Thank you: your acceptance has been recorded")}</AlertTitle><AlertDescription>{new Date(quote.response.at).toLocaleString()}{quote.response.name ? ` · ${quote.response.name}` : ""}</AlertDescription></Alert>
      : !quote.can_respond ? <Alert><AlertTitle>{t("logistics.public_quote.closed_title", "This quotation can no longer be answered")}</AlertTitle><AlertDescription>{t("logistics.public_quote.closed", "It may have been replaced by a newer version. Please contact your freight forwarder.")}</AlertDescription></Alert> : null}

    {quote.cargo.length ? <section aria-labelledby="pq-cargo" className="rounded-2xl border bg-card p-6"><h2 id="pq-cargo" className="mb-2 font-bold">{t("logistics.detail.cargo", "Cargo")}</h2><ul className="divide-y text-sm">{quote.cargo.map((item, index) => <li key={index} className="py-2"><span className="font-medium">{item.description}</span> <span className="text-muted-foreground">× {Number(item.quantity)}{item.gross_weight ? ` · ${Number(item.gross_weight)} kg` : ""}{item.volume_cbm ? ` · ${Number(item.volume_cbm)} cbm` : ""}{item.hs_code ? ` · HS ${item.hs_code}` : ""}{item.is_hazardous ? ` · ${t("logistics.cargo.hazardous", "Hazardous")}` : ""}{item.is_temperature_controlled ? ` · ${t("logistics.cargo.temperature_controlled", "Temperature-controlled")}` : ""}</span></li>)}</ul></section> : null}

    <form onSubmit={submit} className="flex flex-col gap-6">
      {quote.can_respond && !quote.response && mode === "accept" ? <Alert><AlertTitle>{t("logistics.public_quote.option_prompt", "Choose the quotation option you want to accept")}</AlertTitle><AlertDescription>{quote.options.length === 1 ? t("logistics.public_quote.only_option", "The only available option is selected for you.") : t("logistics.public_quote.multiple_options", "Select one option below before confirming your acceptance.")}</AlertDescription></Alert> : null}
      {quote.options.map((option) => { const lines = [...option.lines].sort((a, b) => (STAGE_RANK[a.stage ?? "main"] ?? 3) - (STAGE_RANK[b.stage ?? "main"] ?? 3)); const picked = selectedOptionId === option.id; return <section key={option.id} aria-labelledby={`pq-option-${option.id}`} className={`rounded-2xl border bg-card p-6 ${picked && mode === "accept" ? "ring-2 ring-primary" : ""}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id={`pq-option-${option.id}`} className="font-bold">{option.option_code}. {option.label}</h2><p className="text-xl font-black">{money(Number(option.total_tax) > 0 ? option.total_with_tax ?? option.total_sell : option.total_sell)}{Number(option.total_tax) > 0 ? <span className="block text-right text-xs font-normal text-muted-foreground">{t("logistics.quotations.incl_tax", "including tax")}</span> : null}</p></div>
        <p className="text-sm text-muted-foreground">{[option.provider, option.mode, option.estimated_transit_minutes ? `${Math.max(1, Math.round(option.estimated_transit_minutes / 1440))} ${t("logistics.quotations.days", "days")}` : null, option.estimated_departure_at ? `${t("logistics.fields.departure", "Departure")} ${date(option.estimated_departure_at)}` : null].filter(Boolean).join(" · ")}</p>
        {option.legs.length ? <ol className="mt-2 text-sm">{option.legs.map((leg) => <li key={leg.sequence}>{leg.sequence}. {leg.origin} → {leg.destination}{leg.mode ? ` (${leg.mode})` : ""}</li>)}</ol> : null}
        <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th scope="col" className="py-1 pr-2">{t("logistics.fields.description", "Charge")}</th><th scope="col" className="py-1 pr-2 text-right">{t("logistics.fields.quantity", "Qty")}</th><th scope="col" className="py-1 pr-2 text-right">{t("logistics.fields.unit_rate", "Unit rate")}</th><th scope="col" className="py-1 text-right">{t("logistics.fields.amount", "Amount")}</th></tr></thead><tbody>
          {lines.map((line, position) => <Fragment key={position}>{line.stage && (position === 0 || lines[position - 1].stage !== line.stage) ? <tr><th colSpan={4} scope="colgroup" className="pt-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t(`logistics.rate_stage.${line.stage}`, line.stage)}</th></tr> : null}<tr className="border-b"><td className="py-1 pr-2">{line.description}{line.tax_rate ? <span className="block text-xs text-muted-foreground">{t("logistics.fields.tax", "Tax")} {Number(line.tax_rate)}%</span> : null}</td><td className="py-1 pr-2 text-right">{Number(line.quantity)}</td><td className="py-1 pr-2 text-right">{money(line.sell_unit_rate)}</td><td className="py-1 text-right">{money(line.sell_amount)}</td></tr></Fragment>)}
        </tbody><tfoot>{Number(option.total_tax) > 0 ? <><tr><th scope="row" colSpan={3} className="py-1 pr-2 text-right font-normal">{t("logistics.fields.subtotal", "Subtotal")}</th><td className="py-1 text-right">{money(option.total_sell)}</td></tr><tr><th scope="row" colSpan={3} className="py-1 pr-2 text-right font-normal">{t("logistics.fields.tax", "Tax")}</th><td className="py-1 text-right">{money(option.total_tax ?? 0)}</td></tr></> : null}<tr><th scope="row" colSpan={3} className="py-1 pr-2 text-right">{t("logistics.fields.total", "Total")}</th><td className="py-1 text-right font-bold">{money(Number(option.total_tax) > 0 ? option.total_with_tax ?? option.total_sell : option.total_sell)}</td></tr></tfoot></table></div>
        {quote.can_respond && mode === "accept" ? <label className={`mt-4 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${picked ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50"}`}><input type="radio" name="option" aria-label={`${t("logistics.public_quote.select_option", "Select option")} ${option.option_code}`} checked={picked} onChange={() => setOptionId(option.id)} /><span><span className="block font-semibold">{t("logistics.public_quote.choose", "Accept this option")}</span>{picked ? <span className="block text-xs text-muted-foreground">{t("logistics.public_quote.option_selected", "Selected for acceptance")}</span> : null}</span></label> : null}
      </section>; })}

      {groups.map(([field, label]) => list(quote[field]).length ? <section key={field} aria-labelledby={`pq-${field}`} className="rounded-2xl border bg-card p-6"><h2 id={`pq-${field}`} className="mb-1 font-bold">{label}</h2><ul className="list-disc pl-5 text-sm">{list(quote[field]).map((item, index) => <li key={index}>{item}</li>)}</ul></section> : null)}
      {quote.terms ? <section aria-labelledby="pq-terms" className="rounded-2xl border bg-card p-6"><h2 id="pq-terms" className="mb-1 font-bold">{t("logistics.fields.terms", "Terms and conditions")}</h2><p className="whitespace-pre-line text-sm">{quote.terms}</p></section> : null}

      {quote.can_respond && !quote.response ? <section aria-labelledby="pq-answer" className="rounded-2xl border bg-card p-6">
        <h2 id="pq-answer" className="font-bold">{t("logistics.public_quote.your_answer", "Your answer")}</h2>
        <fieldset className="mt-3">
          <legend className="mb-2 text-sm text-muted-foreground">{t("logistics.public_quote.response_prompt", "Choose one response")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${mode === "accept" ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50"}`}><input type="radio" name="response" value="accept" checked={mode === "accept"} onChange={() => setMode("accept")} className="mt-1" /><span><span className="block font-semibold">{t("logistics.public_quote.accept_choice", "Accept quotation")}</span><span className="block text-sm text-muted-foreground">{t("logistics.public_quote.accept_hint", "Choose one of the options above to accept.")}</span></span></label>
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${mode === "reject" ? "border-destructive bg-destructive/5 ring-1 ring-destructive" : "hover:bg-muted/50"}`}><input type="radio" name="response" value="reject" checked={mode === "reject"} onChange={() => setMode("reject")} className="mt-1" /><span><span className="block font-semibold">{t("logistics.public_quote.decline_choice", "Decline quotation")}</span><span className="block text-sm text-muted-foreground">{t("logistics.public_quote.decline_hint", "Decline the quotation and all its options.")}</span></span></label>
          </div>
        </fieldset>
        {error ? <Alert variant="destructive" className="mt-4"><AlertDescription>{error}</AlertDescription></Alert> : null}
        <FieldGroup className="mt-4 grid md:grid-cols-2">
          <Field><FieldLabel htmlFor="pq-name">{t("logistics.public_quote.name", "Your full name")}</FieldLabel><Input id="pq-name" name="name" required={mode === "accept"} maxLength={160} autoComplete="name" /></Field>
          <Field><FieldLabel htmlFor="pq-email">{t("logistics.public_quote.email", "Your email (optional)")}</FieldLabel><Input id="pq-email" name="email" type="email" maxLength={190} autoComplete="email" /></Field>
          <Field className="md:col-span-2"><FieldLabel htmlFor="pq-note">{mode === "accept" ? t("logistics.public_quote.note", "Note (optional)") : t("logistics.public_quote.reason", "Reason for declining (optional)")}</FieldLabel><Textarea id="pq-note" name="note" rows={3} maxLength={2000} /></Field>
        </FieldGroup>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm"><input type="checkbox" name="agree" required className="mt-1" /><span>{t(mode === "accept" ? "logistics.public_quote.agree" : "logistics.public_quote.agree_decline", mode === "accept" ? "I confirm that I am authorised to accept this quotation on behalf of" : "I confirm that I am authorised to decline this quotation on behalf of")} <strong>{quote.customer ?? t("logistics.public_quote.the_customer", "the customer")}</strong>.</span></label>
        <div className="mt-5 flex justify-end"><Button type="submit" disabled={respond.isPending}>{respond.isPending ? <Spinner data-icon="inline-start" /> : null}{mode === "accept" ? t("logistics.public_quote.confirm_accept", "Confirm acceptance") : t("logistics.public_quote.confirm_decline", "Confirm decline")}</Button></div>
      </section> : null}
    </form>
  </>);
}
