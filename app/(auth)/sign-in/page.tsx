"use client";

// app/(auth)/sign-in/page.tsx


import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Command, Fingerprint, Github, Globe, Loader2, Lock, ChevronRight, Eye, EyeOff, Info, HelpCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge"; 
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"; 
import { useQuery } from "@tanstack/react-query";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { isLmsBusiness } from "@/modules/tenancy/business-kind";
import { useTenantBoot, WorkspacePreloader } from "@/modules/tenancy/components/tenant-boot-provider";
import { useTranslation } from "@/store/use-translation";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useTheme } from "next-themes";
import { logFrontendAction } from "@/lib/api"; 
import { clearHiveSession } from "@/lib/auth-sync";
import { safeLocalStorageSetItem, safeLocalStorageRemoveItem, safeSessionStorageSetItem, safeSessionStorageRemoveItem, purgeNonEssentialStorage } from "@/lib/safe-storage";
import { getBackendApiRoot, getPublicServeUrl, getTenantHeaders, getTenantId, getWorkspaceScopeKey, isTenantHost, persistHiveContext } from "@/lib/runtime-context";
import { initializeSessionActivity } from "@/lib/session-activity";
import { resolveHomePath } from "@/lib/home-path";
import { resolveSafeRedirectPath, sanitizeRelativeRedirect } from "@/lib/security/safe-redirect";

const POST_LOGIN_REDIRECT_STORAGE_KEY = "hive_post_login_redirect";
const AUTH_SERVER_UNAVAILABLE_MESSAGE =
  "Unable to connect to the authentication server. Please confirm the Hive backend is running and try again.";

/**
 * An explicit ?redirect= wins (it is how the app returns someone to the page
 * they were ejected from); otherwise the user's own home surface is used, which
 * is /learn for everyone on an LMS tenant except its Super Admin.
 */
const resolveSafePostLoginRedirect = (user?: unknown) => {
  const fallback = resolveHomePath(user as Parameters<typeof resolveHomePath>[0]);

  if (typeof window === "undefined") {
    return fallback;
  }

  return resolveSafeRedirectPath(
    new URLSearchParams(window.location.search).get("redirect"),
    fallback,
  );
};

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

export default function LoginPage() {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [portalName, setPortalName] = useState(t('auth.login.central_portal', 'HIVE.OS CENTRAL'));
  const [isTenant, setIsTenant] = useState(false);

  const viewLogged = useRef(false);
  const workspaceScope = getWorkspaceScopeKey();

  const boot = useTenantBoot();
  const [hostChecked, setHostChecked] = useState(false);
  const [onTenantHost, setOnTenantHost] = useState(false);
  useEffect(() => {
    setOnTenantHost(isTenantHost(window.location.hostname));
    setHostChecked(true);
  }, []);
  const { data: landingData, isLoading: landingLoading } = useQuery({
    queryKey: ["tenantPublicLanding", workspaceScope],
    // The server usually knows the business type already.
    enabled: onTenantHost && !boot?.businessType,
    queryFn: async () => {
      const res = await fetch(`${getBackendApiRoot()}/tenant/public/landing`, {
        headers: { Accept: "application/json", ...getTenantHeaders() },
      });
      if (!res.ok) throw new Error("Failed to fetch tenant landing settings");
      return res.json();
    },
    staleTime: 600000,
    retry: 1,
  });
  const isLmsTenant = isLmsBusiness(boot?.businessType ?? landingData?.data?.business_type);

  useEffect(() => {
    if (isLmsTenant) {
      router.replace(`/lms-login${window.location.search}`);
    }
  }, [isLmsTenant, router]);

  const { data: brandData, isLoading: brandLoading } = useQuery({
    queryKey: ["publicBrandSettings", workspaceScope],
    queryFn: async () => {
      const res = await fetch(`${getBackendApiRoot()}/settings/brand/public`, {
        headers: {
          Accept: "application/json",
          ...getTenantHeaders(),
        },
      });
      if (!res.ok) throw new Error("Failed to fetch public brand settings");
      return res.json();
    },
    staleTime: 600000,
    retry: 1,
  });

  // Brand data (same query key as the layout's PublicBrandSyncProvider) can be
  // cached before this page hydrates, while the server rendered the defaults —
  // a hydration mismatch on the logo and portal name. Apply it after mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const brandSettings = mounted ? brandData?.data : undefined;
  // Sign-in renders before authentication, so the asset has to come from the
  // public-serve route. getBackendStorageUrl returns the token-protected
  // /files/{id}/serve path, which 401s here and left the background blank.
  const authBackgroundUrl = getPublicServeUrl(brandSettings?.auth_background_image);
  const displayPortalName = brandSettings?.app_title || portalName;
  const activeLogoPath = resolvedTheme === "dark"
    ? brandSettings?.logo_dark || brandSettings?.logo_light
    : brandSettings?.logo_light || brandSettings?.logo_dark;
  const activeLogoUrl = getPublicServeUrl(activeLogoPath);
  const authWelcomeMessage = t('auth.login.welcome_desc', brandSettings?.auth_welcome_message || 'Authenticate your identity to decrypt your management workspace.');

  useEffect(() => {
    if (!viewLogged.current) {
      viewLogged.current = true;
      logFrontendAction({ module: 'Auth', action: 'viewed', description: 'Login portal accessed.' }).catch(()=>{});
    }

    const ejectReason = sessionStorage.getItem("hive_eject_reason");
    if (ejectReason) {
      setError(ejectReason); 
      sessionStorage.removeItem("hive_eject_reason"); 
    }

    const host = window.location.hostname;
    if (isTenantHost(host)) {
      const tenantLabel = (getTenantId() || host).toUpperCase();
      setPortalName(`${tenantLabel} ${t('auth.login.node_label', 'NODE')}`);
      setIsTenant(true);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const host = window.location.hostname;
    const endpoint = isTenantHost(host) ? "/tenant/login" : "/login";
    const apiUrl = `${getBackendApiRoot()}${endpoint}`;

    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          ...getTenantHeaders({ allowUnsigned: true }),
        },
        body: JSON.stringify({ email, password }),
      });

      // A proxy/gateway error page (HTML) must not surface as a JSON parse
      // crash; fall back to an empty payload and the generic message.
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Invalid credentials provided");

      if (data.__offlineQueued) {
        throw new Error(AUTH_SERVER_UNAVAILABLE_MESSAGE);
      }

      // 🚀 2FA GLOBAL INTERCEPT LOGIC
      // If the user manually enabled 2FA OR the system globally enforces it
      if (data.requires_2fa || data.global_2fa_enforced) {
        safeSessionStorageSetItem("hive_pending_email", email);
        // Only an explicit ?redirect= is worth carrying across the 2FA step.
        // The user is not known yet, so their home surface cannot be resolved
        // here — the 2FA screen does that once it has the authenticated user.
        const explicitRedirect = sanitizeRelativeRedirect(
          new URLSearchParams(window.location.search).get("redirect"),
        );
        if (explicitRedirect) {
          safeSessionStorageSetItem(POST_LOGIN_REDIRECT_STORAGE_KEY, explicitRedirect);
        } else {
          safeSessionStorageRemoveItem(POST_LOGIN_REDIRECT_STORAGE_KEY);
        }
        if (data.two_factor_token) safeSessionStorageSetItem("hive_2fa_token", data.two_factor_token);
        
        // 🚀 FORCED SETUP: If they haven't configured it yet but the system demands it
        if (data.requires_2fa_setup && data.qr_code_url) {
            safeSessionStorageSetItem("hive_2fa_setup_qr", data.qr_code_url);
            safeSessionStorageSetItem("hive_2fa_setup_secret", data.secret);
        } else {
            safeSessionStorageRemoveItem("hive_2fa_setup_qr");
            safeSessionStorageRemoveItem("hive_2fa_setup_secret");
        }
        
        logFrontendAction({ module: 'Auth', action: '2fa_required', description: `Identity ${email} requires strict 2FA clearance. Redirecting.` }).catch(()=>{});
        window.location.href = "/sign-in/2fa";
        return; 
      }

      if (!data?.data?.token) {
        throw new Error(data.message || AUTH_SERVER_UNAVAILABLE_MESSAGE);
      }

      // Standard Login (If no 2FA is required globally or personally)
      clearHiveSession();
      purgeNonEssentialStorage();
      safeLocalStorageRemoveItem("hive_original_token");
      safeLocalStorageSetItem("hive_token", data.data.token);
      safeLocalStorageSetItem("hive_user", JSON.stringify(data.data.user));
      persistHiveContext(data.data.context, data.data.context_signature ?? null);
      initializeSessionActivity();
      safeSessionStorageRemoveItem("hive_eject_reason");

      const redirectPath = resolveSafePostLoginRedirect(data.data.user);
      if (data.data.user?.must_change_password) {
        safeSessionStorageSetItem("hive_password_change_intended", redirectPath);
        window.location.href = "/change-password";
        return;
      }

      safeSessionStorageRemoveItem("hive_password_change_intended");
      await logFrontendAction({ module: 'UI Telemetry', action: 'session_initialized', description: `Operator ${email} authenticated.` }).catch(()=>{});
      window.location.href = redirectPath;
      
    } catch (err: unknown) {
      const message = getErrorMessage(err, "Invalid credentials provided");
      logFrontendAction({ module: 'Auth', action: 'login_failed', description: `Failed: ${message}` }).catch(()=>{});
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // Hold the page blank while we find out which tenant this is, so an LMS
  // learner never sees the ERP screen flash before being redirected.
  // Waiting for the brand too, so the platform's logo and name never flash on a
  // workspace's sign-in page.
  if (!hostChecked || (onTenantHost && (landingLoading || isLmsTenant || brandLoading))) {
    return boot || onTenantHost ? (
      <WorkspacePreloader />
    ) : (
      <div className="min-h-screen bg-background" />
    );
  }

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2 bg-background text-foreground overflow-hidden relative selection:bg-primary/30">
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 blur-[120px] rounded-full pointer-events-none" />
      
      <div className="absolute top-6 right-6 z-50 flex items-center gap-3 bg-background/50 backdrop-blur-md p-1.5 rounded-full border border-border/50 shadow-xl">
        <LanguageSwitcher />
        <div className="w-px h-4 bg-border mx-1" />
        <ThemeToggle />
      </div>

      <div className="relative flex flex-col justify-center px-8 sm:px-20 py-12 z-10">
        <Link href="/" aria-label={`${displayPortalName} home`} className="absolute top-8 left-8 sm:left-20 flex max-w-[calc(100vw-8rem)] items-center font-space text-2xl font-bold tracking-tight group">
          {activeLogoUrl ? (
            <img
              src={activeLogoUrl}
              alt={`${displayPortalName} logo`}
              className="h-auto max-h-24 w-auto max-w-[min(320px,calc(100vw-8rem))] object-contain"
            />
          ) : (
            <span className="flex items-center gap-3">
              <span className="relative">
                <Globe aria-hidden="true" className="text-primary h-7 w-7 transition-transform duration-700 group-hover:rotate-180" />
                <span className="absolute inset-0 bg-primary blur-lg opacity-20 group-hover:opacity-50 transition-opacity" />
              </span>
              <span className="bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent uppercase tracking-tighter">
                {displayPortalName}
              </span>
            </span>
          )}
        </Link>

        <div className="w-full max-w-sm mx-auto space-y-10 mt-12 lg:mt-0">
          <div className="space-y-3">
            <Badge variant="outline" className="font-mono text-[11px] tracking-widest border-primary/30 text-primary bg-primary/5 px-3">
              {brandSettings?.abbreviation ? brandSettings.abbreviation.toUpperCase() : t('auth.login.establishing_uplink', 'ESTABLISHING UPLINK...')}
            </Badge>
            <h1 className="text-4xl font-space font-black tracking-tighter sm:text-5xl">{t('auth.login.command', 'Command')} <span className="text-primary">{t('auth.login.access', 'Access')}</span></h1>
            {brandSettings?.motto && (
              <p className="text-xs font-bold text-primary/80 uppercase tracking-wider font-mono">
                {brandSettings.motto}
              </p>
            )}
            <p className="text-muted-foreground text-sm max-w-[320px]">{authWelcomeMessage}</p>
          </div>

          {error && (
            <Alert variant="destructive" className="bg-destructive/5 border-destructive/20 text-destructive animate-in slide-in-from-top-4 duration-500">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="font-mono text-xs">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-4">
              <div className="grid gap-2">
                <div className="flex items-center gap-1.5 ml-1">
                  <Label htmlFor="email" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{t('auth.login.system_identifier', 'System Identifier')}</Label>
                  <TooltipProvider>
                    <Tooltip delayDuration={200}>
                      <TooltipTrigger asChild>
                        <button type="button" tabIndex={-1} aria-label="System identifier information" className="text-muted-foreground hover:text-primary transition-colors cursor-help inline-flex items-center">
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs text-xs font-mono p-2.5 rounded-xl bg-popover text-popover-foreground border shadow-lg">
                        {t('auth.login.identifier_tooltip', 'Enter your registered email address (e.g. super@hive.os for Central Super Admin, or your company user email).')}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <div className="relative group">
                  <Fingerprint className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('auth.login.identifier_placeholder', 'user@hive.corp')} disabled={loading} className="pl-10 h-12 bg-muted/30 border-border focus:ring-1 focus:ring-primary/50 transition-all font-mono" />
                </div>
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between ml-1">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="password" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{t('auth.login.encryption_key', 'Encryption Key')}</Label>
                    <TooltipProvider>
                      <Tooltip delayDuration={200}>
                        <TooltipTrigger asChild>
                          <button type="button" tabIndex={-1} aria-label="Encryption key information" className="text-muted-foreground hover:text-primary transition-colors cursor-help inline-flex items-center">
                            <Info className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-xs text-xs font-mono p-2.5 rounded-xl bg-popover text-popover-foreground border shadow-lg">
                          {t('auth.login.encryption_key_tooltip', 'Enter your account master password or passphrase to decrypt your workspace session.')}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <Link href="/forgot-password" className="font-mono text-[11px] uppercase tracking-tighter text-primary/60 hover:text-primary transition-colors">{t('auth.login.forgot_key', 'Forgot Key?')}</Link>
                </div>
                <div className="relative group">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input 
                    id="password" 
                    type={showPassword ? "text" : "password"}
                    required 
                    value={password} 
                    onChange={(e) => setPassword(e.target.value)} 
                    placeholder="••••••••" 
                    disabled={loading} 
                    className="pl-10 pr-10 h-12 bg-muted/30 border-border focus:ring-1 focus:ring-primary/50 transition-all font-mono" 
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
            <Button 
              type="submit" 
              disabled={loading} 
              className="w-full bg-primary text-primary-foreground font-space font-bold uppercase tracking-widest shadow-xl shadow-primary/25 hover:shadow-primary/40 hover:scale-[1.01] active:scale-[0.99] transition-all h-14 group rounded-xl relative overflow-hidden ring-1 ring-primary/50"
            >
              {loading ? (
                <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> {t('auth.login.verifying', 'VERIFYING...')}</>
              ) : (
                <span className="flex items-center gap-2">
                  {t('auth.login.initiate_handshake', 'Initiate Handshake')} 
                  <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </span>
              )}
            </Button>
          </form>
        </div>
      </div>

      <div className="relative hidden lg:flex flex-col justify-between p-12 bg-muted/5 border-l border-border overflow-hidden">
        {authBackgroundUrl && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-20"
            style={{ backgroundImage: `url(${authBackgroundUrl})` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-background/90 via-background/75 to-background/95" />
        <div className="tech-grid absolute inset-0 z-0 opacity-30" />
        <div className="relative z-10 m-auto w-full max-w-sm">
           <div className="absolute inset-[-40px] bg-primary/10 blur-[100px] rounded-full animate-pulse" />
           <div className="relative bg-card/40 backdrop-blur-xl border border-primary/20 p-1 rounded-3xl shadow-2xl overflow-hidden group">
              <div className="bg-background/80 rounded-[22px] p-8 border border-border/50 flex flex-col items-center text-center">
                <h3 className="font-space font-bold text-xl tracking-tight mb-2 uppercase">{isTenant ? t('auth.login.tenant_gateway', 'Tenant Node Gateway') : t('auth.login.master_gateway', 'Master Cluster Gateway')}</h3>
                <p className="text-xs text-muted-foreground font-mono">{displayPortalName}</p>
                <div className="mt-4 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-[11px] font-mono font-bold tracking-wide">
                  {mounted && typeof window !== 'undefined' ? window.location.origin : 'https://hive.techiveet.com'}
                </div>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
}
