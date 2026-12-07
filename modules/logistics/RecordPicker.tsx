"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { logisticsApi } from "@/modules/logistics/api";
import { useTranslation } from "@/store/use-translation";

export interface PickerRecord {
  id: number;
  code: string | null;
  name: string;
  meta?: Record<string, unknown>;
}

/**
 * Searchable picker backed by the paginated selector endpoint. The shared reference lists stop at
 * 100 records, so on a busy tenant record 101 could never be chosen from a plain dropdown.
 * The saved value is always kept in the option list, even when it is not on the current page.
 */
export function RecordPicker({
  id,
  name,
  type,
  value,
  onChange,
  required,
  disabled,
  emptyLabel,
  extra,
}: {
  id: string;
  name: string;
  type: string;
  value?: string;
  onChange?: (value: string, record: PickerRecord | undefined) => void;
  required?: boolean;
  disabled?: boolean;
  emptyLabel?: string;
  /** Extra query parameters for the selector, such as warehouse_id for locations. */
  extra?: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [internal, setInternal] = React.useState(value ?? "");
  const current = value ?? internal;

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const results = useQuery({
    queryKey: ["logistics", "picker", type, debounced, extra],
    queryFn: () =>
      logisticsApi
        .selector(type, debounced, 1, undefined, extra)
        .then((response) => (response.data.data ?? []) as PickerRecord[]),
    staleTime: 30_000,
  });
  const selected = useQuery({
    queryKey: ["logistics", "picker", type, "selected", current, extra],
    queryFn: () =>
      logisticsApi
        .selector(type, "", 1, [Number(current)], extra)
        .then((response) => ((response.data.data ?? []) as PickerRecord[])[0]),
    enabled: Boolean(current) && !(results.data ?? []).some((record) => String(record.id) === current),
    staleTime: 60_000,
  });

  const options = React.useMemo(() => {
    const list = [...(results.data ?? [])];
    if (selected.data && !list.some((record) => record.id === selected.data?.id)) list.unshift(selected.data);
    return list;
  }, [results.data, selected.data]);

  return (
    <div className="space-y-2">
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t("logistics.picker.search")}
        aria-label={t("logistics.picker.search")}
        disabled={disabled}
        autoComplete="off"
      />
      <NativeSelect
        id={id}
        name={name}
        required={required}
        disabled={disabled}
        value={current}
        onChange={(event) => {
          setInternal(event.target.value);
          onChange?.(event.target.value, options.find((record) => String(record.id) === event.target.value));
        }}
      >
        <option value="">{emptyLabel ?? t("common.select")}</option>
        {options.map((record) => (
          <option key={record.id} value={record.id}>
            {record.code ? `${record.code} — ${record.name}` : record.name}
          </option>
        ))}
      </NativeSelect>
      {results.isFetching ? (
        <p className="text-xs text-muted-foreground" role="status">{t("logistics.picker.loading")}</p>
      ) : (results.data ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground" role="status">{t("logistics.picker.no_results")}</p>
      ) : null}
    </div>
  );
}
