"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Thermometer, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toUtcTimestamp } from "@/modules/logistics/constants";
import { logisticsApi } from "@/modules/logistics/api";
import type { EquipmentAssignment } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

/** Reefer set-point, allowed range, power requirement and the temperature log with excursion flags. */
export function LogisticsReeferPanel({
  assignment,
  canUpdate,
}: {
  assignment: EquipmentAssignment;
  canUpdate: boolean;
}) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const reefer = assignment.reefer;
  const configured = reefer?.setpoint_c !== null && reefer?.setpoint_c !== undefined;
  const failure = (value: unknown) =>
    (value as { response?: { data?: { message?: string } } }).response?.data?.message ?? t("logistics.errors.action");
  const refresh = () => {
    setError("");
    return cache.invalidateQueries({ queryKey: ["logistics", "equipment"] });
  };
  const settings = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.updateEquipmentReefer(assignment.id, payload),
    onSuccess: refresh,
    onError: (value) => setError(failure(value)),
  });
  const reading = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.recordEquipmentTemperature(assignment.id, payload),
    onSuccess: refresh,
    onError: (value) => setError(failure(value)),
  });
  const number = (data: FormData, key: string) =>
    String(data.get(key) ?? "").trim() === "" ? null : Number(data.get(key));

  return (
    <details className="rounded-xl border p-4" open={configured || Boolean(reefer?.has_excursion)}>
      <summary className="flex cursor-pointer items-center gap-2 font-bold">
        <Thermometer aria-hidden="true" />
        {t("logistics.reefer.title")}
        {reefer?.has_excursion ? (
          <Badge variant="destructive">
            <TriangleAlert aria-hidden="true" />
            {t("logistics.reefer.excursion")}
          </Badge>
        ) : null}
      </summary>
      <div className="mt-4 space-y-4">
        {error ? (
          <Alert variant="destructive" aria-live="polite">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {canUpdate ? (
          <form
            className="grid gap-3 md:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              settings.mutate({
                reefer_setpoint_c: number(data, "reefer_setpoint_c"),
                reefer_min_c: number(data, "reefer_min_c"),
                reefer_max_c: number(data, "reefer_max_c"),
                reefer_power_required: data.get("reefer_power_required") === "on",
              });
            }}
          >
            <Field>
              <FieldLabel htmlFor={`reefer-set-${assignment.id}`}>{t("logistics.reefer.setpoint")}</FieldLabel>
              <Input id={`reefer-set-${assignment.id}`} name="reefer_setpoint_c" type="number" step="0.1" min={-80} max={60} defaultValue={reefer?.setpoint_c ?? ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`reefer-min-${assignment.id}`}>{t("logistics.reefer.min")}</FieldLabel>
              <Input id={`reefer-min-${assignment.id}`} name="reefer_min_c" type="number" step="0.1" min={-80} max={60} defaultValue={reefer?.min_c ?? ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`reefer-max-${assignment.id}`}>{t("logistics.reefer.max")}</FieldLabel>
              <Input id={`reefer-max-${assignment.id}`} name="reefer_max_c" type="number" step="0.1" min={-80} max={60} defaultValue={reefer?.max_c ?? ""} />
            </Field>
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" name="reefer_power_required" defaultChecked={reefer?.power_required} />
              {t("logistics.reefer.power_required")}
            </label>
            <Button type="submit" variant="outline" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={settings.isPending}>
              {t("logistics.reefer.save")}
            </Button>
          </form>
        ) : null}
        {canUpdate && configured ? (
          <form
            className="grid gap-3 md:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              reading.mutate(
                {
                  recorded_at: toUtcTimestamp(
                    String(data.get("recorded_at") ?? ""),
                  ),
                  temperature_c: Number(data.get("temperature_c")),
                  is_power_on: data.get("is_power_on") === "on",
                  notes: String(data.get("notes") ?? "").trim() || null,
                },
                { onSuccess: () => form.reset() },
              );
            }}
          >
            <Field>
              <FieldLabel htmlFor={`reading-at-${assignment.id}`}>{t("logistics.reefer.recorded_at")}</FieldLabel>
              <Input id={`reading-at-${assignment.id}`} name="recorded_at" type="datetime-local" required />
            </Field>
            <Field>
              <FieldLabel htmlFor={`reading-temp-${assignment.id}`}>{t("logistics.reefer.temperature")}</FieldLabel>
              <Input id={`reading-temp-${assignment.id}`} name="temperature_c" type="number" step="0.1" min={-80} max={60} required />
            </Field>
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" name="is_power_on" defaultChecked />
              {t("logistics.reefer.power_on")}
            </label>
            <Field>
              <FieldLabel htmlFor={`reading-notes-${assignment.id}`}>{t("logistics.fields.notes")}</FieldLabel>
              <Input id={`reading-notes-${assignment.id}`} name="notes" maxLength={2000} />
            </Field>
            <Button type="submit" className="min-h-11 md:col-span-4 md:justify-self-end" disabled={reading.isPending}>
              {t("logistics.reefer.add_reading")}
            </Button>
          </form>
        ) : null}
        {(assignment.temperature_readings ?? []).length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("logistics.reefer.log")}</caption>
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground">
                  <th scope="col" className="py-2 pr-3">{t("logistics.reefer.recorded_at")}</th>
                  <th scope="col" className="py-2 pr-3">{t("logistics.reefer.temperature")}</th>
                  <th scope="col" className="py-2 pr-3">{t("logistics.reefer.power_on")}</th>
                  <th scope="col" className="py-2">{t("logistics.fields.status")}</th>
                </tr>
              </thead>
              <tbody>
                {(assignment.temperature_readings ?? []).map((item) => (
                  <tr key={item.id} className="border-t">
                    <td className="py-2 pr-3">{new Date(item.recorded_at).toLocaleString()}</td>
                    <td className="py-2 pr-3">{item.temperature_c} °C</td>
                    <td className="py-2 pr-3">{item.is_power_on ? t("logistics.reefer.yes") : t("logistics.reefer.no")}</td>
                    <td className="py-2">
                      <Badge variant={item.is_excursion ? "destructive" : "secondary"}>
                        {item.is_excursion ? t("logistics.reefer.excursion") : t("logistics.reefer.in_range")}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </details>
  );
}
