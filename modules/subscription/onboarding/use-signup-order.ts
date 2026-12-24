import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { fetchPublicSubscriptionOrder } from "@/modules/subscription/api";
import type { SignupOrder } from "./order-status";

const RETURN_KEY = "hive.signup.checkout.return";
/** ArifPay can send people back before it has settled the payment. */
const SETTLE_MS = 3 * 60 * 1000;

type CheckoutReturn = { token: string; graceEndsAt: number };

function readReturn(): CheckoutReturn | null {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(RETURN_KEY) ?? "null") as Partial<CheckoutReturn> | null;
    return typeof saved?.token === "string" && saved.token
      ? { token: saved.token, graceEndsAt: Number(saved.graceEndsAt) || 0 }
      : null;
  } catch {
    return null;
  }
}

/** What the payment page or an earlier visit in this tab handed over. */
export function readCheckoutReturn() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") || params.get("checkout");
  return {
    linkToken: token,
    cancelled: params.has("cancelled"),
    saved: readReturn(),
  };
}

export function hasCheckoutReturn() {
  const { linkToken, cancelled, saved } = readCheckoutReturn();
  return Boolean(linkToken || cancelled || saved);
}

/** Follows one sign-up order until its workspace opens or it needs the visitor again. */
export function useSignupOrder({ watching, settlesLate }: { watching: boolean; settlesLate: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [checkoutReturn, setCheckoutReturn] = useState<CheckoutReturn | null>(null);
  const [graceExpired, setGraceExpired] = useState(false);

  const forgetReturn = useCallback(() => {
    try {
      window.sessionStorage.removeItem(RETURN_KEY);
    } catch { /* Private windows can refuse storage. */ }
    setCheckoutReturn(null);
    setGraceExpired(false);
  }, []);

  const followReturn = useCallback((next: string, graceEndsAt = Date.now() + SETTLE_MS) => {
    const context = { token: next, graceEndsAt };
    try {
      window.sessionStorage.setItem(RETURN_KEY, JSON.stringify(context));
    } catch { /* Private windows can refuse storage. */ }
    setToken(next);
    setCheckoutReturn(context);
    setGraceExpired(graceEndsAt <= Date.now());
  }, []);

  useEffect(() => {
    if (!checkoutReturn || graceExpired) return;
    const timer = window.setTimeout(() => setGraceExpired(true), Math.max(0, checkoutReturn.graceEndsAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [checkoutReturn, graceExpired]);

  const isSettling = (status?: string) =>
    settlesLate
    && Boolean(token)
    && checkoutReturn?.token === token
    && !graceExpired
    && (status === "failed" || status === "cancelled");

  const { data } = useQuery({
    queryKey: ["public-order", token],
    queryFn: () => fetchPublicSubscriptionOrder(token!),
    enabled: Boolean(token) && watching,
    refetchInterval: (query) => {
      const current = query.state.data?.data?.order as SignupOrder | undefined;
      const status = current?.status;

      if (!token || !watching) return false;
      if (status === "provisioned" || status === "manual_payment_rejected" || status === "provisioning_failed") return false;
      if (current?.scope === "hybrid_activation" && current.provisioned_at) return false;
      // Workspaces are built on the queue and take a few minutes.
      if (status === "provisioning" || status === "paid") return 5000;
      if ((status === "failed" || status === "cancelled") && !isSettling(status)) return false;
      if (status === "pending_manual_review") return 10000;
      return 3000;
    },
    refetchIntervalInBackground: false,
  });
  const order = data?.data?.order as SignupOrder | undefined;
  const settling = isSettling(order?.status);

  // A finished order must not come back the next time this page opens.
  const finished = Boolean(order) && (
    ["provisioned", "pending_manual_review", "manual_payment_rejected"].includes(order!.status)
    || (order!.scope === "hybrid_activation" && Boolean(order!.provisioned_at))
    || (["failed", "cancelled"].includes(order!.status) && !settling)
  );
  useEffect(() => {
    if (finished) forgetReturn();
  }, [finished, forgetReturn]);

  return { token, setToken, order, settling, followReturn, forgetReturn };
}
