"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import { RecordPicker } from "@/modules/logistics/RecordPicker";
import { useTranslation } from "@/store/use-translation";

type Row = Record<string, any>;

function useSetupAction(queryRoot: string) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const done = async (message: string) => {
    setError("");
    setNotice(message);
    await cache.invalidateQueries({ queryKey: ["logistics", queryRoot] });
    await cache.invalidateQueries({ queryKey: ["logistics", "run8"] });
  };
  const fail = (value: unknown) => {
    setNotice("");
    const response = (value as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } }).response?.data;
    setError(response?.message ?? t("logistics.setup.save_failed"));
  };
  const feedback = (
    <div aria-live="polite" className="space-y-2">
      {notice ? <Alert><AlertDescription>{notice}</AlertDescription></Alert> : null}
      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
    </div>
  );
  return { done, fail, feedback };
}

const text = (data: FormData, key: string) => (String(data.get(key) ?? "").trim() === "" ? null : String(data.get(key)).trim());

const CREDENTIAL_NAME = /^[A-Za-z][A-Za-z0-9_]{0,59}$/;
const COMMON_CREDENTIAL_NAMES = ["webhook_secret", "api_key", "api_secret", "client_id", "client_secret", "access_token", "refresh_token", "username", "password"];

/**
 * Add or rotate the secrets of one existing connection. Values are write-only: they are typed here, sent once and
 * never read back, so only credential names are ever shown. They are kept out of the query cache (no useMutation)
 * and out of the offline retry queue, and the inputs are emptied as soon as the request ends.
 */
function ConnectionCredentials({ connection, onSaved, onClose }: { connection: Row; onSaved: () => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation();
  const [rows, setRows] = React.useState<{ key: string; value: string }[]>([{ key: "", value: "" }]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const stored: string[] = Array.isArray(connection.credential_keys) ? connection.credential_keys : [];
  const id = `int-cred-${connection.id}`;
  const change = (index: number, patch: Partial<{ key: string; value: string }>) => {
    setSaved(false);
    setRows((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };
  const replace = (name: string) => {
    setSaved(false);
    setRows((current) => {
      if (current.some((item) => item.key.trim() === name)) return current;
      const free = current.findIndex((item) => item.key.trim() === "" && item.value === "");
      return free >= 0 ? current.map((item, i) => (i === free ? { ...item, key: name } : item)) : [...current, { key: name, value: "" }];
    });
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const entries = rows.map((item) => ({ key: item.key.trim(), value: item.value })).filter((item) => item.key !== "" || item.value !== "");
    if (entries.length === 0) return setError(t("logistics.setup.credentials_need_one"));
    if (entries.some((item) => !CREDENTIAL_NAME.test(item.key))) return setError(t("logistics.setup.credentials_bad_name"));
    if (entries.some((item) => item.value.trim() === "")) return setError(t("logistics.setup.credentials_needs_value"));
    if (new Set(entries.map((item) => item.key)).size !== entries.length) return setError(t("logistics.setup.credentials_duplicate"));
    setPending(true);
    setError("");
    setSaved(false);
    try {
      await logisticsApi.rotateIntegrationCredentials(connection.id, { credentials: Object.fromEntries(entries.map((item) => [item.key, item.value])) });
    } catch (failure) {
      // Only fixed texts and the server's validation message are shown; the request body is never echoed.
      const response = (failure as { response?: { status?: number; data?: { errors?: { credentials?: string[] } } } }).response;
      setError(
        response?.status === 403 ? t("logistics.setup.credentials_forbidden")
          : response?.status === 404 ? t("logistics.setup.credentials_not_found")
            : response?.status === 422 && response.data?.errors?.credentials?.[0] ? response.data.errors.credentials[0]
              : t("logistics.setup.credentials_failed"),
      );
      setPending(false);
      return;
    }
    setRows([{ key: "", value: "" }]);
    setPending(false);
    setSaved(true);
    await onSaved();
  };

  return (
    <form aria-labelledby={`${id}-title`} autoComplete="off" className="mt-3 space-y-3 rounded-xl border bg-muted/30 p-4" onSubmit={submit}>
      <h4 id={`${id}-title`} className="font-semibold">{t("logistics.setup.credentials_manage")} · {connection.name}</h4>
      <Alert><AlertDescription>{t("logistics.setup.credentials_security_note")}</AlertDescription></Alert>
      <div className="space-y-1 text-xs">
        <p className="font-medium">{t("logistics.setup.credentials_stored")}</p>
        {stored.length ? (
          <div className="flex flex-wrap gap-2">
            {stored.map((name) => <Button key={name} type="button" size="sm" variant="outline" onClick={() => replace(name)}>{t("logistics.setup.credentials_rotate")} {name}</Button>)}
          </div>
        ) : <p className="text-muted-foreground">{t("logistics.setup.credentials_none_stored")}</p>}
      </div>
      <datalist id={`${id}-names`}>{COMMON_CREDENTIAL_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
      <div className="space-y-2">
        {rows.map((row, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input aria-label={t("logistics.setup.credential_name")} placeholder={t("logistics.setup.credential_name")} list={`${id}-names`} maxLength={60} autoComplete="off" spellCheck={false} autoCapitalize="off" value={row.key} onChange={(event) => change(index, { key: event.target.value })} />
            <Input aria-label={t("logistics.setup.credential_value")} placeholder={t("logistics.setup.credential_value")} type="password" maxLength={4096} autoComplete="new-password" spellCheck={false} value={row.value} onChange={(event) => change(index, { value: event.target.value })} />
            <Button type="button" variant="outline" size="sm" onClick={() => setRows((current) => (current.length === 1 ? [{ key: "", value: "" }] : current.filter((_, i) => i !== index)))}>{t("logistics.customs.remove_line")}</Button>
            {stored.includes(row.key.trim()) ? <p className="text-xs text-muted-foreground sm:col-span-3">{t("logistics.setup.credentials_replaces")}</p> : null}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setRows((current) => [...current, { key: "", value: "" }])}>{t("logistics.setup.add_credential")}</Button>
      </div>
      <div aria-live="polite" className="space-y-2">
        {saved ? <Alert><AlertDescription>{t("logistics.setup.credentials_saved")}</AlertDescription></Alert> : null}
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>{t("logistics.setup.credentials_cancel")}</Button>
        <Button type="submit" disabled={pending}>{t("logistics.setup.credentials_save")}</Button>
      </div>
    </form>
  );
}

/** Create a connection, keep its secrets write-only, and map the carrier's references to jobs. */
export function IntegrationSetup() {
  const { t } = useTranslation();
  const action = useSetupAction("integrations");
  const cache = useQueryClient();
  const { hasAnyPermission, isLoaded } = usePermissions();
  const canManageCredentials = isLoaded && hasAnyPermission(["manage_logistics_integrations", "manage_logistics"]);
  const [credentialsFor, setCredentialsFor] = React.useState<number | null>(null);
  const [providerId, setProviderId] = React.useState("");
  const [connectionId, setConnectionId] = React.useState("");
  const [credentialRows, setCredentialRows] = React.useState<{ key: string; value: string }[]>([{ key: "", value: "" }]);
  const providers = useQuery({
    queryKey: ["logistics", "integration-providers"],
    queryFn: () => logisticsApi.integrationProviders().then((response) => (response.data.data ?? []) as Row[]),
  });
  const connections = useQuery({
    queryKey: ["logistics", "integrations", "list"],
    queryFn: () => logisticsApi.integrations().then((response) => (response.data.data?.data ?? response.data.data ?? []) as Row[]),
  });
  const references = useQuery({
    queryKey: ["logistics", "integrations", "references", connectionId],
    queryFn: () => logisticsApi.integrationReferences(connectionId).then((response) => (response.data.data?.data ?? []) as Row[]),
    enabled: Boolean(connectionId),
  });
  const provider = (providers.data ?? []).find((item) => String(item.id) === providerId);
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createIntegration(payload),
    onSuccess: () => { setCredentialRows([{ key: "", value: "" }]); return action.done(t("logistics.setup.connection_created")); },
    onError: action.fail,
  });
  const toggle = useMutation({
    mutationFn: (row: Row) => logisticsApi.updateIntegration(row.id, { enabled: !row.enabled }),
    onSuccess: () => action.done(t("logistics.setup.connection_updated")),
    onError: action.fail,
  });
  const map = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.mapIntegrationReference(connectionId, payload),
    onSuccess: (response) => action.done(`${t("logistics.setup.reference_mapped")} ${t("logistics.setup.events_replayed")}: ${response.data.replayed_events ?? 0}`),
    onError: action.fail,
  });
  const unmap = useMutation({
    mutationFn: (id: number) => logisticsApi.unmapIntegrationReference(connectionId, id),
    onSuccess: () => action.done(t("logistics.setup.reference_removed")),
    onError: action.fail,
  });

  return (
    <section aria-labelledby="integration-setup" className="space-y-6 rounded-2xl border bg-card p-5">
      <h2 id="integration-setup" className="text-xl font-bold">{t("logistics.setup.integrations_title")}</h2>
      {action.feedback}
      <form
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const credentials = Object.fromEntries(credentialRows.filter((row) => row.key.trim() !== "").map((row) => [row.key.trim(), row.value]));
          create.mutate({
            integration_provider_id: Number(providerId), name: data.get("name"), environment: data.get("environment"),
            enabled_capabilities: data.getAll("capabilities"), enabled: true,
            ...(Object.keys(credentials).length ? { credentials } : {}),
          });
        }}
      >
        <Field>
          <FieldLabel htmlFor="int-provider">{t("logistics.setup.provider")}</FieldLabel>
          <NativeSelect id="int-provider" required value={providerId} onChange={(event) => setProviderId(event.target.value)}>
            <option value="">{t("common.select")}</option>
            {(providers.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}
          </NativeSelect>
        </Field>
        <Field><FieldLabel htmlFor="int-name">{t("logistics.fields.name")}</FieldLabel><Input id="int-name" name="name" required maxLength={160} /></Field>
        <Field>
          <FieldLabel htmlFor="int-env">{t("logistics.setup.environment")}</FieldLabel>
          <NativeSelect id="int-env" name="environment" defaultValue="sandbox">
            {["sandbox", "test", "production"].map((value) => <option key={value} value={value}>{t(`logistics.setup.env_${value}`)}</option>)}
          </NativeSelect>
        </Field>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t("logistics.setup.capabilities")}</legend>
          {(provider?.capabilities ?? []).map((capability: string) => (
            <label key={capability} className="flex items-center gap-2 text-sm"><input type="checkbox" name="capabilities" value={capability} defaultChecked />{capability.replaceAll("_", " ")}</label>
          ))}
          {!provider ? <p className="text-xs text-muted-foreground">{t("logistics.setup.pick_provider")}</p> : null}
        </fieldset>
        <fieldset className="space-y-2 md:col-span-2 xl:col-span-4">
          <legend className="text-sm font-medium">{t("logistics.setup.credentials")}</legend>
          <p className="text-xs text-muted-foreground">{t("logistics.setup.credentials_hint")}</p>
          {credentialRows.map((row, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input aria-label={t("logistics.setup.credential_name")} placeholder={t("logistics.setup.credential_name")} value={row.key} onChange={(event) => setCredentialRows(credentialRows.map((item, i) => (i === index ? { ...item, key: event.target.value } : item)))} />
              <Input aria-label={t("logistics.setup.credential_value")} placeholder={t("logistics.setup.credential_value")} type="password" autoComplete="off" value={row.value} onChange={(event) => setCredentialRows(credentialRows.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)))} />
              <Button type="button" variant="outline" size="sm" onClick={() => setCredentialRows(credentialRows.filter((_, i) => i !== index) || [])}>{t("logistics.customs.remove_line")}</Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setCredentialRows([...credentialRows, { key: "", value: "" }])}>{t("logistics.setup.add_credential")}</Button>
        </fieldset>
        <Button type="submit" className="min-h-11 md:col-span-2 xl:col-span-4 md:justify-self-end" disabled={create.isPending || !providerId}>{t("logistics.setup.create_connection")}</Button>
      </form>

      <div className="space-y-2">
        <h3 className="font-bold">{t("logistics.setup.connections")}</h3>
        {(connections.data ?? []).map((row) => (
          <div key={row.id} className="rounded-xl border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>{row.name}</strong> · {row.environment}
                <span className="block text-xs text-muted-foreground">
                  {row.credentials_configured
                    ? `${t("logistics.setup.credentials_stored")}: ${(row.credential_keys ?? []).join(", ")}${row.credentials_updated_at ? ` · ${t("logistics.setup.credentials_last_updated")}: ${new Date(row.credentials_updated_at).toLocaleString()}` : ""}`
                    : t("logistics.setup.credentials_none_stored")}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Badge variant={row.enabled ? "default" : "outline"}>{row.enabled ? t("logistics.free_time_rules.active") : t("logistics.free_time_rules.inactive")}</Badge>
                {canManageCredentials ? (
                  <Button type="button" size="sm" variant="outline" aria-expanded={credentialsFor === row.id} aria-label={`${t("logistics.setup.credentials_manage")} · ${row.name}`} onClick={() => setCredentialsFor(credentialsFor === row.id ? null : row.id)}>{t("logistics.setup.credentials_manage")}</Button>
                ) : null}
                <Button type="button" size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(row)}>{row.enabled ? t("logistics.free_time_rules.deactivate") : t("logistics.free_time_rules.activate")}</Button>
              </span>
            </div>
            {canManageCredentials && credentialsFor === row.id ? (
              <ConnectionCredentials
                key={row.id}
                connection={row}
                onClose={() => setCredentialsFor(null)}
                onSaved={async () => {
                  await cache.invalidateQueries({ queryKey: ["logistics", "integrations"] });
                  await cache.invalidateQueries({ queryKey: ["logistics", "run8"] });
                }}
              />
            ) : null}
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <h3 className="font-bold">{t("logistics.setup.references_title")}</h3>
        <p className="text-sm text-muted-foreground">{t("logistics.setup.references_hint")}</p>
        <Field className="max-w-sm">
          <FieldLabel htmlFor="int-ref-connection">{t("logistics.setup.connection")}</FieldLabel>
          <NativeSelect id="int-ref-connection" value={connectionId} onChange={(event) => setConnectionId(event.target.value)}>
            <option value="">{t("common.select")}</option>
            {(connections.data ?? []).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </NativeSelect>
        </Field>
        {connectionId ? (
          <>
            <form
              className="grid gap-3 md:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const data = new FormData(form);
                map.mutate({ forwarding_job_id: Number(data.get("forwarding_job_id")), reference_type: data.get("reference_type"), external_reference: data.get("external_reference") }, { onSuccess: () => form.reset() });
              }}
            >
              <Field><FieldLabel htmlFor="int-ref-job">{t("logistics.fields.job")}</FieldLabel><RecordPicker id="int-ref-job" name="forwarding_job_id" type="jobs" required /></Field>
              <Field>
                <FieldLabel htmlFor="int-ref-type">{t("logistics.setup.reference_type")}</FieldLabel>
                <NativeSelect id="int-ref-type" name="reference_type" defaultValue="booking">
                  {["shipment", "booking", "bill_of_lading", "container", "air_waybill"].map((value) => <option key={value} value={value}>{t(`logistics.setup.ref_${value}`)}</option>)}
                </NativeSelect>
              </Field>
              <Field><FieldLabel htmlFor="int-ref-value">{t("logistics.setup.external_reference")}</FieldLabel><Input id="int-ref-value" name="external_reference" required maxLength={190} /></Field>
              <Button type="submit" className="min-h-11 self-end" disabled={map.isPending}>{t("logistics.setup.map_reference")}</Button>
            </form>
            <ul className="divide-y rounded-xl border text-sm">
              {(references.data ?? []).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-2 p-3">
                  <span><strong>{row.external_reference}</strong> · {t(`logistics.setup.ref_${row.reference_type}`, row.reference_type)} → #{row.local_id}</span>
                  <Button type="button" size="sm" variant="outline" disabled={unmap.isPending} onClick={() => unmap.mutate(row.id)}>{t("logistics.customs.remove_line")}</Button>
                </li>
              ))}
              {references.isSuccess && (references.data ?? []).length === 0 ? <li className="p-3 text-muted-foreground">{t("logistics.setup.no_references")}</li> : null}
            </ul>
          </>
        ) : null}
      </div>
    </section>
  );
}

/** SLA policies: who they apply to, the targets, and the hours during which the clock runs. */
export function SlaSetup() {
  const { t } = useTranslation();
  const action = useSetupAction("sla");
  const [targets, setTargets] = React.useState<{ code: string; minutes: string }[]>([{ code: "delivery", minutes: "" }]);
  const [policyId, setPolicyId] = React.useState("");
  const [useHours, setUseHours] = React.useState(false);
  const policies = useQuery({
    queryKey: ["logistics", "sla", "policies"],
    queryFn: () => logisticsApi.sla().then((response) => (response.data.data?.policies?.data ?? []) as Row[]),
  });
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createSlaPolicy(payload),
    onSuccess: (response) => { setPolicyId(String(response.data.data?.id ?? "")); return action.done(t("logistics.setup.policy_created")); },
    onError: action.fail,
  });
  const publish = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.publishSlaPolicy(policyId, payload),
    onSuccess: () => action.done(t("logistics.setup.policy_published")),
    onError: action.fail,
  });
  const toggle = useMutation({
    mutationFn: (row: Row) => logisticsApi.updateSlaPolicy(row.id, { status: row.status === "active" ? "inactive" : "active" }),
    onSuccess: () => action.done(t("logistics.setup.policy_updated")),
    onError: action.fail,
  });

  return (
    <section aria-labelledby="sla-setup" className="space-y-6 rounded-2xl border bg-card p-5">
      <h2 id="sla-setup" className="text-xl font-bold">{t("logistics.setup.sla_title")}</h2>
      {action.feedback}
      <form
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          create.mutate({
            name: data.get("name"), priority: Number(data.get("priority") || 100), service_category: text(data, "service_category"),
            sales_customer_id: text(data, "sales_customer_id") ? Number(text(data, "sales_customer_id")) : null,
            supplier_id: text(data, "supplier_id") ? Number(text(data, "supplier_id")) : null,
            origin_node_id: text(data, "origin_node_id") ? Number(text(data, "origin_node_id")) : null,
            destination_node_id: text(data, "destination_node_id") ? Number(text(data, "destination_node_id")) : null,
          });
        }}
      >
        <Field><FieldLabel htmlFor="sla-name">{t("logistics.fields.name")}</FieldLabel><Input id="sla-name" name="name" required maxLength={160} /></Field>
        <Field><FieldLabel htmlFor="sla-priority">{t("logistics.setup.priority")}</FieldLabel><Input id="sla-priority" name="priority" type="number" min={0} max={10000} defaultValue={100} /></Field>
        <Field><FieldLabel htmlFor="sla-customer">{t("logistics.fields.customer")}</FieldLabel><RecordPicker id="sla-customer" name="sales_customer_id" type="customers" emptyLabel={t("logistics.setup.any")} /></Field>
        <Field><FieldLabel htmlFor="sla-supplier">{t("logistics.setup.carrier")}</FieldLabel><RecordPicker id="sla-supplier" name="supplier_id" type="suppliers" emptyLabel={t("logistics.setup.any")} /></Field>
        <Field><FieldLabel htmlFor="sla-origin">{t("logistics.setup.origin")}</FieldLabel><RecordPicker id="sla-origin" name="origin_node_id" type="nodes" emptyLabel={t("logistics.setup.any")} /></Field>
        <Field><FieldLabel htmlFor="sla-destination">{t("logistics.setup.destination")}</FieldLabel><RecordPicker id="sla-destination" name="destination_node_id" type="nodes" emptyLabel={t("logistics.setup.any")} /></Field>
        <Field><FieldLabel htmlFor="sla-category">{t("logistics.setup.service_category")}</FieldLabel><Input id="sla-category" name="service_category" maxLength={60} /></Field>
        <Button type="submit" className="min-h-11 self-end" disabled={create.isPending}>{t("logistics.setup.create_policy")}</Button>
      </form>

      <form
        className="space-y-3 rounded-xl border p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          publish.mutate({
            targets: targets.filter((row) => row.code.trim() !== "").map((row) => ({ code: row.code.trim(), minutes: Number(row.minutes) })),
            ...(useHours ? { business_hours: { timezone: data.get("timezone"), days: data.getAll("days").map(Number), start: data.get("start"), end: data.get("end") } } : {}),
          });
        }}
      >
        <h3 className="font-bold">{t("logistics.setup.publish_title")}</h3>
        <Field className="max-w-sm">
          <FieldLabel htmlFor="sla-policy">{t("logistics.setup.policy")}</FieldLabel>
          <NativeSelect id="sla-policy" required value={policyId} onChange={(event) => setPolicyId(event.target.value)}>
            <option value="">{t("common.select")}</option>
            {(policies.data ?? []).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </NativeSelect>
        </Field>
        {targets.map((row, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input aria-label={t("logistics.setup.target_code")} placeholder={t("logistics.setup.target_code")} required value={row.code} onChange={(event) => setTargets(targets.map((item, i) => (i === index ? { ...item, code: event.target.value } : item)))} />
            <Input aria-label={t("logistics.setup.target_minutes")} placeholder={t("logistics.setup.target_minutes")} type="number" min={1} required value={row.minutes} onChange={(event) => setTargets(targets.map((item, i) => (i === index ? { ...item, minutes: event.target.value } : item)))} />
            <Button type="button" variant="outline" size="sm" disabled={targets.length === 1} onClick={() => setTargets(targets.filter((_, i) => i !== index))}>{t("logistics.customs.remove_line")}</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setTargets([...targets, { code: "", minutes: "" }])}>{t("logistics.setup.add_target")}</Button>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={useHours} onChange={(event) => setUseHours(event.target.checked)} />{t("logistics.setup.business_hours")}</label>
        {useHours ? (
          <div className="grid gap-3 md:grid-cols-4">
            <Field><FieldLabel htmlFor="sla-tz">{t("logistics.setup.timezone")}</FieldLabel><Input id="sla-tz" name="timezone" required defaultValue="Africa/Addis_Ababa" /></Field>
            <Field><FieldLabel htmlFor="sla-start">{t("logistics.setup.opens")}</FieldLabel><Input id="sla-start" name="start" type="time" required defaultValue="08:00" /></Field>
            <Field><FieldLabel htmlFor="sla-end">{t("logistics.setup.closes")}</FieldLabel><Input id="sla-end" name="end" type="time" required defaultValue="17:00" /></Field>
            <fieldset className="flex flex-wrap gap-2 text-sm">
              <legend className="text-sm font-medium">{t("logistics.setup.days")}</legend>
              {[1, 2, 3, 4, 5, 6, 7].map((day) => <label key={day} className="flex items-center gap-1"><input type="checkbox" name="days" value={day} defaultChecked={day <= 5} />{t(`logistics.setup.day_${day}`)}</label>)}
            </fieldset>
          </div>
        ) : <p className="text-xs text-muted-foreground">{t("logistics.setup.business_hours_hint")}</p>}
        <Button type="submit" className="min-h-11" disabled={publish.isPending || !policyId}>{t("logistics.setup.publish")}</Button>
      </form>

      <ul className="divide-y rounded-xl border text-sm">
        {(policies.data ?? []).map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <span><strong>{row.name}</strong> · {t("logistics.setup.priority")} {row.priority} · v{row.current_version ?? 0}</span>
            <span className="flex items-center gap-2">
              <Badge variant={row.status === "active" ? "default" : "outline"}>{row.status === "active" ? t("logistics.free_time_rules.active") : t("logistics.free_time_rules.inactive")}</Badge>
              <Button type="button" size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(row)}>{row.status === "active" ? t("logistics.free_time_rules.deactivate") : t("logistics.free_time_rules.activate")}</Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const CATEGORIES = ["delayed_departure", "delayed_arrival", "rolled_booking", "missed_connection", "customs_hold", "missing_document", "cargo_damage", "lost_cargo", "temperature_excursion", "free_time_risk", "detention_risk", "demurrage_risk", "warehouse_delay", "delivery_failure", "other"];

/** Automation rules: who they match, how long an exception may sit, and what happens to it. */
export function AutomationSetup() {
  const { t } = useTranslation();
  const action = useSetupAction("automation");
  const rules = useQuery({
    queryKey: ["logistics", "automation", "rules"],
    queryFn: () => logisticsApi.automationRules().then((response) => (response.data.data?.data ?? []) as Row[]),
  });
  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => logisticsApi.createAutomationRule(payload),
    onSuccess: () => action.done(t("logistics.setup.rule_created")),
    onError: action.fail,
  });
  const toggle = useMutation({
    mutationFn: (row: Row) => logisticsApi.updateAutomationRule(row.id, { enabled: !row.enabled }),
    onSuccess: () => action.done(t("logistics.setup.rule_updated")),
    onError: action.fail,
  });
  const describe = (row: Row) => {
    const c = (row.conditions ?? {}) as Row;
    const parts: string[] = [];
    if (c.severity?.length) parts.push(`${t("logistics.exceptions.severity")}: ${c.severity.join(", ")}`);
    if (c.category?.length) parts.push(`${t("logistics.exceptions.category")}: ${c.category.length}`);
    if (c.owner_missing) parts.push(t("logistics.setup.cond_owner_missing"));
    if (c.overdue) parts.push(t("logistics.setup.cond_overdue"));
    if (c.open_for_minutes) parts.push(`${t("logistics.setup.cond_open_for")} ${c.open_for_minutes} min`);
    return `${parts.join(" · ") || "—"} → ${((row.actions ?? []) as Row[]).map((a) => t(`logistics.setup.action_${a.type}`, a.type)).join(", ")}`;
  };

  return (
    <section aria-labelledby="automation-setup" className="space-y-6 rounded-2xl border bg-card p-5">
      <h2 id="automation-setup" className="text-xl font-bold">{t("logistics.setup.automation_title")}</h2>
      {action.feedback}
      <form
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const employee = text(data, "employee_id") ? Number(text(data, "employee_id")) : null;
          const actions = (data.getAll("action_types") as string[]).map((type) => ({ type, ...(employee ? { employee_id: employee } : {}) }));
          create.mutate(
            {
              name: data.get("name"), event_type: "exception_attention", enabled: true,
              conditions: {
                severity: data.getAll("severity"), category: data.getAll("category"),
                owner_missing: data.get("owner_missing") === "on", overdue: data.get("overdue") === "on",
                ...(text(data, "open_for_minutes") ? { open_for_minutes: Number(text(data, "open_for_minutes")) } : {}),
              },
              actions,
            },
            { onSuccess: () => form.reset() },
          );
        }}
      >
        <Field className="xl:col-span-2"><FieldLabel htmlFor="rule-name">{t("logistics.fields.name")}</FieldLabel><Input id="rule-name" name="name" required maxLength={160} /></Field>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t("logistics.exceptions.severity")}</legend>
          {["critical", "high", "medium", "low"].map((value) => <label key={value} className="flex items-center gap-2 text-sm"><input type="checkbox" name="severity" value={value} />{t(`logistics.severity.${value}`, value)}</label>)}
        </fieldset>
        <Field>
          <FieldLabel htmlFor="rule-category">{t("logistics.exceptions.category")}</FieldLabel>
          <select id="rule-category" name="category" multiple className="h-28 w-full rounded-md border bg-background p-2 text-sm">
            {CATEGORIES.map((value) => <option key={value} value={value}>{t(`logistics.exception_labels.${value}`, value.replaceAll("_", " "))}</option>)}
          </select>
        </Field>
        <Field><FieldLabel htmlFor="rule-open">{t("logistics.setup.cond_open_for")} (min)</FieldLabel><Input id="rule-open" name="open_for_minutes" type="number" min={1} /></Field>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="owner_missing" />{t("logistics.setup.cond_owner_missing")}</label>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="overdue" />{t("logistics.setup.cond_overdue")}</label>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">{t("logistics.setup.actions")}</legend>
          {["assign_employee", "escalate", "notify"].map((value) => <label key={value} className="flex items-center gap-2 text-sm"><input type="checkbox" name="action_types" value={value} />{t(`logistics.setup.action_${value}`)}</label>)}
        </fieldset>
        <Field><FieldLabel htmlFor="rule-employee">{t("logistics.setup.target_employee")}</FieldLabel><RecordPicker id="rule-employee" name="employee_id" type="employees" emptyLabel={t("logistics.setup.none")} /></Field>
        <Button type="submit" className="min-h-11 self-end" disabled={create.isPending}>{t("logistics.setup.create_rule")}</Button>
      </form>
      <ul className="divide-y rounded-xl border text-sm">
        {(rules.data ?? []).map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <span><strong>{row.name}</strong><br /><span className="text-xs text-muted-foreground">{describe(row)}</span></span>
            <span className="flex items-center gap-2">
              <Badge variant={row.enabled ? "default" : "outline"}>{row.enabled ? t("logistics.free_time_rules.active") : t("logistics.free_time_rules.inactive")}</Badge>
              <Button type="button" size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(row)}>{row.enabled ? t("logistics.free_time_rules.deactivate") : t("logistics.free_time_rules.activate")}</Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** On-time delivery by customer and lane, and how long each kind of exception takes to resolve. */
export function AnalyticsExtras({ data, onRange }: { data: Row; onRange: (range: { from: string; to: string }) => void }) {
  const { t } = useTranslation();
  const otd = data.on_time_delivery as Row | undefined;
  const resolution = data.exception_resolution as Row | undefined;
  const percent = (value: number | null) => (value === null || value === undefined ? "—" : `${value}%`);
  const list = (rows: Row[] | undefined) => (
    <ul className="divide-y rounded-xl border text-sm">
      {(rows ?? []).map((row) => (
        <li key={row.label} className="flex justify-between gap-2 p-3"><span>{row.label}</span><span className="font-semibold">{percent(row.percent)} <span className="font-normal text-muted-foreground">({row.on_time}/{row.total})</span></span></li>
      ))}
      {(rows ?? []).length === 0 ? <li className="p-3 text-muted-foreground">{t("logistics.run8.empty", "No records are available yet.")}</li> : null}
    </ul>
  );
  return (
    <section aria-labelledby="analytics-extras" className="space-y-5">
      <h2 id="analytics-extras" className="text-xl font-bold">{t("logistics.setup.otd_title")}</h2>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          onRange({ from: String(form.get("from") ?? ""), to: String(form.get("to") ?? "") });
        }}
      >
        <Field><FieldLabel htmlFor="otd-from">{t("logistics.setup.range_from")}</FieldLabel><Input id="otd-from" name="from" type="date" defaultValue={otd?.from} /></Field>
        <Field><FieldLabel htmlFor="otd-to">{t("logistics.setup.range_to")}</FieldLabel><Input id="otd-to" name="to" type="date" defaultValue={otd?.to} /></Field>
        <Button type="submit" className="min-h-11 self-end" variant="outline">{t("logistics.setup.apply_range")}</Button>
      </form>
      <p className="text-3xl font-black">{percent(otd?.overall?.percent)} <span className="text-base font-normal text-muted-foreground">{t("logistics.setup.otd_overall")} ({otd?.overall?.on_time ?? 0}/{otd?.overall?.total ?? 0})</span></p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div><h3 className="mb-2 font-bold">{t("logistics.setup.otd_customers")}</h3>{list(otd?.by_customer)}</div>
        <div><h3 className="mb-2 font-bold">{t("logistics.setup.otd_lanes")}</h3>{list(otd?.by_lane)}</div>
      </div>
      <div>
        <h3 className="mb-2 font-bold">{t("logistics.setup.resolution_title")}</h3>
        <p className="mb-2 text-sm text-muted-foreground">{resolution?.resolved ?? 0} {t("logistics.setup.resolved_count")} · {t("logistics.setup.average")} {resolution?.average_hours ?? "—"} h</p>
        <ul className="divide-y rounded-xl border text-sm">
          {((resolution?.by_category ?? []) as Row[]).map((row) => (
            <li key={row.category} className="flex justify-between gap-2 p-3"><span>{t(`logistics.exception_labels.${row.category}`, String(row.category).replaceAll("_", " "))}</span><span className="font-semibold">{row.average_hours} h <span className="font-normal text-muted-foreground">({row.resolved})</span></span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
