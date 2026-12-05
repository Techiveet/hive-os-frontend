"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { logisticsApi } from "@/modules/logistics/api";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import type { EquipmentFreeTimeRule, LogisticsOption } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const START_EVENTS = ["discharged", "available", "gate_out", "pickup"] as const;

/**
 * Demurrage and detention free-time rules. Once a rule exists, containers pick the best match
 * when they are assigned and the clock starts by itself when the trigger event is recorded.
 */
export function LogisticsFreeTimeRules({ equipmentTypes }: { equipmentTypes: LogisticsOption[] }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const rules = useQuery({
    queryKey: ["logistics", "equipment-free-time-rules"],
    queryFn: () =>
      logisticsApi
        .equipmentFreeTimeRules()
        .then((response) => (response.data.data?.data ?? []) as EquipmentFreeTimeRule[]),
  });
  const failure = (value: unknown) =>
    (value as { response?: { data?: { message?: string } } }).response?.data?.message ?? t("logistics.errors.action");
  const done = async (message: string) => {
    await cache.invalidateQueries({ queryKey: ["logistics", "equipment-free-time-rules"] });
    setError("");
    setNotice(message);
  };
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createEquipmentFreeTimeRule(payload),
    onSuccess: () => done(t("logistics.free_time_rules.created")),
    onError: (value) => setError(failure(value)),
  });
  const toggle = useMutation({
    mutationFn: (rule: EquipmentFreeTimeRule) =>
      logisticsApi.updateEquipmentFreeTimeRule(rule.id, {
        name: rule.name,
        supplier_id: rule.supplier?.id ?? null,
        equipment_type_id: rule.equipment_type?.id ?? null,
        start_event: rule.start_event,
        free_days: rule.free_days,
        demurrage_daily_rate: rule.demurrage_daily_rate ?? null,
        detention_daily_rate: rule.detention_daily_rate ?? null,
        currency: rule.currency,
        effective_date: rule.effective_date,
        expiry_date: rule.expiry_date,
        is_active: !(rule.is_active ?? true),
      }),
    onSuccess: () => done(t("logistics.free_time_rules.updated")),
    onError: (value) => setError(failure(value)),
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)));
    create.mutate(
      {
        name: data.get("name"),
        supplier_id: text("supplier_id") ? Number(text("supplier_id")) : null,
        equipment_type_id: text("equipment_type_id") ? Number(text("equipment_type_id")) : null,
        start_event: data.get("start_event"),
        free_days: Number(data.get("free_days")),
        demurrage_daily_rate: text("demurrage_daily_rate"),
        detention_daily_rate: text("detention_daily_rate"),
        currency: text("currency")?.toUpperCase() ?? null,
        effective_date: text("effective_date"),
        expiry_date: text("expiry_date"),
        is_active: true,
      },
      { onSuccess: () => form.reset() },
    );
  };

  return (
    <div className="space-y-4">
      <div aria-live="polite">
        {notice ? <Alert><AlertTitle>{notice}</AlertTitle></Alert> : null}
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>{t("logistics.errors.action_title")}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      <form className="grid gap-4 md:grid-cols-3" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor="rule-name">{t("logistics.free_time_rules.name")}</FieldLabel>
          <Input id="rule-name" name="name" required maxLength={160} />
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-start">{t("logistics.free_time_rules.start_event")}</FieldLabel>
          <NativeSelect id="rule-start" name="start_event" required defaultValue="discharged">
            {START_EVENTS.map((value) => (
              <option key={value} value={value}>{t(`logistics.free_time_rules.start.${value}`)}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-days">{t("logistics.fields.free_days")}</FieldLabel>
          <Input id="rule-days" name="free_days" type="number" min={0} max={365} step={1} required />
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-demurrage">{t("logistics.free_time_rules.demurrage_rate")}</FieldLabel>
          <Input id="rule-demurrage" name="demurrage_daily_rate" type="number" min={0} step="0.01" />
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-detention">{t("logistics.free_time_rules.detention_rate")}</FieldLabel>
          <Input id="rule-detention" name="detention_daily_rate" type="number" min={0} step="0.01" />
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-currency">{t("logistics.free_time_rules.currency")}</FieldLabel>
          <Input id="rule-currency" name="currency" maxLength={3} minLength={3} placeholder="USD" />
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-type">{t("logistics.fields.equipment_type")}</FieldLabel>
          <NativeSelect id="rule-type" name="equipment_type_id">
            <option value="">{t("logistics.free_time_rules.any_type")}</option>
            {equipmentTypes.map((item) => (
              <option key={item.id} value={item.id}>{item.code} — {item.name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-supplier">{t("logistics.free_time_rules.carrier")}</FieldLabel>
          <RecordPicker id="rule-supplier" name="supplier_id" type="suppliers" emptyLabel={t("logistics.free_time_rules.any_carrier")} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor="rule-from">{t("logistics.free_time_rules.effective_date")}</FieldLabel>
            <Input id="rule-from" name="effective_date" type="date" />
          </Field>
          <Field>
            <FieldLabel htmlFor="rule-to">{t("logistics.free_time_rules.expiry_date")}</FieldLabel>
            <Input id="rule-to" name="expiry_date" type="date" />
          </Field>
        </div>
        <Button type="submit" className="min-h-11 md:col-span-3 md:justify-self-end" disabled={create.isPending}>
          {t("logistics.free_time_rules.create")}
        </Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{t("logistics.free_time_rules.caption")}</caption>
          <thead>
            <tr className="text-left text-xs uppercase text-muted-foreground">
              <th scope="col" className="py-2 pr-3">{t("logistics.free_time_rules.name")}</th>
              <th scope="col" className="py-2 pr-3">{t("logistics.free_time_rules.start_event")}</th>
              <th scope="col" className="py-2 pr-3">{t("logistics.fields.free_days")}</th>
              <th scope="col" className="py-2 pr-3">{t("logistics.free_time_rules.scope")}</th>
              <th scope="col" className="py-2 pr-3">{t("logistics.fields.status")}</th>
              <th scope="col" className="py-2"><span className="sr-only">{t("logistics.fields.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {(rules.data ?? []).map((rule) => (
              <tr key={rule.id} className="border-t">
                <td className="py-2 pr-3 font-medium">{rule.name}</td>
                <td className="py-2 pr-3">{t(`logistics.free_time_rules.start.${rule.start_event}`)}</td>
                <td className="py-2 pr-3">{rule.free_days}</td>
                <td className="py-2 pr-3">
                  {rule.equipment_type?.code ?? t("logistics.free_time_rules.any_type")} · {rule.supplier?.name ?? t("logistics.free_time_rules.any_carrier")}
                </td>
                <td className="py-2 pr-3">
                  <Badge variant={rule.is_active === false ? "outline" : "secondary"}>
                    {rule.is_active === false ? t("logistics.free_time_rules.inactive") : t("logistics.free_time_rules.active")}
                  </Badge>
                </td>
                <td className="py-2 text-right">
                  <Button type="button" size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(rule)}>
                    {rule.is_active === false ? t("logistics.free_time_rules.activate") : t("logistics.free_time_rules.deactivate")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rules.isSuccess && (rules.data ?? []).length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{t("logistics.free_time_rules.empty")}</p>
        ) : null}
      </div>
    </div>
  );
}
