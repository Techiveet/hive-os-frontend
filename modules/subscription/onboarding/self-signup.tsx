"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getAppOrigin } from "@/lib/runtime-context";
import { getErrorMessage } from "@/lib/errors";
import { formatMoney, roundMoney } from "@/lib/money";
import { sanitizeTenantSlug } from "@/lib/tenant-availability";
import { cn } from "@/lib/utils";
import { startPublicSubscriptionCheckout } from "@/modules/subscription/api";
import { BusinessFields, businessErrors, useWorkspaceAddress } from "./business-step";
import { businessTypeFromLink, createRequestId, type PublicCatalog } from "./catalog";
import { CheckRow, ChoiceList, FieldError, MoreOptions, PasswordField, TextField } from "./fields";
import { MainButton, OnboardingShell, StepHeading } from "./onboarding-shell";
import { OrderStatus } from "./order-status";
import { availablePlans, isLocalPhone, localPhone, RECOMMENDED_PLAN } from "./plans";
import { EMAIL, suitsBusiness } from "./suggested-modules";
import { readCheckoutReturn, useSignupOrder } from "./use-signup-order";
import { focusFirstError, useSteps } from "./use-steps";
import { useSay } from "./use-say";

const STEPS = ["business", "account", "plan", "done"] as const;
const LOCKED = ["done"] as const;
const RETYPE_PASSWORD = "Enter your password again to continue.";
const DRAFT_KEY = "hive.signup.draft";

/** Answers kept in this tab, so coming back from the payment page does not mean starting over. Never the password. */
type Draft = {
  name: string;
  address: string | null;
  businessType: string;
  fullName: string;
  email: string;
  plan: string;
  modules: string[];
  templateId: number | null;
  cycle: "monthly" | "yearly";
};

function readDraft(): Partial<Draft> {
  try {
    return (JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? "null") as Partial<Draft> | null) ?? {};
  } catch {
    return {};
  }
}

const etb = (amount: number) => formatMoney(roundMoney(amount), { decimals: roundMoney(amount) % 1 === 0 ? 0 : 2 });

/** Sign-up with a plan and, when the plan costs money, a payment. */
export function SelfSignup({ catalog }: { catalog: PublicCatalog }) {
  const say = useSay();
  const { step, setStep, go, headingRef } = useSteps(STEPS, LOCKED);
  const formRef = React.useRef<HTMLFormElement>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);
  const requestIdRef = React.useRef<string | null>(null);
  const openedRef = React.useRef(false);

  const [name, setName] = React.useState("");
  const [businessType, setBusinessType] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [wantedPlan, setWantedPlan] = React.useState(RECOMMENDED_PLAN);
  const [wantedModules, setWantedModules] = React.useState<string[]>([]);
  const [wantedTemplateId, setWantedTemplateId] = React.useState<number | null>(null);
  const [cycle, setCycle] = React.useState<"monthly" | "yearly">("monthly");
  const [payLater, setPayLater] = React.useState(false);
  const [coupon, setCoupon] = React.useState("");
  const [wantedChannel, setChannel] = React.useState<"gateway" | "direct_transfer">("gateway");
  const [phone, setPhone] = React.useState("");
  const [wantedMethod, setMethod] = React.useState("");
  const [bankAccountId, setBankAccountId] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [showErrors, setShowErrors] = React.useState(false);
  // In English, and translated when shown: the visitor's language can load later.
  const [problems, setProblems] = React.useState<string[]>([]);
  const [leaving, setLeaving] = React.useState(false);

  const address = useWorkspaceAddress(name);
  const { setTyped } = address;
  const { provider, directTransfer, policy } = catalog;
  const orders = useSignupOrder({ watching: step === "done", settlesLate: provider.code === "arifpay" });
  const { followReturn, forgetReturn, setToken } = orders;

  // ── Opening the page: the link, an earlier draft, or a return from payment ──
  React.useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;

    const link = new URLSearchParams(window.location.search);
    const draft = readDraft();
    setName(draft.name ?? "");
    setTyped(sanitizeTenantSlug(link.get("slug") ?? "") || draft.address || "");
    setBusinessType(businessTypeFromLink(catalog.businessTypes) || draft.businessType || "");
    setFullName(draft.fullName ?? "");
    setEmail(draft.email ?? "");
    setWantedPlan(link.get("plan")?.trim().toLowerCase() || draft.plan || RECOMMENDED_PLAN);
    setWantedModules(draft.modules ?? []);
    setWantedTemplateId(draft.templateId ?? null);
    setCycle(draft.cycle ?? "monthly");

    const { linkToken, cancelled, saved } = readCheckoutReturn();
    if (linkToken) {
      followReturn(linkToken);
      setStep("done");
    } else if (cancelled) {
      forgetReturn();
      setProblems(["Payment was cancelled. Nothing was charged.", RETYPE_PASSWORD]);
      setStep(draft.name && draft.businessType ? "account" : "business");
    } else if (saved) {
      followReturn(saved.token, saved.graceEndsAt);
      setStep("done");
    }
    if (linkToken || cancelled) window.history.replaceState(null, "", window.location.pathname);
  }, [catalog.businessTypes, followReturn, forgetReturn, setStep, setTyped]);

  React.useEffect(() => {
    if (!openedRef.current || step === "done") return;
    const draft: Draft = {
      name, address: address.typed, businessType, fullName, email,
      plan: wantedPlan, modules: wantedModules, templateId: wantedTemplateId, cycle,
    };
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch { /* Private windows can refuse storage. */ }
  }, [address.typed, businessType, cycle, email, fullName, name, step, wantedModules, wantedPlan, wantedTemplateId]);

  const opened = orders.order?.status === "provisioned";
  React.useEffect(() => {
    if (!opened) return;
    try {
      window.sessionStorage.removeItem(DRAFT_KEY);
    } catch { /* Private windows can refuse storage. */ }
  }, [opened]);

  // ── The choice, limited to what is on offer ──
  const plans = React.useMemo(() => availablePlans(catalog), [catalog]);
  const plan = plans.find((option) => option.key === wantedPlan) ?? plans[0];
  const included = new Set(catalog.planDefaults[plan?.key ?? ""] ?? []);
  const extras = catalog.modules.filter((module) => suitsBusiness(module, businessType) && !included.has(module.slug));
  const templates = catalog.templates.filter((template) => template.business_types.includes(businessType));
  const template = templates.find((option) => option.id === wantedTemplateId) ?? null;
  const modules = Array.from(new Set([
    ...wantedModules.filter((slug) => catalog.modules.some((module) => module.slug === slug && suitsBusiness(module, businessType))),
    ...(template?.required_module ? [template.required_module] : []),
  ]));
  const paidModules = catalog.modules.filter((module) => modules.includes(module.slug) && !included.has(module.slug));

  const discount = Number(policy?.yearly_discount_percent ?? 0);
  const cycleFactor = cycle === "yearly" ? 12 * (1 - discount / 100) : 1;
  const extrasPrice = paidModules.reduce((sum, module) => sum + Number(module.monthly_price_etb ?? 0), 0);
  // A paid website is charged once, so the billing cycle never multiplies it.
  const templatePrice = Number(template?.price_etb ?? 0);
  const total = roundMoney(((plan?.monthlyPrice ?? 0) + extrasPrice) * cycleFactor + templatePrice);
  const canPayLater = Boolean(policy?.hybrid_enabled && plan && policy.hybrid_enabled_plans?.includes(plan.key));
  const paysLater = payLater && canPayLater;
  const paysNow = !paysLater && total > 0;

  const gatewayWorks = provider.configured;
  const channel = !directTransfer.enabled ? "gateway" : gatewayWorks ? wantedChannel : "direct_transfer";
  const byGateway = paysNow && channel === "gateway";
  const byTransfer = paysNow && channel === "direct_transfer";
  const cannotPay = byGateway && !gatewayWorks;
  const method = provider.methods.find((option) => option.code === wantedMethod)?.code ?? provider.methods[0]?.code ?? "";

  const businessProblems = businessErrors(say, name, businessType);
  const accountProblems = {
    name: fullName.trim().length < 2 ? say("Enter your name.") : undefined,
    email: EMAIL.test(email.trim()) ? undefined : say("Enter an email address, for example name@company.com."),
    password: password.length < 8 ? say("Use at least 8 characters.") : undefined,
  };
  const paymentProblems = {
    phone: byGateway && provider.needsPhone && !isLocalPhone(phone) ? say("Enter the 9 digits after +251, starting with 9.") : undefined,
    account: byTransfer && !directTransfer.accounts.some((account) => account.id === bankAccountId) ? say("Choose the account you paid into.") : undefined,
    reference: byTransfer && reference.trim().length < 4 ? say("Enter the transaction number from your receipt.") : undefined,
  };

  const reportProblem = (message: string) => {
    setProblems([message]);
    requestAnimationFrame(() => errorRef.current?.focus());
  };

  const checkout = useMutation({
    mutationFn: startPublicSubscriptionCheckout,
    onSuccess: (response) => {
      const order = response?.data?.order;
      const paymentPage = order?.provider_checkout_url || response?.data?.checkout_url;
      if (order?.public_token) setToken(order.public_token);
      if (order?.client_request_id) requestIdRef.current = order.client_request_id;

      if (paymentPage) {
        setLeaving(true);
        window.location.assign(paymentPage);
      } else {
        go("done");
      }
    },
    onError: (error) => reportProblem(getErrorMessage(error)),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const stopAt = (where: "business" | "account" | "plan") => {
      setShowErrors(true);
      if (step !== where) setStep(where);
      focusFirstError(formRef.current);
    };
    const advance = (next: "account" | "plan") => {
      setShowErrors(false);
      setProblems([]);
      go(next);
    };

    if (businessProblems.name || businessProblems.type || address.status !== "available") return stopAt("business");
    if (step === "business") return advance("account");
    if (Object.values(accountProblems).some(Boolean)) return stopAt("account");
    if (step === "account") return advance("plan");
    if (!plan || cannotPay) return;
    if (Object.values(paymentProblems).some(Boolean)) return stopAt("plan");

    setProblems([]);
    forgetReturn();
    setToken(null);
    checkout.mutate({
      client_request_id: requestIdRef.current ??= createRequestId(),
      id: address.slug,
      name: name.trim(),
      plan: plan.key,
      business_type: businessType,
      landing_template_id: template?.id ?? null,
      domain: address.host,
      admin_name: fullName.trim(),
      admin_email: email.trim(),
      admin_password: password,
      billing_mode: paysLater ? "hybrid" : "standard",
      billing_cycle: cycle,
      coupon_code: paysLater ? undefined : coupon.trim() || undefined,
      billing_phone: byGateway && isLocalPhone(phone) ? `251${phone}` : undefined,
      checkout_channel: byTransfer ? "direct_transfer" : "gateway",
      payment_method: byGateway ? method || undefined : undefined,
      manual_bank_account_id: byTransfer ? bankAccountId : undefined,
      manual_transaction_reference: byTransfer ? reference.trim() : undefined,
      selected_modules: modules,
      success_url_base: getAppOrigin(),
      cancel_url_base: getAppOrigin(),
    });
  };

  const tryAgain = (message = "") => {
    forgetReturn();
    setToken(null);
    requestIdRef.current = null;
    setReference("");
    checkout.reset();
    // After a trip to the payment page the password is gone and must be typed again.
    setProblems([message, password ? "" : RETYPE_PASSWORD].filter(Boolean));
    setStep(password ? "plan" : name && businessType ? "account" : "business");
  };

  const perCycle = cycle === "yearly" ? say("/year") : say("/month");
  const price = (monthly: number) => (monthly > 0 ? `${etb(monthly * cycleFactor)}${perCycle}` : say("Free"));
  const alert = (
    <div ref={errorRef} tabIndex={-1} role="alert" className="outline-none">
      {problems.length ? <div className="mb-6"><FieldError>{problems.map((text) => say(text)).join(" ")}</FieldError></div> : null}
    </div>
  );

  return (
    <OnboardingShell businessType={businessType} name={name} address={address.host}>
      {step === "done" ? (
        <OrderStatus
          headingRef={headingRef}
          order={orders.order}
          waitingForOrder={Boolean(orders.token) && !orders.order}
          settling={orders.settling}
          email={email.trim()}
          host={address.host}
          onRetry={tryAgain}
        />
      ) : (
        <form ref={formRef} onSubmit={submit} noValidate>
          {step === "business" ? (
            <>
              <StepHeading
                headingRef={headingRef}
                step={1}
                total={3}
                title={say("Create your workspace")}
                lede={say("Start with your business. It takes about two minutes.")}
              />
              {alert}
              <BusinessFields
                name={name}
                onName={setName}
                type={businessType}
                onType={setBusinessType}
                options={catalog.businessTypes}
                address={address}
                errors={businessProblems}
                showErrors={showErrors}
              />
              <MainButton type="submit" className="mt-10">{say("Continue")}</MainButton>
            </>
          ) : null}

          {step === "account" ? (
            <>
              <StepHeading
                headingRef={headingRef}
                step={2}
                total={3}
                onBack={() => setStep("business")}
                title={say("Your account")}
                lede={say("You sign in with this email and manage the workspace.")}
              />
              {alert}
              <div className="space-y-6">
                <TextField id="full-name" label={say("Your full name")} value={fullName} onChange={setFullName} autoComplete="name" maxLength={120} error={showErrors ? accountProblems.name : undefined} />
                <TextField id="email" type="email" label={say("Email")} value={email} onChange={setEmail} autoComplete="email" maxLength={255} error={showErrors ? accountProblems.email : undefined} />
                <PasswordField id="password" label={say("Password")} value={password} onChange={setPassword} autoComplete="new-password" hint={say("At least 8 characters")} error={showErrors ? accountProblems.password : undefined} />
              </div>
              <MainButton type="submit" className="mt-10">{say("Continue")}</MainButton>
            </>
          ) : null}

          {step === "plan" ? (
            <>
              <StepHeading
                headingRef={headingRef}
                step={3}
                total={3}
                onBack={() => setStep("account")}
                title={say("Choose a plan")}
                lede={say("You can change it later.")}
              />
              {alert}
              {!plan ? <p role="alert">{say("No plan is available right now.")}</p> : (
                <div className="space-y-8">
                  <div className="space-y-4">
                    <fieldset>
                      <legend className="sr-only">{say("Pay every")}</legend>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                        {(["monthly", "yearly"] as const).map((option) => (
                          <label
                            key={option}
                            className={cn(
                              "flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-x-2 rounded-lg px-2 text-center font-medium",
                              "has-focus-visible:outline-2 has-focus-visible:outline-ring",
                              cycle === option ? "bg-background shadow-sm" : "text-muted-foreground",
                            )}
                          >
                            <input type="radio" name="cycle" checked={cycle === option} onChange={() => setCycle(option)} className="absolute size-px opacity-0" />
                            {option === "monthly" ? say("Monthly") : say("Yearly")}
                            {option === "yearly" && discount > 0 ? <span className="text-sm text-primary">{say("save {percent}%", { percent: discount })}</span> : null}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <ChoiceList
                      name="plan"
                      legend={say("Plan")}
                      hideLegend
                      value={plan.key}
                      onChange={setWantedPlan}
                      choices={plans.map((option) => ({
                        value: option.key,
                        label: (
                          <>
                            {option.name}
                            {option.recommended ? <span className="ml-2 text-sm font-normal text-primary">{say("Recommended")}</span> : null}
                          </>
                        ),
                        detail: `${say(option.tagline)} ${say("{size} storage", { size: option.storage })}`,
                        aside: <span className="font-medium whitespace-nowrap">{price(option.monthlyPrice)}</span>,
                      }))}
                    />
                  </div>

                  <MoreOptions title={say("Add extras")} detail={say("Extra features, a ready-made website, a coupon")}>
                    {extras.length ? (
                      <fieldset>
                        <legend className="text-base font-medium">{say("Extra features")}</legend>
                        <div className="mt-1 max-h-96 divide-y divide-border/30 overflow-y-auto pr-2">
                          {extras.map((module) => (
                            <CheckRow
                              key={module.slug}
                              label={say(module.name)}
                              checked={modules.includes(module.slug)}
                              disabled={template?.required_module === module.slug}
                              onChange={(checked) => setWantedModules((current) => checked
                                ? [...current, module.slug]
                                : current.filter((slug) => slug !== module.slug))}
                              aside={price(Number(module.monthly_price_etb ?? 0))}
                            />
                          ))}
                        </div>
                      </fieldset>
                    ) : null}
                    {templates.length ? (
                      <ChoiceList
                        name="website"
                        legend={say("Website")}
                        value={String(template?.id ?? "")}
                        onChange={(value) => setWantedTemplateId(value ? Number(value) : null)}
                        choices={[
                          { value: "", label: say("Choose later") },
                          ...templates.map((option) => ({
                            value: String(option.id),
                            label: option.name,
                            detail: (
                              <Link href={option.preview_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-primary underline underline-offset-4">
                                {say("Preview")}<ExternalLink className="size-3.5" aria-hidden="true" />
                              </Link>
                            ),
                            aside: Number(option.price_etb ?? 0) > 0
                              ? <span className="text-sm">{etb(Number(option.price_etb))} {say("once")}</span>
                              : <span className="text-sm text-muted-foreground">{say("Included")}</span>,
                          })),
                        ]}
                      />
                    ) : null}
                    {!paysLater ? (
                      <TextField id="coupon" label={say("Coupon code")} value={coupon} onChange={(value) => setCoupon(value.toUpperCase())} autoComplete="off" maxLength={64} hint={say("Checked when you finish.")} />
                    ) : null}
                  </MoreOptions>

                  {canPayLater ? (
                    <ChoiceList
                      name="pay-when"
                      legend={say("When do you want to pay?")}
                      value={paysLater ? "later" : "now"}
                      onChange={(value) => setPayLater(value === "later")}
                      choices={[
                        { value: "now", label: say("Now"), detail: say("Your workspace opens right after payment.") },
                        { value: "later", label: say("After I sign in"), detail: policy?.hybrid_signup_notice },
                      ]}
                    />
                  ) : null}

                  {cannotPay ? (
                    <div role="alert" className="space-y-3">
                      <FieldError>{say("Online payment is not available right now. Contact us to finish signing up.")}</FieldError>
                      <Button asChild variant="outline"><Link href="/request-demo">{say("Contact us")}</Link></Button>
                    </div>
                  ) : null}

                  {paysNow && directTransfer.enabled && gatewayWorks ? (
                    <ChoiceList
                      name="channel"
                      legend={say("How do you want to pay?")}
                      value={channel}
                      onChange={(value) => setChannel(value as typeof channel)}
                      columns
                      choices={[
                        { value: "gateway", label: say("Pay online"), detail: say("Confirmed automatically.") },
                        { value: "direct_transfer", label: say("Bank transfer"), detail: say("We check the transfer, then open your workspace.") },
                      ]}
                    />
                  ) : null}

                  {byGateway && gatewayWorks ? (
                    <div className="space-y-6">
                      {provider.methods.length > 1 ? (
                        <ChoiceList name="method" legend={say("Pay with")} value={method} onChange={setMethod} columns choices={provider.methods.map((option) => ({ value: option.code, label: option.label }))} />
                      ) : null}
                      <TextField
                        id="billing-phone"
                        type="tel"
                        inputMode="numeric"
                        label={say("Payment phone")}
                        optional={!provider.needsPhone}
                        prefix="+251"
                        className="pl-16"
                        value={phone}
                        onChange={(value) => setPhone(localPhone(value))}
                        autoComplete="tel-national"
                        hint={provider.methods.length || !provider.label
                          ? say("The phone you pay with, for example 911 234 567.")
                          : say("You choose your bank, wallet or card on the {provider} page.", { provider: provider.label })}
                        error={showErrors ? paymentProblems.phone : undefined}
                      />
                    </div>
                  ) : null}

                  {byTransfer ? (
                    <div className="space-y-6">
                      {directTransfer.instructions ? <p className="leading-relaxed">{directTransfer.instructions}</p> : null}
                      <ChoiceList
                        name="bank-account"
                        legend={say("Transfer to")}
                        value={bankAccountId}
                        onChange={setBankAccountId}
                        error={showErrors ? paymentProblems.account : undefined}
                        choices={directTransfer.accounts.map((account) => ({
                          value: account.id,
                          label: account.label || account.bank_name,
                          detail: (
                            <>
                              <span className="block text-base text-foreground select-all">{say("Account {number}", { number: account.account_number ?? "" })}</span>
                              <span className="block">{[account.bank_name, account.account_name].filter(Boolean).join(", ")}</span>
                              {account.branch ? <span className="block">{say("Branch: {branch}", { branch: account.branch })}</span> : null}
                              {account.notes ? <span className="block">{account.notes}</span> : null}
                            </>
                          ),
                        }))}
                      />
                      <TextField
                        id="transfer-reference"
                        label={say("Transfer reference")}
                        value={reference}
                        onChange={setReference}
                        autoComplete="off"
                        hint={say("The transaction number on your receipt.")}
                        error={showErrors ? paymentProblems.reference : undefined}
                      />
                    </div>
                  ) : null}

                  <div className="border-t border-border/50 pt-5">
                    {paysLater ? (
                      <p>{say("Nothing to pay today. You see the amount after you sign in.")}</p>
                    ) : (
                      <dl className="space-y-2">
                        {extrasPrice > 0 || templatePrice > 0 ? (
                          <>
                            <SumRow label={plan.name} value={price(plan.monthlyPrice)} />
                            {extrasPrice > 0 ? <SumRow label={`${say("Extras")} (${paidModules.length})`} value={price(extrasPrice)} /> : null}
                            {templatePrice > 0 ? <SumRow label={say("Website")} value={`${etb(templatePrice)} ${say("once")}`} /> : null}
                          </>
                        ) : null}
                        <div className="flex items-baseline justify-between gap-4">
                          <dt className="font-medium">{say("Total today")}</dt>
                          <dd className="font-space text-3xl font-semibold tracking-tight">{total > 0 ? etb(total) : say("Free")}</dd>
                        </div>
                        {coupon.trim() ? <p className="text-right text-sm text-muted-foreground">{say("Before any coupon.")}</p> : null}
                      </dl>
                    )}
                    <MainButton type="submit" disabled={cannotPay} busy={checkout.isPending || leaving} busyLabel={say("Working…")} className="mt-6">
                      {byTransfer ? say("Send transfer reference") : byGateway ? say("Continue to payment") : say("Create workspace")}
                    </MainButton>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </form>
      )}
    </OnboardingShell>
  );
}

function SumRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-muted-foreground">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
