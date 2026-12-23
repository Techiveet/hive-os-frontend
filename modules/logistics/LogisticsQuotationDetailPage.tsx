"use client";

import Link from "next/link";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CopyPlus, FileCheck2, Send, Ship, X } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/use-permissions";
import { logisticsApi } from "@/modules/logistics/api";
import type { FreightQuotation } from "@/modules/logistics/types";
import QuotationApprovalPanel from "@/modules/logistics/QuotationApprovalPanel";
import QuotationConversionPanel from "@/modules/logistics/QuotationConversionPanel";
import QuotationSharePanel from "@/modules/logistics/QuotationSharePanel";
import { useTranslation } from "@/store/use-translation";

type ActionName = "submit" | "send" | "accept" | "reject" | "convert" | "convert_split" | "revise" | "duplicate";

export default function LogisticsQuotationDetailPage({ quotationId }: { quotationId: string }) {
  const id = Number(quotationId); const { t } = useTranslation(); const cache = useQueryClient(); const { hasAnyPermission } = usePermissions();
  const [actionError, setActionError] = React.useState(""); const [decision, setDecision] = React.useState<"accept"|"reject"|null>(null);
  const quotationQueryKey = ["logistics", "quotation", id] as const;
  const query = useQuery({ queryKey: quotationQueryKey, queryFn: () => logisticsApi.quotation(id).then((response) => response.data.data as FreightQuotation), enabled: Number.isInteger(id) });
  const mutation = useMutation({
    mutationFn: ({ name, payload }: { name: ActionName; payload?: Record<string, unknown> }) => {
      const revisionId = query.data?.revision?.id;
      if (!revisionId && name !== "revise" && name !== "duplicate") throw new Error("missing revision");
      switch (name) {
        case "submit": return logisticsApi.submitQuotation(id, revisionId!);
        case "send": return logisticsApi.sendQuotation(id, revisionId!);
        case "accept": return logisticsApi.acceptQuotation(id, revisionId!, payload ?? {});
        case "reject": return logisticsApi.rejectQuotation(id, revisionId!, payload ?? {});
        case "convert": return logisticsApi.convertQuotation(id, revisionId!);
        case "convert_split": return logisticsApi.convertQuotation(id, revisionId!, true);
        case "revise": return logisticsApi.reviseQuotation(id);
        case "duplicate": return logisticsApi.duplicateQuotation(id);
      }
    },
    onSuccess: async (response, variables) => {
      await cache.invalidateQueries({ queryKey: quotationQueryKey });
      setDecision(null);
      const bookingId = response.data?.data?.id;
      if (variables.name === "duplicate" && bookingId) {
        await cache.invalidateQueries({ queryKey: ["logistics", "quotations"] });
        toast.success(t("logistics.quotations.duplicate_success", "A new quotation was created. The original is unchanged."));
        window.location.assign(`/dashboard/logistics/quotations/${bookingId}`);
        return;
      }
      if ((variables.name === "convert" || variables.name === "convert_split") && bookingId) {
        window.location.assign(`/dashboard/logistics/bookings/${bookingId}`);
        return;
      }
      toast.success(t(`logistics.quotations.${variables.name}_success`));
    },
    onError: async (value: { response?: { data?: { message?: string } } }, variables) => {
      const expectedStatus = variables.name === "accept" ? "accepted" : variables.name === "reject" ? "rejected" : null;
      if (expectedStatus) {
        await cache.invalidateQueries({ queryKey: quotationQueryKey });
        if (cache.getQueryData<FreightQuotation>(quotationQueryKey)?.revision?.status === expectedStatus) {
          setDecision(null);
          setActionError("");
          toast.success(t(`logistics.quotations.${variables.name}_success`));
          return;
        }
      }
      setActionError(value.response?.data?.message ?? t("logistics.errors.action"));
    },
  });
  if (query.isLoading) return <div role="status" className="flex items-center gap-2"><Spinner />{t("logistics.loading")}</div>;
  if (query.isError || !query.data?.revision) return <Alert variant="destructive"><AlertTitle>{t("logistics.errors.load_title")}</AlertTitle><AlertDescription>{t("logistics.errors.quotation")}</AlertDescription></Alert>;
  const quotation=query.data, revision=quotation.revision!, status=revision.status;
  const permissions={submit:hasAnyPermission(["submit_logistics_quotations","manage_logistics"]),send:hasAnyPermission(["send_logistics_quotations","manage_logistics"]),record:hasAnyPermission(["record_logistics_quotation_acceptance","manage_logistics"]),convert:hasAnyPermission(["create_logistics_bookings","manage_logistics"]),revise:hasAnyPermission(["update_logistics_quotations","manage_logistics"]),duplicate:hasAnyPermission(["create_logistics_quotations","update_logistics_quotations","manage_logistics"])};
  const act=(name:ActionName,payload?:Record<string,unknown>)=>{setActionError("");mutation.mutate({name,payload});};
  const formatDateTime=(value?:string|null)=>value?new Date(value).toLocaleString():"—";
  const formatTransit=(minutes?:number|null)=>minutes==null?"—":`${new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(minutes/1440)} ${t("logistics.quotations.days","days")}`;
  return <main className="flex flex-col gap-6"><header className="flex flex-wrap items-end justify-between gap-4"><div className="flex flex-col gap-2"><Button variant="link" asChild className="h-auto justify-start p-0"><Link href="/dashboard/logistics/quotations"><ArrowLeft data-icon="inline-start" aria-hidden="true" />{t("logistics.actions.back_quotations")}</Link></Button><div className="flex flex-wrap items-center gap-3"><h1 className="font-mono text-3xl font-black tracking-tight">{quotation.quotation_number}</h1><Badge variant={status==="accepted"?"default":"secondary"}>{t(`logistics.status.${status}`)}</Badge></div><p className="text-sm text-muted-foreground">{quotation.customer?.name} · {revision.origin_node?.name} → {revision.destination_node?.name} · {t("logistics.fields.revision")} {revision.revision}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link href={`/dashboard/logistics/quotations/${quotation.id}/print`}>{t("logistics.actions.print_quotation","Print / PDF")}</Link></Button>{permissions.revise&&["draft","approved","sent"].includes(status)?<Button asChild><Link href={`/dashboard/logistics/quotations/${quotation.id}/revise`}><CopyPlus data-icon="inline-start" aria-hidden="true"/>{t("logistics.actions.new_revision")}</Link></Button>:null}{permissions.duplicate?<Button variant="outline" onClick={()=>act("duplicate")} disabled={mutation.isPending}>{t("logistics.actions.duplicate_revision","Duplicate as-is")}</Button>:null}{permissions.submit&&status==="draft"?<Button onClick={()=>act("submit")} disabled={mutation.isPending}><FileCheck2 data-icon="inline-start" aria-hidden="true"/>{t("logistics.actions.submit_approval")}</Button>:null}{permissions.send&&status==="approved"?<Button onClick={()=>act("send")} disabled={mutation.isPending}><Send data-icon="inline-start" aria-hidden="true"/>{t("logistics.actions.mark_sent")}</Button>:null}{permissions.record&&status==="sent"?<><Button onClick={()=>setDecision("accept")}><Check data-icon="inline-start" aria-hidden="true"/>{t("logistics.actions.record_acceptance")}</Button><Button variant="outline" onClick={()=>setDecision("reject")}><X data-icon="inline-start" aria-hidden="true"/>{t("logistics.actions.record_rejection")}</Button></>:null}</div></header>
    {quotation.conversion?<Alert><AlertTitle>{t("logistics.quotations.converted","Converted")}</AlertTitle><AlertDescription>{quotation.conversion.job_id?<Link className="underline underline-offset-4" href={`/dashboard/logistics/jobs/${quotation.conversion.job_id}`}>{quotation.conversion.job_number}</Link>:null}{" · "}<Link className="underline underline-offset-4" href={`/dashboard/logistics/bookings/${quotation.conversion.booking_id}`}>{quotation.conversion.booking_number}</Link></AlertDescription></Alert>:null}
    {actionError?<Alert variant="destructive"><AlertTitle>{t("logistics.errors.action_title")}</AlertTitle><AlertDescription>{actionError}</AlertDescription></Alert>:null}
    {decision?<Card><CardHeader><CardTitle>{decision==="accept"?t("logistics.quotations.record_acceptance"):t("logistics.quotations.record_rejection")}</CardTitle><CardDescription>{t("logistics.quotations.decision_description")}</CardDescription></CardHeader><CardContent><form className="flex flex-col gap-4" onSubmit={(event)=>{event.preventDefault();const data=new FormData(event.currentTarget);act(decision,{quotation_option_id:decision==="accept"?Number(data.get("quotation_option_id")):null,acceptance_source:"staff_recorded",notes:data.get("notes")});}}><FieldGroup>{decision==="accept"?<Field><FieldLabel htmlFor="decision-option">{t("logistics.fields.accepted_option")}</FieldLabel><NativeSelect id="decision-option" name="quotation_option_id" required>{revision.options.map((option)=><option key={option.id} value={option.id}>{option.option_code} — {option.label}</option>)}</NativeSelect></Field>:null}<Field><FieldLabel htmlFor="decision-notes">{t("logistics.fields.notes")}</FieldLabel><Textarea id="decision-notes" name="notes" required={decision==="reject"}/></Field></FieldGroup><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setDecision(null)}>{t("common.cancel")}</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending?<Spinner data-icon="inline-start"/>:decision==="accept"?<Check data-icon="inline-start" aria-hidden="true"/>:<X data-icon="inline-start" aria-hidden="true"/>}{decision==="accept"?t("logistics.actions.confirm_acceptance"):t("logistics.actions.confirm_rejection")}</Button></div></form></CardContent></Card>:null}
    <Tabs defaultValue="overview"><TabsList className="w-full justify-start overflow-x-auto"><TabsTrigger value="overview">{t("logistics.detail.overview")}</TabsTrigger><TabsTrigger value="cargo">{t("logistics.detail.cargo")}</TabsTrigger><TabsTrigger value="route">{t("logistics.detail.route")}</TabsTrigger><TabsTrigger value="pricing">{t("logistics.quotations.pricing")}</TabsTrigger><TabsTrigger value="revisions">{t("logistics.quotations.revisions")}</TabsTrigger><TabsTrigger value="activity">{t("logistics.detail.activity")}</TabsTrigger></TabsList>
      <TabsContent value="overview" className="space-y-4">
        <Card>
          <CardHeader><CardTitle>{t("logistics.quotations.summary")}</CardTitle><CardDescription>{t("logistics.quotations.summary_description")}</CardDescription></CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.customer")}</dt><dd className="font-semibold">{quotation.customer?.name}</dd></div>
              {quotation.crm_link ? <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.quotations.crm_linked", "CRM opportunity")}</dt><dd className="font-semibold">{[quotation.crm_link.opportunity_number, quotation.crm_link.name].filter(Boolean).join(" · ")}{quotation.crm_link.account_name ? <span className="block text-xs font-normal text-muted-foreground">{quotation.crm_link.account_name}</span> : null}</dd></div> : null}
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.service")}</dt><dd className="font-semibold">{revision.service_type?t(`logistics.service_type.${revision.service_type}`,revision.service_type.replaceAll("_"," ")):t("logistics.service_type.all_services","All services")}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.mode","Mode")}</dt><dd className="font-semibold">{revision.requested_transport_mode?.name??"—"}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.incoterm","Incoterm")}</dt><dd className="font-semibold">{[revision.incoterm?.code,revision.incoterm?.name].filter(Boolean).join(" — ")||"—"}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.requested_departure","Requested departure")}</dt><dd className="font-semibold">{formatDateTime(revision.requested_departure_at)}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.transit_days","Transit time (days)")}</dt><dd className="font-semibold">{formatTransit(revision.estimated_transit_minutes)}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.valid_until")}</dt><dd className="font-semibold">{revision.valid_until}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.salesperson","Salesperson")}</dt><dd className="font-semibold">{revision.salesperson?`${revision.salesperson.employee_number} — ${revision.salesperson.primary_name}`:t("logistics.select.employee","Unassigned")}</dd></div>
              <div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.operations_owner","Operations owner")}</dt><dd className="font-semibold">{revision.operations_owner?`${revision.operations_owner.employee_number} — ${revision.operations_owner.primary_name}`:t("logistics.select.employee","Unassigned")}</dd></div>
              {revision.options.map((option)=><div key={option.id}><dt className="text-xs uppercase text-muted-foreground">{option.option_code} · {option.label}</dt><dd className="font-semibold">{revision.currency} {option.total_sell}</dd></div>)}
              {revision.margin_percentage!==undefined?<div><dt className="text-xs uppercase text-muted-foreground">{t("logistics.fields.margin")}</dt><dd className="font-semibold">{revision.margin_percentage??"—"}%</dd></div>:null}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("logistics.quotations.parties","Parties")}</CardTitle></CardHeader>
          <CardContent>
            {revision.parties.length?<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{revision.parties.map((party,index)=>{
              const role=String(party.role??"");
              const address=[party.address_snapshot?String(party.address_snapshot):"",party.country_code?String(party.country_code):""].filter(Boolean).join(", ");
              const contact=[party.contact_name,party.email,party.phone].filter(Boolean).join(" · ");
              return <li key={String(party.id??index)} className="rounded-lg border p-3">
                <p className="text-xs uppercase text-muted-foreground">{t(`logistics.party.${role}`,role.replaceAll("_"," "))}</p>
                <p className="font-semibold">{String(party.legal_name??"—")}</p>
                {address?<p className="mt-1 text-sm">{address}</p>:null}
                {contact?<p className="mt-1 text-sm text-muted-foreground">{contact}</p>:null}
              </li>;
            })}</ul>:<p className="text-sm text-muted-foreground">{t("logistics.empty.parties","No parties were provided.")}</p>}
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="cargo"><Card><CardHeader><CardTitle>{t("logistics.detail.cargo")}</CardTitle></CardHeader><CardContent><div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.quotations.cargo_caption")}</caption><TableHeader><TableRow><TableHead scope="col">{t("logistics.fields.description")}</TableHead><TableHead scope="col">{t("logistics.fields.quantity")}</TableHead><TableHead scope="col">{t("logistics.fields.package_type","Package type")}</TableHead><TableHead scope="col">{t("logistics.fields.weight")}</TableHead><TableHead scope="col">{t("logistics.fields.volume")}</TableHead><TableHead scope="col">{t("logistics.fields.dimensions","Dimensions (cm)")}</TableHead><TableHead scope="col">{t("logistics.fields.hs_code","HS code")}</TableHead><TableHead scope="col">{t("logistics.fields.declared_value","Declared value")}</TableHead><TableHead scope="col">{t("logistics.fields.handling","Handling")}</TableHead></TableRow></TableHeader><TableBody>{revision.cargo.map((item,index)=>{
        const dimensions=[item.length_cm,item.width_cm,item.height_cm].map((value)=>value==null||value===""?"—":String(value));
        const hasDimensions=dimensions.some((value)=>value!=="—");
        return <TableRow key={String(item.id??index)}><TableCell>{String(item.description??"—")}</TableCell><TableCell>{String(item.quantity??"—")}</TableCell><TableCell>{String(item.package_type??"—")}</TableCell><TableCell>{String(item.gross_weight??"—")}</TableCell><TableCell>{String(item.volume_cbm??"—")}</TableCell><TableCell>{hasDimensions?`${dimensions.join(" × ")} cm`:"—"}</TableCell><TableCell>{String(item.hs_code??"—")}</TableCell><TableCell>{item.declared_value?`${String(item.declared_value_currency??"")} ${String(item.declared_value)}`:"—"}</TableCell><TableCell>{[item.is_hazardous?t("logistics.cargo.hazardous","Hazardous"):null,item.is_temperature_controlled?t("logistics.cargo.temperature_controlled","Temperature-controlled"):null].filter(Boolean).join(", ")||"—"}</TableCell></TableRow>;
      })}</TableBody></Table></div></CardContent></Card></TabsContent>
      <TabsContent value="route"><div className="grid gap-4 lg:grid-cols-2">{revision.options.map((option)=><Card key={option.id}><CardHeader><CardTitle>{option.option_code} · {option.label}</CardTitle><CardDescription>{option.primary_transport_mode?.name??"—"} · {option.service_type??"—"}</CardDescription></CardHeader><CardContent><ol className="flex flex-col gap-0">{option.legs.map((leg,index)=><li key={leg.id} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3"><div className="flex flex-col items-center"><span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{leg.sequence}</span>{index<option.legs.length-1?<span className="h-10 w-px bg-border" aria-hidden="true"/>:null}</div><div><p className="font-semibold">{leg.origin_node?.name??leg.origin_node_id} → {leg.destination_node?.name??leg.destination_node_id}</p><p className="text-sm text-muted-foreground">{leg.transport_mode?.name??"—"}</p></div></li>)}</ol></CardContent></Card>)}</div></TabsContent>
      <TabsContent value="pricing"><div className="flex flex-col gap-4">{revision.options.map((option)=><Card key={option.id}><CardHeader><CardTitle>{option.option_code} · {option.label}</CardTitle><CardDescription>{revision.currency} {option.total_sell}{Number(option.total_tax)>0?` + ${t("logistics.fields.tax","Tax")} ${option.total_tax} = ${option.total_with_tax}`:""}{option.margin_percentage!==undefined?` · ${t("logistics.fields.margin")} ${option.margin_percentage??"—"}%`:""}</CardDescription></CardHeader><CardContent><div className="overflow-x-auto"><Table><caption className="sr-only">{t("logistics.quotations.lines_caption",undefined,{option:option.option_code})}</caption><TableHeader><TableRow><TableHead scope="col">{t("logistics.fields.charge_code")}</TableHead><TableHead scope="col">{t("logistics.fields.basis")}</TableHead><TableHead scope="col">{t("logistics.fields.quantity")}</TableHead>{option.lines.some((line)=>line.buy_amount!==undefined)?<TableHead scope="col">{t("logistics.fields.buy_amount")}</TableHead>:null}<TableHead scope="col">{t("logistics.fields.sell_amount")}</TableHead></TableRow></TableHeader><TableBody>{option.lines.map((line)=><TableRow key={line.id}><TableCell>{line.charge_code}{line.stage?<span className="ml-2 text-xs text-muted-foreground">({t(`logistics.rate_stage.${line.stage}`,line.stage)})</span>:null}<div className="text-xs text-muted-foreground">{line.description}{line.tax_rate?<span className="block">{t("logistics.fields.tax","Tax")} {Number(line.tax_rate)}% = {line.tax_amount}</span>:null}{line.source_currency?<span className="block">{t("logistics.quotations.converted_from","Converted from")} {line.source_currency} · {t("logistics.quotations.fx_rate","rate")} {Number(line.fx_rate)} ({line.fx_rate_date})</span>:null}{line.is_overridden?<div className="text-xs text-muted-foreground">{line.is_adjustment?t("logistics.quotations.adjustment","Price adjustment"):t("logistics.quotations.overridden","Price overridden")}{line.override_reason?` — ${line.override_reason}`:""}</div>:null}</div></TableCell><TableCell>{t(`logistics.rate_basis.${line.basis}`)}</TableCell><TableCell>{line.quantity}</TableCell>{line.buy_amount!==undefined?<TableCell>{line.currency} {line.buy_amount}</TableCell>:null}<TableCell>{line.currency} {line.sell_amount}</TableCell></TableRow>)}</TableBody></Table></div></CardContent></Card>)}{revision.inclusions||revision.exclusions||revision.free_time_terms?<Card><CardHeader><CardTitle>{t("logistics.quotations.content_title","What the price includes")}</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-3">{(["inclusions","exclusions","free_time_terms"] as const).map((field)=>revision[field]?<div key={field}><h3 className="mb-1 text-sm font-semibold">{field==="inclusions"?t("logistics.fields.inclusions","Inclusions"):field==="exclusions"?t("logistics.fields.exclusions","Exclusions"):t("logistics.fields.free_time_terms","Free time and demurrage terms")}</h3><ul className="list-disc pl-5 text-sm">{String(revision[field]).split("\n").map((item)=>item.trim()).filter(Boolean).map((item,position)=><li key={position}>{item}</li>)}</ul></div>:null)}</CardContent></Card>:null}</div></TabsContent>
      <TabsContent value="revisions"><Card><CardHeader><CardTitle>{t("logistics.quotations.revisions")}</CardTitle><CardDescription>{t("logistics.quotations.revisions_description")}</CardDescription></CardHeader><CardContent><ol className="flex flex-col gap-3">{quotation.revision_history?.map((item)=><li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><span>{t("logistics.fields.revision")} {item.revision} · {item.valid_until}</span><span className="flex items-center gap-2"><span>{item.currency} {item.total_sell}</span><Badge variant="secondary">{t(`logistics.status.${item.status}`)}</Badge></span></li>)}</ol></CardContent></Card></TabsContent>
      <TabsContent value="activity"><Card><CardHeader><CardTitle>{t("logistics.detail.activity")}</CardTitle></CardHeader><CardContent>{quotation.activity?.length?<ol className="flex flex-col gap-3">{quotation.activity.map((item)=><li key={item.id} className="border-l-2 border-primary pl-4"><p className="font-medium">{item.description}</p><time dateTime={item.created_at} className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString()}</time></li>)}</ol>:<p className="text-sm text-muted-foreground">{t("logistics.empty.activity")}</p>}</CardContent></Card></TabsContent>
    </Tabs><QuotationApprovalPanel quotationId={quotation.id} revisionId={revision.id} revisionStatus={status} submittedById={revision.submitted_by_id ?? null} canApprove={hasAnyPermission(["approve_logistics_quotations","manage_logistics"])} /><QuotationConversionPanel quotationId={quotation.id} revisionId={revision.id} revisionStatus={status} converted={Boolean(quotation.conversion)} canConvert={permissions.convert} /><QuotationSharePanel quotationId={quotation.id} revisionId={revision.id} revisionStatus={status} canSend={permissions.send} /></main>;
}
