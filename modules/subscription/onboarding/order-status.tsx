"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isHostUnderRootDomain } from "@/lib/runtime-context";
import { cn } from "@/lib/utils";
import { StepHeading } from "./onboarding-shell";
import { useSay } from "./use-say";

export type SignupOrder = {
  id: string;
  public_token?: string;
  client_request_id?: string;
  provider_checkout_url?: string | null;
  scope?: string;
  status: string;
  total_amount_etb: number;
  tenant_id?: string;
  tenant_domain?: string | null;
  admin_email?: string | null;
  provisioned_at?: string | null;
  manual_payment_reference?: string | null;
  manual_review_notes?: string | null;
};

function signInUrl(host: string) {
  // The host can come from the order. Only ever send people to a workspace
  // of this platform.
  if (!host || !isHostUnderRootDomain(host)) return "/sign-in";

  const port = host.endsWith(".localhost") && window.location.port ? `:${window.location.port}` : "";
  return `${window.location.protocol}//${host}${port}/sign-in`;
}

/** What happens after checkout, from payment to an open workspace. */
export function OrderStatus({ headingRef, order, waitingForOrder, settling, email, host, onRetry }: {
  headingRef: React.Ref<HTMLHeadingElement>;
  order?: SignupOrder;
  waitingForOrder: boolean;
  /** The payment provider sent the visitor back before it settled the payment. */
  settling: boolean;
  email: string;
  host: string;
  /** The reason, in English. */
  onRetry: (reason?: string) => void;
}) {
  const say = useSay();
  const workspaceHost = order?.tenant_domain || host;
  const reader = email || order?.admin_email || "";
  const button = "h-14 w-full rounded-xl text-base font-semibold";
  const show = (tone: "busy" | "good" | "bad", title: string, detail: React.ReactNode, action?: React.ReactNode) => (
    <div role={tone === "bad" ? "alert" : "status"}>
      <span className={cn(
        "mb-6 flex size-14 items-center justify-center rounded-full",
        tone === "good" && "bg-primary text-primary-foreground",
        tone === "busy" && "bg-primary/12 text-primary",
        tone === "bad" && "bg-destructive/12 text-destructive",
      )}>
        {tone === "good" ? <Check className="size-7" aria-hidden="true" /> : null}
        {tone === "busy" ? <Loader2 className="size-7 animate-spin" aria-hidden="true" /> : null}
        {tone === "bad" ? <AlertCircle className="size-7" aria-hidden="true" /> : null}
      </span>
      <StepHeading headingRef={headingRef} title={title} lede={detail} />
      {action}
    </div>
  );
  const open = (
    <div className="space-y-3">
      <p className="text-lg font-medium wrap-anywhere">{workspaceHost}</p>
      <Button asChild className={button}><a href={signInUrl(workspaceHost)}>{say("Open my workspace")}</a></Button>
      <Button asChild variant="ghost" className="h-12 w-full text-base"><Link href="/">{say("Back to home")}</Link></Button>
    </div>
  );

  if (waitingForOrder) {
    return show("busy", say("Checking your payment"), say("This takes a few seconds. Keep this page open."));
  }

  if (order?.scope === "hybrid_activation" && order.provisioned_at && order.status !== "provisioned") {
    return show("good", say("Your workspace is ready"), say("Sign in to see the amount and pay. The rest of the workspace opens after that."), open);
  }

  // No order to follow means the workspace opened at once.
  if (!order || order.status === "provisioned") {
    return show("good", say("Your workspace is ready"), reader
      ? say("Sign in with {email} and the password you chose.", { email: reader })
      : say("Sign in with the email and password you chose."), open);
  }

  if (order.status === "provisioning" || (order.status === "paid" && order.scope !== "hybrid_activation")) {
    return show("busy", say("Setting up your workspace"), [
      order.total_amount_etb > 0 ? say("Payment received.") : "",
      say("This usually takes a few minutes. Keep this page open, or wait for our email."),
    ].filter(Boolean).join(" "));
  }

  if (order.status === "provisioning_failed") {
    return show("bad", say("Setup stopped"), [
      order.total_amount_etb > 0 ? say("Your payment is safe.") : "",
      say("Our team has been told and will finish it. If you contact us, give this number: {id}.", { id: order.id }),
    ].filter(Boolean).join(" "));
  }

  if (order.status === "pending_manual_review") {
    return show("busy", say("We are checking your transfer"),
      say("We open your workspace as soon as it matches, and email {email}.", { email: reader }),
      order.manual_payment_reference
        ? <p className="wrap-anywhere">{say("Reference: {reference}", { reference: order.manual_payment_reference })}</p>
        : null);
  }

  if (order.status === "manual_payment_rejected") {
    return show("bad", say("The transfer did not match"), say("Check the number on your receipt and send it again."), (
      <div className="space-y-5">
        {order.manual_review_notes ? <p>{say("Note: {note}", { note: order.manual_review_notes })}</p> : null}
        <Button className={button} onClick={() => onRetry("The transfer reference did not match. Check your receipt and send it again.")}>
          {say("Send again")}
        </Button>
      </div>
    ));
  }

  if (!settling && (order.status === "failed" || order.status === "cancelled")) {
    return show("bad",
      order.status === "cancelled" ? say("Payment cancelled") : say("Payment did not go through"),
      say("You can try again."),
      <Button className={button} onClick={() => onRetry()}>{say("Try again")}</Button>);
  }

  return show("busy", say("Checking your payment"), say("Your workspace opens by itself once the payment is confirmed."));
}
