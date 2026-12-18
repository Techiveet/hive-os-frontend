"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { warehouseApi } from "@/modules/warehouse/api";
import type { Warehouse, WarehouseLocation } from "@/modules/warehouse/types";
import { useTranslation } from "@/store/use-translation";

type LocationForm = {
  id?: number;
  type: "zone" | "bin";
  code: string;
  name: string;
  parent_id: string;
  is_active: boolean;
};

const emptyForm = (): LocationForm => ({ type: "zone", code: "", name: "", parent_id: "", is_active: true });

export function WarehouseZonesBins({ warehouse }: { warehouse: Warehouse }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState<LocationForm>(emptyForm());

  const zonesQuery = useQuery({
    queryKey: ["warehouse", "locations", "zones", warehouse.id],
    queryFn: () => warehouseApi.listLocations({ type: "zone", warehouse_id: warehouse.id, limit: 200 }).then((res) => res.data),
  });
  const binsQuery = useQuery({
    queryKey: ["warehouse", "locations", "bins", warehouse.id],
    queryFn: () => warehouseApi.listLocations({ type: "bin", warehouse_id: warehouse.id, limit: 200 }).then((res) => res.data),
  });
  const shelvesQuery = useQuery({
    queryKey: ["warehouse", "locations", "shelves", warehouse.id],
    queryFn: () => warehouseApi.listLocations({ type: "shelf", warehouse_id: warehouse.id, limit: 200 }).then((res) => res.data),
  });

  const rows = [...(zonesQuery.data?.data ?? []), ...(binsQuery.data?.data ?? [])] as WarehouseLocation[];
  const parents = [...(zonesQuery.data?.data ?? []), ...(shelvesQuery.data?.data ?? [])] as WarehouseLocation[];

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        warehouse_id: warehouse.id,
        type: form.type,
        code: form.code.trim(),
        name: form.name.trim() || undefined,
        parent_id: form.type === "bin" && form.parent_id ? Number(form.parent_id) : null,
        is_active: form.is_active,
      } as Partial<WarehouseLocation>;
      if (form.id) return warehouseApi.updateLocation(form.id, payload);
      return warehouseApi.createLocation(payload);
    },
    onSuccess: () => {
      toast.success(t("warehouse.locations.saved", "Location saved."));
      queryClient.invalidateQueries({ queryKey: ["warehouse", "locations"] });
      setOpen(false);
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      toast.error(error?.response?.data?.message ?? t("inventory.common.failed", "Failed to save location."));
    },
  });

  const openCreate = () => {
    setForm(emptyForm());
    setOpen(true);
  };
  const openEdit = (location: WarehouseLocation) => {
    setForm({
      id: location.id,
      type: location.type === "bin" ? "bin" : "zone",
      code: location.code ?? "",
      name: location.name ?? "",
      parent_id: location.parent_id ? String(location.parent_id) : "",
      is_active: location.is_active,
    });
    setOpen(true);
  };

  return (
    <div className="mx-2 my-2 rounded-r-md border-l-2 border-l-primary/60 bg-muted/5 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="font-semibold text-foreground/80">
          {t("warehouse.locations.zones_bins", "Zones and bins in")} <span className="font-bold text-foreground">{warehouse.name}</span>
        </h4>
        <Button type="button" size="sm" variant="outline" onClick={openCreate}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          {t("warehouse.locations.add", "Add zone or bin")}
        </Button>
      </div>
      {zonesQuery.isLoading || binsQuery.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />{t("warehouse.locations.loading", "Loading locations...")}</div>
      ) : rows.length === 0 ? (
        <p className="text-sm italic text-muted-foreground">{t("warehouse.locations.empty", "No zones or bins yet. Add one to place stock below the warehouse.")}</p>
      ) : (
        <div className="w-full max-w-2xl overflow-hidden rounded-md border border-border/40 bg-background shadow-sm">
          {rows.map((location) => (
            <div key={location.id} className="flex items-center justify-between border-b border-border/40 px-4 py-2.5 last:border-b-0">
              <div>
                <span className="text-sm font-semibold">{location.name || location.code}</span>
                <span className="ml-3 text-xs text-muted-foreground">{location.code}</span>
                <Badge variant="secondary" className="ml-3">{location.type}</Badge>
                {!location.is_active ? <Badge variant="outline" className="ml-2">{t("inventory.common.inactive", "inactive")}</Badge> : null}
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(location)} aria-label={t("inventory.common.edit", "Edit")}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? t("warehouse.locations.edit", "Edit location") : t("warehouse.locations.create", "Create zone or bin")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor={`loc-type-${warehouse.id}`}>{t("warehouse.locations.type", "Type")}</Label>
              <Select value={form.type} onValueChange={(value) => setForm((prev) => ({ ...prev, type: value === "bin" ? "bin" : "zone", parent_id: value === "zone" ? "" : prev.parent_id }))}>
                <SelectTrigger id={`loc-type-${warehouse.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="zone">{t("warehouse.locations.zone", "Zone")}</SelectItem>
                  <SelectItem value="bin">{t("warehouse.locations.bin", "Bin")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`loc-code-${warehouse.id}`}>{t("inventory.common.code", "Code")} <span className="text-destructive">*</span></Label>
              <Input id={`loc-code-${warehouse.id}`} value={form.code} required onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))} placeholder="ZN-A" />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`loc-name-${warehouse.id}`}>{t("inventory.common.name", "Name")}</Label>
              <Input id={`loc-name-${warehouse.id}`} value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} />
            </div>
            {form.type === "bin" ? (
              <div className="space-y-2">
                <Label htmlFor={`loc-parent-${warehouse.id}`}>{t("warehouse.locations.parent", "Parent zone or shelf")}</Label>
                <Select value={form.parent_id || "__none__"} onValueChange={(value) => setForm((prev) => ({ ...prev, parent_id: value === "__none__" ? "" : value }))}>
                  <SelectTrigger id={`loc-parent-${warehouse.id}`}><SelectValue placeholder={t("warehouse.locations.parent_placeholder", "Optional parent")} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t("warehouse.locations.no_parent", "No parent")}</SelectItem>
                    {parents.map((parent) => (
                      <SelectItem key={parent.id} value={String(parent.id)}>{parent.code}{parent.name ? ` — ${parent.name}` : ""} ({parent.type})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <Checkbox id={`loc-active-${warehouse.id}`} checked={form.is_active} onCheckedChange={(checked) => setForm((prev) => ({ ...prev, is_active: checked === true }))} />
              <Label htmlFor={`loc-active-${warehouse.id}`} className="cursor-pointer">{t("warehouse.locations.active", "Location is active")}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>{t("inventory.common.cancel", "Cancel")}</Button>
            <Button
              type="button"
              disabled={save.isPending}
              onClick={() => {
                if (!form.code.trim()) {
                  toast.error(t("warehouse.locations.code_required", "Location code is required."));
                  return;
                }
                save.mutate();
              }}
            >
              {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t("inventory.common.save", "Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
