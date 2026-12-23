"use client";

import { Fragment } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { logisticsApi } from "@/modules/logistics/api";
import type { FreightQuotation, LogisticsReferences, QuotationLine } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/** Origin charges, then main freight, then destination: the order a customer reads a door-to-door quote in. */
const STAGE_RANK: Record<string, number> = { origin: 0, main: 1, destination: 2, other: 3 };
const orderedLines = (lines: QuotationLine[]) => [...lines].sort((a, b) => (STAGE_RANK[a.stage ?? "main"] ?? 3) - (STAGE_RANK[b.stage ?? "main"] ?? 3));

const text = (value: unknown) => (value === null || value === undefined || value === "" ? "" : String(value));

/**
 * Customer-facing quotation. It shows sell prices only: buy rates, cost and margin never appear here,
 * whatever the viewer's permissions are. Use the browser's Print dialog to print it or save it as a PDF.
 */
export default function LogisticsQuotationPrintPage({ quotationId }: { quotationId: string }) {
  const { t } = useTranslation();
  const query = useQuery({ queryKey: ["logistics", "quotation", quotationId], queryFn: () => logisticsApi.quotation(quotationId).then((response) => response.data.data as FreightQuotation) });
  const refsQuery = useQuery({ queryKey: ["logistics", "references"], queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences) });
  if (query.isLoading) return <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div>;
  if (query.isError || !query.data?.revision) return <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.quotation")}</AlertDescription></Alert>;

  const quotation = query.data; const revision = quotation.revision!;
  const incoterm = refsQuery.data?.incoterms.find((item) => item.id === revision.incoterm_id);
  const money = (amount: string | number) => `${revision.currency} ${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const date = (value?: string | null) => (value ? new Date(value).toLocaleDateString() : "—");
  const days = (minutes?: number | null) => (minutes ? `${Math.max(1, Math.round(minutes / 1440))} ${t("logistics.quotations.days", "days")}` : "—");
  const parties = revision.parties.filter((party) => ["shipper", "consignee", "notify_party"].includes(text(party.role)));

  return <main className="logistics-quotation-print-document mx-auto flex max-w-4xl flex-col gap-6 print:max-w-none print:gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <Button variant="link" asChild className="h-auto p-0"><Link href={`/dashboard/logistics/quotations/${quotation.id}`}><ArrowLeft data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.back_quotation", "Back to quotation")}</Link></Button>
      <Button type="button" onClick={() => window.print()}><Printer data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.print_now", "Print or save as PDF")}</Button>
    </div>

    <article className="logistics-quotation-print-paper flex flex-col gap-6 rounded-2xl border bg-card p-8 print:rounded-none print:border-0 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">{t("logistics.quotations.document_title", "Freight quotation")}</p><h1 className="font-mono text-3xl font-black">{quotation.quotation_number}</h1><p className="text-sm text-muted-foreground">{t("logistics.fields.revision", "Revision")} {revision.revision}</p></div>
        <dl className="text-right text-sm"><div><dt className="inline text-muted-foreground">{t("logistics.fields.customer", "Customer")}: </dt><dd className="inline font-semibold">{quotation.customer?.name}</dd></div><div><dt className="inline text-muted-foreground">{t("logistics.fields.valid_until", "Valid until")}: </dt><dd className="inline font-semibold">{date(revision.valid_until)}</dd></div></dl>
      </header>

      <section aria-labelledby="print-route" className="grid gap-4 sm:grid-cols-2">
        <h2 id="print-route" className="sr-only">{t("logistics.quotations.customer_route", "Route")}</h2>
        <div><p className="text-xs uppercase text-muted-foreground">{t("logistics.fields.origin", "Origin")}</p><p className="font-semibold">{revision.origin_node?.name}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">{t("logistics.fields.destination", "Destination")}</p><p className="font-semibold">{revision.destination_node?.name}</p></div>
        {incoterm ? <div><p className="text-xs uppercase text-muted-foreground">{t("logistics.fields.incoterm", "Incoterm")}</p><p className="font-semibold">{incoterm.code} — {incoterm.name}</p></div> : null}
        {revision.service_type ? <div><p className="text-xs uppercase text-muted-foreground">{t("logistics.fields.service", "Service")}</p><p className="font-semibold">{t(`logistics.service_type.${revision.service_type}`, revision.service_type.replaceAll("_", " "))}</p></div> : null}
      </section>

      {parties.length ? <section aria-labelledby="print-parties"><h2 id="print-parties" className="mb-2 font-bold">{t("logistics.quotations.parties", "Parties")}</h2><div className="grid gap-3 sm:grid-cols-3">{parties.map((party, index) => <div key={index} className="text-sm"><p className="text-xs uppercase text-muted-foreground">{t(`logistics.party.${text(party.role)}`, text(party.role).replaceAll("_", " "))}</p><p className="font-semibold">{text(party.legal_name)}</p>{text(party.address_snapshot) ? <p>{text(party.address_snapshot)}</p> : null}</div>)}</div></section> : null}

      <section aria-labelledby="print-cargo"><h2 id="print-cargo" className="mb-2 font-bold">{t("logistics.detail.cargo", "Cargo")}</h2>
        <table className="w-full text-left text-sm"><thead><tr className="border-b"><th scope="col" className="py-1 pr-2">{t("logistics.fields.description", "Description")}</th><th scope="col" className="py-1 pr-2">{t("logistics.fields.quantity", "Qty")}</th><th scope="col" className="py-1 pr-2">{t("logistics.fields.weight", "Weight (kg)")}</th><th scope="col" className="py-1 pr-2">{t("logistics.fields.volume", "Volume (cbm)")}</th><th scope="col" className="py-1">{t("logistics.fields.handling", "Handling")}</th></tr></thead><tbody>{revision.cargo.map((item, index) => <tr key={index} className="border-b align-top"><td className="py-1 pr-2">{text(item.description)}{text(item.hs_code) ? <span className="text-muted-foreground"> · HS {text(item.hs_code)}</span> : null}</td><td className="py-1 pr-2">{text(item.quantity)}</td><td className="py-1 pr-2">{text(item.gross_weight) || "—"}</td><td className="py-1 pr-2">{text(item.volume_cbm) || "—"}</td><td className="py-1">{[item.is_hazardous ? t("logistics.cargo.hazardous", "Hazardous") : "", item.is_temperature_controlled ? t("logistics.cargo.temperature_controlled", "Temperature-controlled") : ""].filter(Boolean).join(", ") || "—"}</td></tr>)}</tbody></table>
      </section>

      {revision.options.map((option) => <section key={option.id} aria-labelledby={`print-option-${option.id}`} className="rounded-xl border p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id={`print-option-${option.id}`} className="font-bold">{option.option_code}. {option.label}</h2><p className="text-lg font-black">{money(Number(option.total_tax) > 0 ? option.total_with_tax ?? option.total_sell : option.total_sell)}{Number(option.total_tax) > 0 ? <span className="block text-right text-xs font-normal text-muted-foreground">{t("logistics.quotations.incl_tax", "including tax")}</span> : null}</p></div>
        <p className="text-sm text-muted-foreground">{[option.primary_transport_mode?.name, option.estimated_transit_minutes ? `${t("logistics.fields.transit", "Transit")} ${days(option.estimated_transit_minutes)}` : null, option.estimated_departure_at ? `${t("logistics.fields.departure", "Departure")} ${date(option.estimated_departure_at)}` : null].filter(Boolean).join(" · ")}</p>
        {option.legs.length ? <ol className="mt-2 text-sm">{option.legs.map((leg) => <li key={leg.id}>{leg.sequence}. {leg.origin_node?.name ?? leg.origin_node_id} → {leg.destination_node?.name ?? leg.destination_node_id}{leg.transport_mode ? ` (${leg.transport_mode.name})` : ""}</li>)}</ol> : null}
        <table className="mt-3 w-full text-left text-sm"><thead><tr className="border-b"><th scope="col" className="py-1 pr-2">{t("logistics.fields.description", "Charge")}</th><th scope="col" className="py-1 pr-2 text-right">{t("logistics.fields.quantity", "Qty")}</th><th scope="col" className="py-1 pr-2 text-right">{t("logistics.fields.unit_rate", "Unit rate")}</th><th scope="col" className="py-1 text-right">{t("logistics.fields.amount", "Amount")}</th></tr></thead><tbody>{orderedLines(option.lines).map((line, position, all) => <Fragment key={line.id}>{line.stage && (position === 0 || all[position - 1].stage !== line.stage) ? <tr><th colSpan={4} scope="colgroup" className="pt-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t(`logistics.rate_stage.${line.stage}`, line.stage)}</th></tr> : null}<tr className="border-b"><td className="py-1 pr-2">{line.description}{line.tax_rate ? <span className="block text-xs text-muted-foreground">{t("logistics.fields.tax", "Tax")} {Number(line.tax_rate)}%</span> : null}</td><td className="py-1 pr-2 text-right">{Number(line.quantity)}</td><td className="py-1 pr-2 text-right">{money(line.sell_unit_rate)}</td><td className="py-1 text-right">{money(line.sell_amount)}</td></tr></Fragment>)}</tbody><tfoot>{Number(option.total_tax) > 0 ? <><tr><th scope="row" colSpan={3} className="py-1 pr-2 text-right font-normal">{t("logistics.fields.subtotal", "Subtotal")}</th><td className="py-1 text-right">{money(option.total_sell)}</td></tr><tr><th scope="row" colSpan={3} className="py-1 pr-2 text-right font-normal">{t("logistics.fields.tax", "Tax")}</th><td className="py-1 text-right">{money(option.total_tax ?? 0)}</td></tr></> : null}<tr><th scope="row" colSpan={3} className="py-1 pr-2 text-right">{t("logistics.fields.total", "Total")}</th><td className="py-1 text-right font-bold">{money(Number(option.total_tax) > 0 ? option.total_with_tax ?? option.total_sell : option.total_sell)}</td></tr></tfoot></table>
      </section>)}

      {(["inclusions", "exclusions", "free_time_terms"] as const).map((field) => { const items = text(revision[field]).split("\n").map((item) => item.trim()).filter(Boolean); return items.length ? <section key={field} aria-labelledby={`print-${field}`} className="break-inside-avoid"><h2 id={`print-${field}`} className="mb-1 font-bold">{field === "inclusions" ? t("logistics.fields.inclusions", "Inclusions") : field === "exclusions" ? t("logistics.fields.exclusions", "Exclusions") : t("logistics.fields.free_time_terms", "Free time and demurrage terms")}</h2><ul className="list-disc pl-5 text-sm">{items.map((item, position) => <li key={position}>{item}</li>)}</ul></section> : null; })}
      {revision.terms ? <section aria-labelledby="print-terms"><h2 id="print-terms" className="mb-1 font-bold">{t("logistics.fields.terms", "Terms and conditions")}</h2><p className="whitespace-pre-line text-sm">{revision.terms}</p></section> : null}
      <p className="border-t pt-3 text-xs text-muted-foreground">{t("logistics.quotations.print_footer", "Prices are quoted in")} {revision.currency} {t("logistics.quotations.print_footer_valid", "and valid until")} {date(revision.valid_until)}.</p>
    </article>
  </main>;
}
