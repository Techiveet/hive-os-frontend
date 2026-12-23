"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { NativeSelect } from "@/components/ui/native-select";
import { logisticsApi } from "@/modules/logistics/api";
import type { LogisticsReferences } from "@/modules/logistics/types";

type Props = {
  id?: string;
  name?: string;
  /** Controlled value. Omit this and pass defaultValue for a normal form field. */
  value?: string;
  defaultValue?: string;
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  required?: boolean;
  disabled?: boolean;
  /** Adds a blank option so the field can be left unset. */
  allowEmpty?: boolean;
  emptyLabel?: string;
  className?: string;
  "aria-label"?: string;
};

/** Dropdown of currencies that can be converted into the tenant base currency. */
export function CurrencySelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  allowEmpty,
  emptyLabel = "",
  className,
  "aria-label": ariaLabel,
}: Props) {
  const refs = useQuery({
    queryKey: ["logistics", "references"],
    queryFn: () => logisticsApi.references().then((response) => response.data.data as LogisticsReferences),
    staleTime: 300_000,
  });
  const current = (value ?? defaultValue ?? "").trim().toUpperCase();
  const codes = refs.data?.currencies ?? [];
  const options = current && !codes.includes(current) ? [current, ...codes] : codes;
  const control = value !== undefined ? { value } : { defaultValue: defaultValue ?? "" };

  return (
    <NativeSelect
      id={id}
      name={name}
      required={required}
      disabled={disabled}
      className={className ?? "min-h-11 w-full"}
      onChange={onChange}
      aria-label={ariaLabel}
      {...control}
    >
      {allowEmpty || !required ? <option value="">{emptyLabel}</option> : null}
      {options.map((code) => (
        <option key={code} value={code}>{code}</option>
      ))}
    </NativeSelect>
  );
}
