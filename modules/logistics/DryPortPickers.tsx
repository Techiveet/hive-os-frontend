"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { logisticsApi } from "@/modules/logistics/api";
import { RecordPicker, type PickerRecord } from "@/modules/logistics/RecordPicker";
import { useTranslation } from "@/store/use-translation";

/** Searchable list of real Logistics jobs; submits the job id. */
export function JobField({ id, name, initial, required }: { id: string; name: string; initial: string; required?: boolean }) {
  const [value, setValue] = React.useState(initial);
  return <RecordPicker id={id} name={name} type="jobs" value={value} onChange={setValue} required={required} />;
}

const compact = (value: string) => value.replace(/[^a-z0-9]/gi, "").toUpperCase();

const useContainers = (search: string) =>
  useQuery({
    queryKey: ["logistics", "picker", "containers", search],
    queryFn: () => logisticsApi.selector("containers", search, 1, undefined, { per_page: 50 }).then((response) => (response.data.data ?? []) as PickerRecord[]),
    staleTime: 30_000,
  });

/**
 * Searchable combobox of containers registered in Equipment. Free text stays allowed,
 * because boxes owned by other parties pass the gate without being registered.
 */
export function ContainerField({ id, name, initial, required }: { id: string; name: string; initial: string; required?: boolean }) {
  const { t } = useTranslation();
  const [value, setValue] = React.useState(initial);
  const [open, setOpen] = React.useState(false);
  // Until the user types, the list shows everything, even when a container is already filled in.
  const [typed, setTyped] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const [debounced, setDebounced] = React.useState(initial.trim());
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [value]);

  const query = typed ? compact(value) : "";
  const list = useContainers(typed ? debounced : "");
  // Filtered here too, so the list narrows at once while the server search catches up.
  const options = (list.data ?? []).filter((record) => compact(record.name).includes(query));

  const exact = useContainers(value.trim());
  const unregistered = value.trim() !== "" && debounced === value.trim() && exact.isSuccess && !exact.data.some((record) => compact(record.name) === compact(value));

  const listId = `${id}-options`;
  const show = () => { if (!open) { setOpen(true); setTyped(false); setActive(-1); } };
  const choose = (number: string) => { setValue(number); setOpen(false); setActive(-1); };
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => Math.max(0, Math.min(options.length - 1, current + step)));
    } else if (event.key === "Enter" && open) {
      // Picks the highlighted container, or keeps the typed number, without submitting the form.
      event.preventDefault();
      if (options[active]) choose(options[active].name);
      else setOpen(false);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="space-y-1" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <Input
        id={id} name={name} value={value} maxLength={20} required={required} autoComplete="off" className="min-h-11"
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${options[active].id}` : undefined}
        placeholder={t("logistics.mto.container_search", "Select or type a container number")}
        onFocus={show} onClick={show} onKeyDown={onKeyDown}
        onChange={(event) => { setValue(event.target.value); setTyped(true); setOpen(true); setActive(-1); }}
      />
      {/* In the page flow rather than floating, so the surrounding card cannot clip it. */}
      {open ? (
        <ul id={listId} role="listbox" className="max-h-60 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
          {options.map((record, index) => (
            <li
              key={record.id} id={`${listId}-${record.id}`} role="option" aria-selected={compact(record.name) === compact(value)}
              className={`cursor-pointer rounded-sm px-3 py-2 font-mono text-sm hover:bg-accent ${index === active ? "bg-accent" : ""}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => { event.preventDefault(); choose(record.name); }}
            >
              {record.name}
            </li>
          ))}
          {options.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">
              {list.isFetching ? t("logistics.picker.loading", "Loading…") : t("logistics.picker.no_results", "No results")}
            </li>
          ) : null}
        </ul>
      ) : null}
      {exact.isError || list.isError ? <p role="alert" className="text-xs text-destructive">{t("logistics.mto.container_load_failed", "Could not load registered containers.")}</p>
        : unregistered ? <p role="status" className="text-xs text-muted-foreground">{t("logistics.mto.container_unregistered", "Not matched to a registered container. It will be saved as typed.")}</p>
        : null}
    </div>
  );
}