"use client";

import * as React from "react";
import { FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { RATE_BASES } from "@/modules/logistics/constants";
import { readXlsxRows, rowsToTabSeparated } from "@/modules/logistics/xlsxReader";
import type { LogisticsOption, RateLine } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

export interface RateLineDraft {
  key: string;
  /** Set when this line continues an earlier line, so the server can carry over anything the user cannot see. */
  source_line_id?: number;
  charge_code_id: string;
  description_snapshot: string;
  basis: string;
  buy_rate: string;
  sell_rate: string;
  default_quantity: string;
  minimum_buy_amount: string;
  minimum_sell_amount: string;
  maximum_buy_amount: string;
  maximum_sell_amount: string;
  percentage_base: string;
  is_optional: boolean;
  /** "margin": the sell rate is derived from the buy rate and a margin rule when a quote is priced. */
  sell_pricing: "fixed" | "margin";
  /** Optional Finance tax rate added on top of this line's sell price when a quote is priced. */
  tax_rate_id: string;
  /** Optional validity window for this charge alone (e.g. a monthly fuel surcharge). */
  valid_from: string;
  valid_until: string;
  /** Optional quantity tier (weight break): from is inclusive, up to is exclusive. */
  min_quantity: string;
  max_quantity: string;
}

const key = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

export const emptyRateLine = (): RateLineDraft => ({ key: key(), charge_code_id: "", description_snapshot: "", basis: "flat", buy_rate: "0.00", sell_rate: "0.00", default_quantity: "", minimum_buy_amount: "", minimum_sell_amount: "", maximum_buy_amount: "", maximum_sell_amount: "", percentage_base: "", is_optional: false, sell_pricing: "fixed", tax_rate_id: "", valid_from: "", valid_until: "", min_quantity: "", max_quantity: "" });

export const linesFromVersion = (lines: RateLine[]): RateLineDraft[] => lines.map((line) => ({
  key: key(), source_line_id: line.id, charge_code_id: String(line.charge_code_id), description_snapshot: line.description, basis: line.basis,
  buy_rate: line.buy_rate ?? "", sell_rate: line.sell_rate, default_quantity: line.default_quantity ?? "",
  minimum_buy_amount: line.minimum_buy_amount ?? "", minimum_sell_amount: line.minimum_sell_amount ?? "",
  maximum_buy_amount: line.maximum_buy_amount ?? "", maximum_sell_amount: line.maximum_sell_amount ?? "",
  percentage_base: line.percentage_base ?? "", is_optional: Boolean(line.is_optional), sell_pricing: line.sell_pricing === "margin" ? "margin" : "fixed", tax_rate_id: line.tax_rate_id ? String(line.tax_rate_id) : "",
  valid_from: line.valid_from ?? "", valid_until: line.valid_until ?? "", min_quantity: line.min_quantity ? String(Number(line.min_quantity)) : "", max_quantity: line.max_quantity ? String(Number(line.max_quantity)) : "",
}));

const blankToNull = (value: string) => (value.trim() === "" ? null : value.trim());

/** Users who cannot see buy rates never send them: the server keeps the stored buy side of each continued line. */
export const rateLinePayload = (line: RateLineDraft, index: number, canSeeBuy: boolean) => ({
  ...(line.source_line_id ? { source_line_id: line.source_line_id } : {}),
  charge_code_id: Number(line.charge_code_id),
  description_snapshot: line.description_snapshot,
  basis: line.basis,
  sell_rate: line.sell_pricing === "margin" ? "0" : line.sell_rate,
  sell_pricing: line.sell_pricing,
  tax_rate_id: line.tax_rate_id ? Number(line.tax_rate_id) : null,
  default_quantity: blankToNull(line.default_quantity),
  minimum_sell_amount: blankToNull(line.minimum_sell_amount),
  maximum_sell_amount: blankToNull(line.maximum_sell_amount),
  percentage_base: line.basis === "percentage" ? blankToNull(line.percentage_base) : null,
  is_optional: line.is_optional,
  valid_from: blankToNull(line.valid_from),
  valid_until: blankToNull(line.valid_until),
  min_quantity: blankToNull(line.min_quantity),
  max_quantity: blankToNull(line.max_quantity),
  calculation_order: index,
  ...(canSeeBuy ? { buy_rate: line.buy_rate, minimum_buy_amount: blankToNull(line.minimum_buy_amount), maximum_buy_amount: blankToNull(line.maximum_buy_amount) } : {}),
});

/** Parse "charge_code, description, basis, buy_rate, sell_rate[, min_buy, min_sell]" rows pasted from a carrier tariff sheet. */
export function parseRateCsv(text: string, chargeCodes: LogisticsOption[], canSeeBuy: boolean): { lines: RateLineDraft[]; errors: string[] } {
  const lines: RateLineDraft[] = []; const errors: string[] = [];
  text.split(/\r?\n/).map((row) => row.trim()).filter(Boolean).forEach((row, index) => {
    const cells = row.split(/\t|,|;/).map((cell) => cell.trim());
    if (index === 0 && /charge/i.test(cells[0] ?? "")) return;
    const [code, description, basis, buy, sell, minBuy, minSell] = cells;
    const charge = chargeCodes.find((item) => (item.code ?? "").toLowerCase() === (code ?? "").toLowerCase());
    if (!charge) { errors.push(`Row ${index + 1}: unknown charge code "${code ?? ""}".`); return; }
    const resolvedBasis = (basis ?? "").toLowerCase().replaceAll(" ", "_");
    if (!(RATE_BASES as readonly string[]).includes(resolvedBasis)) { errors.push(`Row ${index + 1}: unknown basis "${basis ?? ""}".`); return; }
    const sellRate = canSeeBuy ? sell : (buy ?? sell);
    if (!sellRate || Number.isNaN(Number(sellRate)) || (canSeeBuy && (buy === undefined || Number.isNaN(Number(buy))))) { errors.push(`Row ${index + 1}: buy and sell rates must be numbers.`); return; }
    lines.push({ ...emptyRateLine(), charge_code_id: String(charge.id), description_snapshot: description || charge.name, basis: resolvedBasis, buy_rate: canSeeBuy ? (buy ?? "0") : "0", sell_rate: sellRate, minimum_buy_amount: canSeeBuy ? (minBuy ?? "") : "", minimum_sell_amount: minSell ?? "" });
  });
  return { lines, errors };
}

export function RateLinesEditor({ lines, onChange, chargeCodes, canSeeBuy, canAddLines = true, taxRates = [] }: { lines: RateLineDraft[]; onChange: (lines: RateLineDraft[]) => void; chargeCodes: LogisticsOption[]; canSeeBuy: boolean; canAddLines?: boolean; taxRates?: Array<{ id: number; code: string; name: string; rate: string }> }) {
  const { t } = useTranslation();
  const [csv, setCsv] = React.useState(""); const [csvErrors, setCsvErrors] = React.useState<string[]>([]);
  const update = (index: number, patch: Partial<RateLineDraft>) => onChange(lines.map((line, position) => position === index ? { ...line, ...patch } : line));
  const importCsv = () => { const result = parseRateCsv(csv, chargeCodes, canSeeBuy); setCsvErrors(result.errors); if (result.lines.length) { onChange([...lines.filter((line) => line.charge_code_id || line.source_line_id), ...result.lines]); if (!result.errors.length) setCsv(""); } };

  return <div className="flex flex-col gap-4">
    {!canSeeBuy ? <Alert><AlertDescription>{t("logistics.rates.buy_hidden_notice", "You can change sell prices. Buy rates are hidden for your role and are kept exactly as they are.")}</AlertDescription></Alert> : null}
    <ol className="flex flex-col gap-4">{lines.map((line, index) => <li key={line.key} className="rounded-xl border p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Field><FieldLabel htmlFor={`line-charge-${line.key}`}>{t("logistics.fields.charge_code", "Charge code")}</FieldLabel><NativeSelect id={`line-charge-${line.key}`} value={line.charge_code_id} required disabled={Boolean(line.source_line_id) && !canSeeBuy} onChange={(event) => update(index, { charge_code_id: event.target.value })}><option value="">{t("common.select", "Select")}</option>{chargeCodes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</NativeSelect></Field>
        <Field className="xl:col-span-2"><FieldLabel htmlFor={`line-desc-${line.key}`}>{t("logistics.fields.description", "Description")}</FieldLabel><Input id={`line-desc-${line.key}`} value={line.description_snapshot} required maxLength={180} onChange={(event) => update(index, { description_snapshot: event.target.value })} /></Field>
        <Field><FieldLabel htmlFor={`line-basis-${line.key}`}>{t("logistics.fields.basis", "Basis")}</FieldLabel><NativeSelect id={`line-basis-${line.key}`} value={line.basis} required onChange={(event) => update(index, { basis: event.target.value })}>{RATE_BASES.map((basis) => <option key={basis} value={basis}>{t(`logistics.rate_basis.${basis}`, basis.replaceAll("_", " "))}</option>)}</NativeSelect></Field>
        {canSeeBuy ? <Field><FieldLabel htmlFor={`line-buy-${line.key}`}>{t("logistics.fields.buy_rate", "Buy rate")}</FieldLabel><Input id={`line-buy-${line.key}`} inputMode="decimal" required value={line.buy_rate} onChange={(event) => update(index, { buy_rate: event.target.value })} /></Field> : null}
        {canSeeBuy ? <Field><FieldLabel htmlFor={`line-pricing-${line.key}`}>{t("logistics.rates.sell_pricing", "Sell price")}</FieldLabel><NativeSelect id={`line-pricing-${line.key}`} value={line.sell_pricing} onChange={(event) => update(index, { sell_pricing: event.target.value === "margin" ? "margin" : "fixed" })}><option value="fixed">{t("logistics.rates.sell_pricing_fixed", "Fixed sell rate")}</option><option value="margin">{t("logistics.rates.sell_pricing_margin", "Buy + margin rule")}</option></NativeSelect></Field> : null}
        <Field><FieldLabel htmlFor={`line-sell-${line.key}`}>{t("logistics.fields.sell_rate", "Sell rate")}</FieldLabel>{line.sell_pricing === "margin" ? <p id={`line-sell-${line.key}`} className="flex min-h-11 items-center text-sm text-muted-foreground">{t("logistics.rates.sell_from_margin", "Set by the margin rule when a quote is priced")}</p> : <Input id={`line-sell-${line.key}`} inputMode="decimal" required value={line.sell_rate} onChange={(event) => update(index, { sell_rate: event.target.value })} />}</Field>
        {taxRates.length ? <Field><FieldLabel htmlFor={`line-tax-${line.key}`}>{t("logistics.fields.tax_rate", "Tax")}</FieldLabel><NativeSelect id={`line-tax-${line.key}`} value={line.tax_rate_id} onChange={(event) => update(index, { tax_rate_id: event.target.value })}><option value="">{t("logistics.rates.no_tax", "No tax")}</option>{taxRates.map((rate) => <option key={rate.id} value={rate.id}>{rate.code} — {Number(rate.rate)}%</option>)}</NativeSelect></Field> : null}
        {canSeeBuy ? <Field><FieldLabel htmlFor={`line-minbuy-${line.key}`}>{t("logistics.fields.minimum_buy", "Minimum buy")}</FieldLabel><Input id={`line-minbuy-${line.key}`} inputMode="decimal" value={line.minimum_buy_amount} onChange={(event) => update(index, { minimum_buy_amount: event.target.value })} /></Field> : null}
        <Field><FieldLabel htmlFor={`line-minsell-${line.key}`}>{t("logistics.fields.minimum_sell", "Minimum sell")}</FieldLabel><Input id={`line-minsell-${line.key}`} inputMode="decimal" value={line.minimum_sell_amount} onChange={(event) => update(index, { minimum_sell_amount: event.target.value })} /></Field>
        {line.basis === "percentage" ? <Field><FieldLabel htmlFor={`line-base-${line.key}`}>{t("logistics.fields.percentage_base", "Percentage of")}</FieldLabel><Input id={`line-base-${line.key}`} required value={line.percentage_base} placeholder="subtotal" onChange={(event) => update(index, { percentage_base: event.target.value })} /><FieldDescription>{t("logistics.rates.percentage_base_hint", "Use “subtotal” or a charge code such as FREIGHT.")}</FieldDescription></Field> : null}
        {["per_container", "per_teu", "per_feu", "per_kg", "per_chargeable_kg", "per_tonne", "per_cbm", "per_package", "distance"].includes(line.basis) ? <Field><FieldLabel htmlFor={`line-qty-${line.key}`}>{t("logistics.fields.default_quantity", "Default quantity")}</FieldLabel><Input id={`line-qty-${line.key}`} inputMode="decimal" value={line.default_quantity} onChange={(event) => update(index, { default_quantity: event.target.value })} /></Field> : null}
      </div>
      <details className="mt-3 rounded-lg border p-3" open={Boolean(line.valid_from || line.valid_until || line.min_quantity || line.max_quantity)}><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">{t("logistics.rates.validity_and_tiers", "Validity and quantity tier (optional)")}</summary>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Field><FieldLabel htmlFor={`line-from-${line.key}`}>{t("logistics.rates.line_valid_from", "Charge valid from")}</FieldLabel><Input id={`line-from-${line.key}`} type="date" value={line.valid_from} onChange={(event) => update(index, { valid_from: event.target.value })} /></Field>
          <Field><FieldLabel htmlFor={`line-until-${line.key}`}>{t("logistics.rates.line_valid_until", "Charge valid until")}</FieldLabel><Input id={`line-until-${line.key}`} type="date" min={line.valid_from || undefined} value={line.valid_until} onChange={(event) => update(index, { valid_until: event.target.value })} /></Field>
          <Field><FieldLabel htmlFor={`line-minq-${line.key}`}>{t("logistics.rates.tier_from", "Tier from (inclusive)")}</FieldLabel><Input id={`line-minq-${line.key}`} inputMode="decimal" value={line.min_quantity} onChange={(event) => update(index, { min_quantity: event.target.value })} /></Field>
          <Field><FieldLabel htmlFor={`line-maxq-${line.key}`}>{t("logistics.rates.tier_up_to", "Tier up to (exclusive)")}</FieldLabel><Input id={`line-maxq-${line.key}`} inputMode="decimal" value={line.max_quantity} aria-invalid={Boolean(line.min_quantity && line.max_quantity && Number(line.max_quantity) <= Number(line.min_quantity))} onChange={(event) => update(index, { max_quantity: event.target.value })} /></Field>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t("logistics.rates.tier_hint", "Tiers apply to per-quantity charges such as per chargeable kg: add one line per weight break, for example 45 to 100, 100 to 300, and 300 and above.")}</p></details>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={line.is_optional} onChange={(event) => update(index, { is_optional: event.target.checked })} />{t("logistics.rates.optional_charge", "Optional charge")}</label>
        <Button type="button" variant="outline" size="sm" disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, position) => position !== index))}><Trash2 data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.remove_line", "Remove line")}</Button></div>
    </li>)}</ol>
    {canAddLines ? <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => onChange([...lines, emptyRateLine()])}><Plus data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.add_rate_line", "Add charge line")}</Button></div> : null}
    {canAddLines ? <details className="rounded-xl border p-4"><summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><FileSpreadsheet aria-hidden="true" className="h-4 w-4" />{t("logistics.rates.import_csv", "Paste lines from a spreadsheet")}</summary>
      <div className="mt-3 flex flex-col gap-3"><p className="text-sm text-muted-foreground">{t("logistics.rates.import_hint", "One charge per row: charge code, description, basis, buy rate, sell rate, minimum buy, minimum sell. Separate columns with commas or tabs (copy straight from Excel).")}</p>
        <div className="flex flex-col gap-1"><label htmlFor="rate-import-file" className="text-sm font-medium">{t("logistics.rates.import_file", "Or choose an Excel (.xlsx), CSV, TSV or text file")}</label><input id="rate-import-file" type="file" accept=".xlsx,.csv,.tsv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="text-sm" onChange={async (event) => { const input = event.target; const file = input.files?.[0]; input.value = ""; if (!file) return; setCsvErrors([]); try { if (/\.xlsx$/i.test(file.name)) setCsv(rowsToTabSeparated(await readXlsxRows(await file.arrayBuffer()))); else if (/\.xls$/i.test(file.name)) setCsvErrors([t("logistics.rates.import_xls_unsupported", "Old .xls files cannot be read. Save the file as .xlsx or CSV and choose it again.")]); else setCsv(await file.text()); } catch { setCsvErrors([t("logistics.rates.import_xlsx_failed", "The Excel file could not be read. Save it as .xlsx or CSV and try again.")]); } }} /><p className="text-xs text-muted-foreground">{t("logistics.rates.import_file_hint", "The first worksheet is read, one charge per row, in the columns shown above. Older .xls files: save as .xlsx or CSV first.")}</p></div>
        <Textarea value={csv} rows={6} onChange={(event) => setCsv(event.target.value)} placeholder={"FREIGHT, Ocean freight, per_container, 1200, 1450, , \nTHC, Terminal handling, per_container, 180, 220, , "} aria-label={t("logistics.rates.import_csv", "Paste lines from a spreadsheet")} />
        {csvErrors.length ? <Alert variant="destructive"><AlertDescription><ul className="list-disc pl-5">{csvErrors.map((message) => <li key={message}>{message}</li>)}</ul></AlertDescription></Alert> : null}
        <div className="flex justify-end"><Button type="button" variant="outline" disabled={!csv.trim()} onClick={importCsv}>{t("logistics.actions.import_lines", "Import lines")}</Button></div></div></details> : null}
  </div>;
}
