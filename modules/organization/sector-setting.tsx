"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { getErrorMessage } from "@/lib/errors";
import api from "@/modules/shared/api/http";
import type { OrganizationSectorState } from "@/modules/finance/types";

const URL = "/settings/organization-sector";

export function useOrganizationSector() {
  return useQuery({ queryKey: ["organization-sector"], queryFn: async () => (await api.get<OrganizationSectorState>(URL)).data });
}

/** One choice for the whole workspace: modules work the government way or the private way because of it. */
export function OrganizationSectorSetting({ canChange }: { canChange: boolean }) {
  const client = useQueryClient();
  const query = useOrganizationSector();
  const save = useMutation({
    mutationFn: async (sector: string) => (await api.put<OrganizationSectorState>(URL, { sector })).data,
    onSuccess: async (data) => {
      client.setQueryData(["organization-sector"], data);
      await Promise.all([client.invalidateQueries({ queryKey: ["finance"] }), client.invalidateQueries({ queryKey: ["payroll"] })]);
      toast.success(data.sector === "government" ? "This workspace now works as a government body." : "This workspace now works as a private organization.");
    },
    onError: (error) => toast.error(getErrorMessage(error, "The kind of organization could not be changed.")),
  });
  if (query.isError) return null;
  const state = query.data;

  return (
    <Field>
      <FieldLabel htmlFor="organization-sector">This workspace is for</FieldLabel>
      <NativeSelect id="organization-sector" value={save.isPending ? save.variables : (state?.sector ?? "private")} disabled={!state?.can_change || !canChange || save.isPending} onChange={(event) => save.mutate(event.target.value)}>
        {(state?.options ?? [{ value: "private", label: "Private organization" }]).map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
      </NativeSelect>
      <FieldDescription>
        {state?.lock_reason ?? "Government uses its own chart of accounts, budget control and statements. Choose before the first entry is posted; it cannot change after that."}
      </FieldDescription>
    </Field>
  );
}
