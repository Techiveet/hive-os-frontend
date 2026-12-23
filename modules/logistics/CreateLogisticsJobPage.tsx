"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Save } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { apiError, LOAD_TYPES, LOAD_TYPE_LABELS, SERVICE_TYPES, SHIPMENT_DIRECTIONS, toUtcTimestamp } from "@/modules/logistics/constants";
import type { LogisticsOption, LogisticsReferences } from "@/modules/logistics/types";
import { useTranslation } from "@/store/use-translation";

const employeeLabel = (employee: LogisticsOption) => {
  const identifier = employee.employee_number ?? employee.code;
  const name = employee.primary_name ?? employee.name;
  return identifier ? `${identifier} — ${name}` : name;
};

const blankToNull = (value: FormDataEntryValue | null) => {
  const text = String(value ?? "").trim();
  return text || null;
};

export default function CreateLogisticsJobPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { hasAnyPermission, isLoaded } = usePermissions();
  const allowed = isLoaded && hasAnyPermission(["create_logistics_jobs", "manage_logistics"]);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [plannedDepartureAt, setPlannedDepartureAt] = React.useState("");
  const [plannedArrivalAt, setPlannedArrivalAt] = React.useState("");
  const [submittedForApproval, setSubmittedForApproval] = React.useState(false);

  const references = useQuery({
    queryKey: ["logistics", "references"],
    queryFn: () =>
      logisticsApi.references().then((response) => response.data.data as LogisticsReferences),
    enabled: allowed,
  });

  const createJob = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createJob(payload),
    onSuccess: (response) => {
      setError("");
      if (response.status === 202) {
        setSubmittedForApproval(true);
        setNotice(t("logistics.messages.awaiting_approval", "The job is waiting for workflow approval."));
        return;
      }

      const jobId = response.data?.data?.id;
      if (!jobId) {
        setError(t("logistics.errors.job_create_response", "The job was created, but its details could not be opened."));
        return;
      }
      router.push(`/dashboard/logistics/jobs/${jobId}`);
    },
    onError: (value: unknown) =>
      setError(apiError(value, t("logistics.errors.save", "The change could not be saved."))),
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");

    const data = new FormData(event.currentTarget);
    const originNodeId = String(data.get("origin_node_id") ?? "");
    const destinationNodeId = String(data.get("destination_node_id") ?? "");
    if (originNodeId === destinationNodeId) {
      setError(t("logistics.errors.route_same_node", "Origin and destination must be different."));
      return;
    }
    if (plannedArrivalAt && (!plannedDepartureAt || plannedArrivalAt < plannedDepartureAt)) {
      setError(t("logistics.errors.job_arrival_order", "Planned arrival must be on or after planned departure."));
      return;
    }

    const numberOrNull = (name: string) => {
      const value = blankToNull(data.get(name));
      return value === null ? null : Number(value);
    };

    createJob.mutate({
      sales_customer_id: Number(data.get("sales_customer_id")),
      responsible_employee_id: numberOrNull("responsible_employee_id"),
      salesperson_employee_id: numberOrNull("salesperson_employee_id"),
      origin_node_id: Number(originNodeId),
      destination_node_id: Number(destinationNodeId),
      primary_transport_mode_id: numberOrNull("primary_transport_mode_id"),
      incoterm_id: numberOrNull("incoterm_id"),
      service_category: blankToNull(data.get("service_category")),
      shipment_direction: blankToNull(data.get("shipment_direction")),
      load_type: blankToNull(data.get("load_type")),
      external_reference: blankToNull(data.get("external_reference")),
      planned_departure_at: toUtcTimestamp(plannedDepartureAt || null),
      planned_arrival_at: toUtcTimestamp(plannedArrivalAt || null),
      internal_notes: blankToNull(data.get("internal_notes")),
    });
  };

  if (!isLoaded) {
    return <p role="status">{t("logistics.loading", "Loading logistics operations…")}</p>;
  }
  if (!allowed) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("logistics.errors.permission_title", "Permission required")}</AlertTitle>
        <AlertDescription>{t("logistics.errors.create_forbidden", "You do not have permission to create forwarding jobs.")}</AlertDescription>
      </Alert>
    );
  }
  if (references.isLoading) {
    return <p role="status">{t("logistics.loading", "Loading logistics operations…")}</p>;
  }
  if (references.isError || !references.data) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("logistics.errors.load_title", "Unable to load logistics data")}</AlertTitle>
        <AlertDescription>{t("logistics.errors.references", "Customer and route reference data could not be loaded.")}</AlertDescription>
      </Alert>
    );
  }

  const refs = references.data;

  return (
    <main className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Button variant="link" asChild className="h-auto justify-start p-0">
          <Link href="/dashboard/logistics/jobs">
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            {t("logistics.actions.back_jobs", "Back to forwarding jobs")}
          </Link>
        </Button>
        <h1 className="text-3xl font-black tracking-tight">{t("logistics.create.title", "Create forwarding job")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("logistics.create.subtitle", "Start with the customer, responsibility, endpoints, and planned timing. A planned first leg is created when a mode is selected; add cargo and any further route legs after creation.")}
        </p>
      </header>

      {notice ? (
        <Alert aria-live="polite">
          <AlertTitle>{notice}</AlertTitle>
          <AlertDescription>{t("logistics.messages.awaiting_approval_detail", "You can return to forwarding jobs while the request is reviewed.")}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive" aria-live="polite">
          <AlertTitle>{t("logistics.errors.validation_title", "Please check the job details")}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={submit} className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.create.ownership", "Customer and owner")}</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="sales_customer_id">{t("logistics.fields.customer", "Customer")}</FieldLabel>
                <NativeSelect id="sales_customer_id" name="sales_customer_id" required>
                  <option value="">{t("common.select", "Select")}</option>
                  {refs.customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>{customer.name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="responsible_employee_id">{t("logistics.fields.responsible", "Responsible employee")}</FieldLabel>
                <NativeSelect id="responsible_employee_id" name="responsible_employee_id">
                  <option value="">{t("logistics.select.employee", "Unassigned")}</option>
                  {refs.employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>{employeeLabel(employee)}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="salesperson_employee_id">{t("logistics.fields.salesperson", "Salesperson")}</FieldLabel>
                <NativeSelect id="salesperson_employee_id" name="salesperson_employee_id">
                  <option value="">{t("logistics.select.employee", "Unassigned")}</option>
                  {refs.employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>{employeeLabel(employee)}</option>
                  ))}
                </NativeSelect>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.create.route", "Primary movement")}</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="origin_node_id">{t("logistics.fields.origin", "Origin")}</FieldLabel>
                <NativeSelect id="origin_node_id" name="origin_node_id" required>
                  <option value="">{t("common.select", "Select")}</option>
                  {refs.nodes.map((node) => (
                    <option key={node.id} value={node.id}>{node.code ? `${node.code} — ${node.name}` : node.name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="destination_node_id">{t("logistics.fields.destination", "Destination")}</FieldLabel>
                <NativeSelect id="destination_node_id" name="destination_node_id" required>
                  <option value="">{t("common.select", "Select")}</option>
                  {refs.nodes.map((node) => (
                    <option key={node.id} value={node.id}>{node.code ? `${node.code} — ${node.name}` : node.name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="primary_transport_mode_id">{t("logistics.fields.mode", "Mode")}</FieldLabel>
                <NativeSelect id="primary_transport_mode_id" name="primary_transport_mode_id">
                  <option value="">{t("logistics.optional.none", "Not set")}</option>
                  {refs.modes.map((mode) => (
                    <option key={mode.id} value={mode.id}>{mode.name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="incoterm_id">{t("logistics.fields.incoterm", "Incoterm")}</FieldLabel>
                <NativeSelect id="incoterm_id" name="incoterm_id">
                  <option value="">{t("logistics.optional.none", "Not set")}</option>
                  {refs.incoterms.map((incoterm) => (
                    <option key={incoterm.id} value={incoterm.id}>
                      {incoterm.code ? `${incoterm.code} — ${incoterm.name}` : incoterm.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="service_category">{t("logistics.fields.service", "Service category")}</FieldLabel>
                <NativeSelect id="service_category" name="service_category">
                  <option value="">{t("logistics.optional.none", "Not set")}</option>
                  {SERVICE_TYPES.map((service) => (
                    <option key={service} value={service}>
                      {t(`logistics.service_type.${service}`, service.replaceAll("_", " "))}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="shipment_direction">{t("logistics.fields.direction", "Direction")}</FieldLabel>
                <NativeSelect id="shipment_direction" name="shipment_direction">
                  <option value="">{t("logistics.optional.none", "Not set")}</option>
                  {SHIPMENT_DIRECTIONS.map((direction) => (
                    <option key={direction} value={direction}>
                      {t(`logistics.direction.${direction}`, direction.replaceAll("_", " "))}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="load_type">{t("logistics.fields.load_type", "Load type")}</FieldLabel>
                <NativeSelect id="load_type" name="load_type">
                  <option value="">{t("logistics.optional.none", "Not set")}</option>
                  {LOAD_TYPES.map((loadType) => (
                    <option key={loadType} value={loadType}>{LOAD_TYPE_LABELS[loadType]}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="external_reference">{t("logistics.fields.external_reference", "Customer / external reference")}</FieldLabel>
                <Input id="external_reference" name="external_reference" maxLength={120} />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("logistics.create.timing", "Timing and instructions")}</CardTitle>
            <CardDescription>{t("logistics.create.timing_description", "Planned dates are optional. Arrival cannot precede departure.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="planned_departure_at">{t("logistics.fields.planned_departure", "Planned departure")}</FieldLabel>
                <Input
                  id="planned_departure_at"
                  name="planned_departure_at"
                  type="datetime-local"
                  value={plannedDepartureAt}
                  max={plannedArrivalAt || undefined}
                  onChange={(event) => setPlannedDepartureAt(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="planned_arrival_at">{t("logistics.fields.planned_arrival", "Planned arrival")}</FieldLabel>
                <Input
                  id="planned_arrival_at"
                  name="planned_arrival_at"
                  type="datetime-local"
                  value={plannedArrivalAt}
                  min={plannedDepartureAt || undefined}
                  onChange={(event) => setPlannedArrivalAt(event.target.value)}
                />
              </Field>
              <Field className="md:col-span-2">
                <FieldLabel htmlFor="internal_notes">{t("logistics.fields.notes", "Internal notes")}</FieldLabel>
                <Textarea id="internal_notes" name="internal_notes" rows={4} maxLength={10000} />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" className="min-h-11" disabled={createJob.isPending || submittedForApproval}>
            {createJob.isPending ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden="true" />}
            {t("logistics.actions.create", "Create job")}
          </Button>
        </div>
      </form>
    </main>
  );
}
