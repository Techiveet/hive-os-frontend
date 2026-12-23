"use client";

import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronsUpDown } from "lucide-react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type LetterEmployee = { id: number; name: string; number: string; title: string | null };

export function LetterSignerPicker({ registry, scope, onSelect, label = "Select signer from employees", recipients = false }: {
  registry: boolean;
  scope: string;
  onSelect: (employee: LetterEmployee) => void;
  label?: string;
  recipients?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search.trim());
  const endpoint = registry ? "/document-management/letters/signers" : recipients ? "/hr/forms/recipients" : "/hr/forms/signers";
  const query = useQuery({
    queryKey: ["letter-signers", scope, endpoint, term],
    queryFn: async ({ signal }) => (await api.get<{ data: LetterEmployee[] }>(endpoint, { params: { search: term }, signal })).data.data,
    enabled: open,
    staleTime: 30_000,
  });

  return (
    <Popover open={open} onOpenChange={(next) => {
      setOpen(next);
      if (!next) setSearch("");
    }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11 w-full justify-between text-left">
          {label}
          <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0" aria-label="Employee search">
        <Command shouldFilter={false} label="Search employees">
          <CommandInput
            aria-label="Search employees"
            placeholder="Search name or employee number"
            maxLength={100}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {query.isError ? "Employee search is unavailable." : query.isPending || search.trim() !== term ? "Searching employees…" : "No matching employees."}
            </CommandEmpty>
            <CommandGroup>
              {search.trim() === term && query.data?.map((employee) => (
                <CommandItem key={employee.id} value={String(employee.id)} onSelect={() => {
                  onSelect(employee);
                  setOpen(false);
                  setSearch("");
                }}>
                  <span className="min-w-0">
                    <span className="block font-medium">{employee.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[employee.number, employee.title].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
