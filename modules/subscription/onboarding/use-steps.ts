import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The steps of a form, kept in the browser history so the phone's back button
 * returns to the previous step instead of leaving the page.
 */
export function useSteps<Step extends string>(steps: readonly Step[], locked: readonly Step[] = []) {
  const [step, setStep] = useState<Step>(steps[0]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownRef = useRef(step);

  const go = useCallback((next: Step) => {
    setStep(next);
    window.history.pushState(null, "", `${window.location.pathname}${window.location.search}#${next}`);
  }, []);

  useEffect(() => {
    const onBack = () => {
      const wanted = window.location.hash.slice(1) as Step;
      setStep((current) => {
        if (locked.includes(current)) return current;
        return steps.includes(wanted) && !locked.includes(wanted) ? wanted : steps[0];
      });
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, [locked, steps]);

  // Start each step at its heading, for the eye and for screen readers.
  useEffect(() => {
    if (shownRef.current === step) return;
    shownRef.current = step;
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  return { step, setStep, go, headingRef };
}

/** Moves to the first field with an error, in page order. */
export function focusFirstError(form: HTMLElement | null) {
  requestAnimationFrame(() => {
    const field = form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
  });
}
