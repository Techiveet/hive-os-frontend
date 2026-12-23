"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CurrencySelect } from "@/modules/logistics/CurrencySelect";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import { toLocalInput, toUtcTimestamp } from "@/modules/logistics/constants";
import type { CustomsCase } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

export interface GoodsLine {
  commodity_description: string;
  hs_code: string;
  country_of_origin: string;
  quantity: string;
  uom: string;
  gross_weight: string;
  net_weight: string;
  declared_value: string;
  duty_rate_percent: string;
  vat_rate_percent: string;
}

export const emptyGoodsLine = (): GoodsLine => ({
  commodity_description: "", hs_code: "", country_of_origin: "", quantity: "1", uom: "pcs",
  gross_weight: "", net_weight: "", declared_value: "", duty_rate_percent: "", vat_rate_percent: "",
});

export const goodsFromCase = (items?: Array<Record<string, unknown>>): GoodsLine[] =>
  (items ?? []).map((row) => {
    const text = (key: string) => (row[key] === null || row[key] === undefined ? "" : String(row[key]));
    return {
      commodity_description: text("commodity_description"), hs_code: text("hs_code"),
      country_of_origin: text("country_of_origin"), quantity: text("quantity") || "1", uom: text("uom") || "pcs",
      gross_weight: text("gross_weight"), net_weight: text("net_weight"), declared_value: text("declared_value"),
      duty_rate_percent: text("duty_rate_percent"), vat_rate_percent: text("vat_rate_percent"),
    };
  });

/** Goods lines as the API expects them: blank optional fields become null. */
export const goodsPayload = (lines: GoodsLine[]) =>
  lines
    .filter((line) => line.commodity_description.trim() !== "")
    .map((line) => {
      const blank = (value: string) => (value.trim() === "" ? null : value.trim());
      return {
        commodity_description: line.commodity_description.trim(), hs_code: blank(line.hs_code),
        country_of_origin: blank(line.country_of_origin)?.toUpperCase() ?? null,
        quantity: line.quantity, uom: line.uom || "pcs", gross_weight: blank(line.gross_weight),
        net_weight: blank(line.net_weight), declared_value: blank(line.declared_value),
        duty_rate_percent: blank(line.duty_rate_percent), vat_rate_percent: blank(line.vat_rate_percent),
      };
    });

const TEXT_FIELDS = [
  "customs_office", "importer_name_snapshot", "exporter_name_snapshot", "declarant_name_snapshot", "e_sad_reference",
  "power_of_attorney_reference", "power_of_attorney_expires_on", "clearance_deadline_at", "free_storage_until_at",
  "goods_value", "freight_value", "insurance_value", "other_value", "broker_fee", "notes",
] as const;
const DATETIME_FIELDS = new Set(["clearance_deadline_at", "free_storage_until_at"]);

/** Reads the shared header fields out of a submitted form; blanks become null. */
export function readCustomsForm(data: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of TEXT_FIELDS) {
    const value = String(data.get(key) ?? "").trim();
    out[key] = value === "" ? null : DATETIME_FIELDS.has(key) ? toUtcTimestamp(value) : value;
  }
  for (const key of ["country_code", "currency", "broker_fee_currency"]) {
    const value = String(data.get(key) ?? "").trim().toUpperCase();
    out[key] = value === "" ? null : value;
  }
  const broker = String(data.get("broker_supplier_id") ?? "");
  out.broker_supplier_id = broker === "" ? null : Number(broker);
  return out;
}

export function LogisticsCustomsFields({
  values,
  showValues,
  prefix,
}: {
  values?: Partial<CustomsCase>;
  showValues: boolean;
  prefix: string;
}) {
  const { t } = useTranslation();
  const text = (id: string, name: string, label: string, defaultValue?: string | null, type = "text", extra: Record<string, unknown> = {}) => (
    <Field>
      <FieldLabel htmlFor={`${prefix}-${id}`}>{label}</FieldLabel>
      <Input id={`${prefix}-${id}`} name={name} type={type} defaultValue={defaultValue ?? ""} {...extra} />
    </Field>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {text("office", "customs_office", t("logistics.fields.customs_office"), values?.customs_office)}
      {text("country", "country_code", t("logistics.fields.country_code"), values?.country_code ?? "ET", "text", { maxLength: 2, className: "uppercase" })}
      {text("esad", "e_sad_reference", t("logistics.fields.e_sad_reference"), values?.e_sad_reference)}
      <Field>
        <FieldLabel htmlFor={`${prefix}-broker`}>{t("logistics.customs.broker")}</FieldLabel>
        <RecordPicker id={`${prefix}-broker`} name="broker_supplier_id" type="suppliers" value={values?.broker_supplier_id ? String(values.broker_supplier_id) : undefined} emptyLabel={t("logistics.optional.none")} />
      </Field>
      {text("importer", "importer_name_snapshot", t("logistics.customs.importer"), values?.importer_name_snapshot)}
      {text("exporter", "exporter_name_snapshot", t("logistics.customs.exporter"), values?.exporter_name_snapshot)}
      {text("declarant", "declarant_name_snapshot", t("logistics.customs.declarant"), values?.declarant_name_snapshot)}
      {text("poa", "power_of_attorney_reference", t("logistics.customs.poa_reference"), values?.power_of_attorney_reference)}
      {text("poa-exp", "power_of_attorney_expires_on", t("logistics.customs.poa_expires"), values?.power_of_attorney_expires_on, "date")}
      {text("deadline", "clearance_deadline_at", t("logistics.customs.clearance_deadline"), toLocalInput(values?.clearance_deadline_at), "datetime-local")}
      {text("storage", "free_storage_until_at", t("logistics.customs.free_storage_until"), toLocalInput(values?.free_storage_until_at), "datetime-local")}
      {showValues ? (
        <>
          <Field>
            <FieldLabel htmlFor={`${prefix}-currency`}>{t("logistics.fields.currency")}</FieldLabel>
            <CurrencySelect id={`${prefix}-currency`} name="currency" defaultValue={values?.currency ?? "USD"} />
          </Field>
          {text("goods", "goods_value", t("logistics.customs.goods_value"), values?.goods_value, "number", { min: 0, step: "0.01" })}
          {text("freight", "freight_value", t("logistics.customs.freight_value"), values?.freight_value, "number", { min: 0, step: "0.01" })}
          {text("insurance", "insurance_value", t("logistics.customs.insurance_value"), values?.insurance_value, "number", { min: 0, step: "0.01" })}
          {text("other", "other_value", t("logistics.customs.other_value"), values?.other_value, "number", { min: 0, step: "0.01" })}
          {text("broker-fee", "broker_fee", t("logistics.customs.broker_fee"), values?.broker_fee, "number", { min: 0, step: "0.01" })}
          <Field>
            <FieldLabel htmlFor={`${prefix}-broker-cur`}>{t("logistics.customs.broker_fee_currency")}</FieldLabel>
            <CurrencySelect id={`${prefix}-broker-cur`} name="broker_fee_currency" allowEmpty defaultValue={values?.broker_fee_currency ?? ""} />
          </Field>
        </>
      ) : null}
      <Field className="md:col-span-2 xl:col-span-4">
        <FieldLabel htmlFor={`${prefix}-notes`}>{t("logistics.fields.notes")}</FieldLabel>
        <Textarea id={`${prefix}-notes`} name="notes" maxLength={5000} defaultValue={values?.notes ?? ""} />
      </Field>
    </div>
  );
}

/** Repeatable goods lines (HS code, quantity, value, duty and VAT rates). */
export function GoodsEditor({
  lines,
  onChange,
  showValues,
}: {
  lines: GoodsLine[];
  onChange: (lines: GoodsLine[]) => void;
  showValues: boolean;
}) {
  const { t } = useTranslation();
  const set = (index: number, key: keyof GoodsLine, value: string) =>
    onChange(lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  const input = (index: number, key: keyof GoodsLine, label: string, props: Record<string, unknown> = {}) => (
    <Field>
      <FieldLabel htmlFor={`goods-${index}-${key}`}>{label}</FieldLabel>
      <Input id={`goods-${index}-${key}`} value={lines[index][key]} onChange={(event) => set(index, key, event.target.value)} {...props} />
    </Field>
  );
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">{t("logistics.customs.goods")}</legend>
      {lines.map((line, index) => (
        <div key={index} className="grid gap-3 rounded-xl border p-3 md:grid-cols-4">
          <div className="md:col-span-2">{input(index, "commodity_description", t("logistics.customs.commodity"), { required: true, maxLength: 255 })}</div>
          {input(index, "hs_code", t("logistics.customs.hs_code"), { maxLength: 40 })}
          {input(index, "country_of_origin", t("logistics.customs.origin"), { maxLength: 2, className: "uppercase" })}
          {input(index, "quantity", t("logistics.customs.quantity"), { type: "number", min: 0, step: "0.0001", required: true })}
          {input(index, "uom", t("logistics.customs.uom"), { maxLength: 32, required: true })}
          {input(index, "gross_weight", t("logistics.customs.gross_weight"), { type: "number", min: 0, step: "0.001" })}
          {input(index, "net_weight", t("logistics.customs.net_weight"), { type: "number", min: 0, step: "0.001" })}
          {showValues ? (
            <>
              {input(index, "declared_value", t("logistics.customs.declared_value"), { type: "number", min: 0, step: "0.01" })}
              {input(index, "duty_rate_percent", t("logistics.customs.duty_rate"), { type: "number", min: 0, step: "0.01" })}
              {input(index, "vat_rate_percent", t("logistics.customs.vat_rate"), { type: "number", min: 0, step: "0.01" })}
            </>
          ) : null}
          <Button type="button" variant="outline" size="sm" className="self-end md:justify-self-start" onClick={() => onChange(lines.filter((_, i) => i !== index))}>
            {t("logistics.customs.remove_line")}
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={lines.length >= 500} onClick={() => onChange([...lines, emptyGoodsLine()])}>
        {t("logistics.customs.add_line")}
      </Button>
    </fieldset>
  );
}
