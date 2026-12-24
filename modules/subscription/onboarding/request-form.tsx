"use client";

import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { submitDemoRequest } from "@/modules/subscription/api";
import { BusinessFields, businessErrors, useWorkspaceAddress } from "./business-step";
import { businessTypeFromLink, createRequestId, type PublicCatalog } from "./catalog";
import { FieldError, MoreOptions, TextField } from "./fields";
import { MainButton, OnboardingShell, StepHeading } from "./onboarding-shell";
import { EMAIL, splitName, submoduleKeys, suggestedModules, suitsBusiness } from "./suggested-modules";
import { focusFirstError, useSteps } from "./use-steps";
import { useSay } from "./use-say";
import { sanitizeTenantSlug } from "@/lib/tenant-availability";

const STEPS = ["business", "contact", "sent"] as const;
const LOCKED = ["sent"] as const;
const TEAM_SIZES = ["1-10", "11-50", "51-200", "201-500", "500+"];
const FEATURES_SHOWN = 8;

/**
 * Asks our team for a workspace: a demo, or, while prices are given on
 * request, the sign-up itself.
 */
export function RequestForm({ purpose, catalog }: { purpose: "demo" | "workspace"; catalog: PublicCatalog }) {
  const say = useSay();
  const { step, setStep, go, headingRef } = useSteps(STEPS, LOCKED);
  const formRef = React.useRef<HTMLFormElement>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);
  const requestIdRef = React.useRef("");

  const [company, setCompany] = React.useState("");
  const [businessType, setBusinessType] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [teamSize, setTeamSize] = React.useState("");
  const [chosenModules, setChosenModules] = React.useState<string[] | null>(null);
  const [allFeatures, setAllFeatures] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [showErrors, setShowErrors] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [problem, setProblem] = React.useState("");
  const address = useWorkspaceAddress(company);
  const { setTyped } = address;
  const wantsAddress = purpose === "workspace";

  React.useEffect(() => {
    const link = new URLSearchParams(window.location.search);
    setEmail((current) => current || link.get("email") || "");
    setTyped(sanitizeTenantSlug(link.get("slug") ?? ""));
    setBusinessType((current) => current || businessTypeFromLink(catalog.businessTypes));
    // The link is read once, when the form opens.
     
  }, []);

  const suggested = React.useMemo(
    () => suggestedModules(catalog.modules, businessType),
    [businessType, catalog.modules],
  );
  const modules = chosenModules ?? suggested;
  const features = React.useMemo(() => {
    const suitable = catalog.modules.filter((module) => suitsBusiness(module, businessType));
    return suitable.sort((a, b) => Number(suggested.includes(b.slug)) - Number(suggested.includes(a.slug)));
  }, [businessType, catalog.modules, suggested]);
  const shownFeatures = allFeatures ? features : features.slice(0, Math.max(FEATURES_SHOWN, suggested.length));

  const businessProblems = businessErrors(say, company, businessType);
  // A failed check is no reason to stop a request: our team sees the address.
  const addressStops = wantsAddress && !["available", "error"].includes(address.status);
  const name = splitName(fullName);
  const contactProblems = {
    name: name.last ? undefined : say("Enter your name and your father's name."),
    email: EMAIL.test(email.trim()) ? undefined : say("Enter an email address, for example name@company.com."),
  };

  const changeBusinessType = (next: string) => {
    setBusinessType(next);
    setChosenModules(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (businessProblems.name || businessProblems.type || addressStops) {
      setShowErrors(true);
      if (step !== "business") setStep("business");
      focusFirstError(formRef.current);
      return;
    }
    if (step === "business") {
      setShowErrors(false);
      go("contact");
      return;
    }
    if (Object.values(contactProblems).some(Boolean)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }

    setSending(true);
    setProblem("");
    try {
      const notes = [
        wantsAddress ? `Asked for a workspace on the sign-up page. Address wanted: ${address.host}` : "",
        message.trim(),
      ].filter(Boolean).join("\n");

      await submitDemoRequest({
        client_request_id: requestIdRef.current ||= createRequestId(),
        first_name: name.first,
        last_name: name.last,
        email: email.trim(),
        phone: phone.trim() || undefined,
        company: company.trim(),
        company_size: teamSize || undefined,
        business_type: businessType,
        requested_modules: modules,
        requested_submodules: submoduleKeys(catalog.modules, modules),
        message: notes || undefined,
      });
      go("sent");
    } catch (caught) {
      // Changed answers need a new number, or the server takes them for a repeat.
      requestIdRef.current = "";
      const detail = getErrorMessage(caught, "");
      setProblem(!detail || detail.includes("Failed to fetch")
        ? say("The request was not sent. Check your internet connection and try again.")
        : detail);
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setSending(false);
    }
  };

  return (
    <OnboardingShell businessType={businessType} name={company} address={wantsAddress ? address.host : undefined}>
      {step === "sent" ? (
        <div>
          <span className="mb-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-7" aria-hidden="true" />
          </span>
          <StepHeading
            headingRef={headingRef}
            title={say("We have your request")}
            lede={wantsAddress
              ? say("We look at it, contact you with a price, and then open {name}. Our answer goes to {email}.", { name: company.trim(), email: email.trim() })
              : say("We prepare a demo of {name} and send the way in to {email}.", { name: company.trim(), email: email.trim() })}
          />
          <Button asChild className="h-14 w-full rounded-xl text-base font-semibold"><Link href="/">{say("Back to home")}</Link></Button>
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} noValidate>
          {step === "business" ? (
            <>
              <StepHeading
                headingRef={headingRef}
                step={1}
                total={2}
                title={wantsAddress ? say("Create your workspace") : say("Request a demo")}
                lede={wantsAddress
                  ? say("Tell us about your business. We contact you with a price and then open your workspace.")
                  : say("Tell us about your business. We prepare a trial workspace for it and email you how to get in.")}
              />
              <BusinessFields
                name={company}
                onName={setCompany}
                type={businessType}
                onType={changeBusinessType}
                options={catalog.businessTypes}
                address={wantsAddress ? address : undefined}
                errors={businessProblems}
                showErrors={showErrors}
              />
              <MainButton type="submit" className="mt-10">{say("Continue")}</MainButton>
            </>
          ) : (
            <>
              <StepHeading
                headingRef={headingRef}
                step={2}
                total={2}
                onBack={() => setStep("business")}
                title={say("How do we reach you?")}
                lede={say("We use this only to answer your request.")}
              />
              <div className="space-y-6">
                <TextField id="full-name" label={say("Your full name")} value={fullName} onChange={setFullName} autoComplete="name" maxLength={120} error={showErrors ? contactProblems.name : undefined} />
                <TextField id="phone" type="tel" label={say("Phone")} optional value={phone} onChange={setPhone} autoComplete="tel" maxLength={30} />
                <TextField id="email" type="email" label={say("Email")} value={email} onChange={setEmail} autoComplete="email" maxLength={120} error={showErrors ? contactProblems.email : undefined} />

                <MoreOptions title={say("Tell us more")} detail={say("Team size, the features you want, notes")}>
                  <fieldset>
                    <legend className="mb-2 text-base font-medium">{say("How many people work there?")}</legend>
                    <div className="flex flex-wrap gap-2">
                      {["", ...TEAM_SIZES].map((size) => (
                        <Chip key={size} type="radio" name="team-size" checked={teamSize === size} onChange={() => setTeamSize(size)}>
                          {size || say("Not sure")}
                        </Chip>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-base font-medium">{say("Features you want")}</legend>
                    <p className="mt-1 mb-3 text-sm text-muted-foreground">{say("We picked the usual ones for your kind of business.")}</p>
                    <div className="flex flex-wrap gap-2">
                      {shownFeatures.map((module) => {
                        const checked = modules.includes(module.slug);
                        return (
                          <Chip
                            key={module.slug}
                            type="checkbox"
                            checked={checked}
                            // A request needs at least one feature, so the last one stays.
                            onChange={() => setChosenModules(!checked
                              ? [...modules, module.slug]
                              : modules.length > 1 ? modules.filter((slug) => slug !== module.slug) : modules)}
                          >
                            {say(module.name)}
                          </Chip>
                        );
                      })}
                    </div>
                    {shownFeatures.length < features.length ? (
                      <Button type="button" variant="link" className="mt-1 px-0 underline" onClick={() => setAllFeatures(true)}>
                        {say("Show all {count}", { count: features.length })}
                      </Button>
                    ) : null}
                  </fieldset>
                  <div>
                    <label htmlFor="message" className="mb-2 block text-base font-medium">{say("Anything else?")}</label>
                    <Textarea id="message" rows={4} maxLength={800} value={message} onChange={(event) => setMessage(event.target.value)} className="rounded-xl px-4 py-3 text-base md:text-base" />
                  </div>
                </MoreOptions>
              </div>

              <div ref={errorRef} tabIndex={-1} role="alert" className="mt-6 outline-none">
                <FieldError>{problem}</FieldError>
              </div>
              <MainButton type="submit" busy={sending} busyLabel={say("Sending…")} className="mt-4">{say("Send request")}</MainButton>
            </>
          )}
        </form>
      )}
    </OnboardingShell>
  );
}

function Chip({ children, checked, ...input }: React.ComponentProps<"input">) {
  return (
    <label className={cn(
      "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium",
      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
      checked ? "border-primary bg-primary/12 text-foreground" : "border-border/60 bg-background hover:border-border",
    )}>
      <input {...input} checked={checked} className="absolute size-px opacity-0" />
      {checked ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
      {children}
    </label>
  );
}
