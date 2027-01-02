import React, { Suspense, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Award, BookOpen, BookOpenCheck, ChevronDown, Church, CreditCard, Download, KeyRound, Lock, LogOut, Loader2, Sparkles, Trophy, WifiOff } from "lucide-react";
import InstallNotesDialog from "@/components/personalnotes/InstallNotesDialog";
import { useConfirm } from "@/components/shared/ConfirmProvider";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { useOnline } from "@/hooks/useOfflineNotes";
import usePersonalNotesApp from "@/hooks/usePersonalNotesApp";
import { deviceStore } from "@/lib/offline-store";
import { accessSnapshot, offlineCanWrite, offlineKey, readQueue } from "@/lib/offline-notes";
import ChangePasswordDialog from "@/components/personalnotes/ChangePasswordDialog";
import SermonNotes from "@/pages/SermonNotes";
import { TourProvider } from "@/components/tour/TourProvider";
import ModuleTour from "@/components/tour/ModuleTour";
import { formatPlanPrice } from "@/lib/personal-notes";
import { lazyRetry } from "@/lib/lazy-retry";

// Loaded only when their tab is opened, so the notes screen opens faster.
const PersonalTrivia = lazyRetry(() => import("@/components/personalnotes/PersonalTrivia"));
const PersonalReading = lazyRetry(() => import("@/components/personalnotes/PersonalReading"));
const PersonalAwards = lazyRetry(() => import("@/components/personalnotes/PersonalAwards"));

function TabFallback() {
  return <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading...</p>;
}

async function billing(action) {
  const { data, error } = await supabase.functions.invoke("personal-notes-billing", { body: { action } });
  if (error) {
    let message = "Something went wrong. Please try again.";
    try {
      const body = await error.context.json();
      if (body?.error) message = body.error;
    } catch { /* keep the general message */ }
    throw new Error(message);
  }
  return data;
}

const TABS = [
  { value: "notes", label: "Sermon Notes", short: "Notes", icon: BookOpen },
  { value: "trivia", label: "Bible Trivia", short: "Trivia", icon: Trophy },
  { value: "reading", label: "Reading Plan", short: "Reading", icon: BookOpenCheck },
  { value: "awards", label: "Badges & Scoreboard", short: "Badges", icon: Award },
];

export default function PersonalNotes() {
  const { user, roles, signOut } = useAuth();
  const { currentTenant, tenantMemberships, loading: churchLoading } = useTenant();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [savedAccess, setSavedAccess] = useState(null);
  const payment = params.get("payment");
  const tab = TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "notes";
  const changeTab = (value) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === "notes") next.delete("tab"); else next.set("tab", value);
      return next;
    }, { replace: true });
  const online = useOnline();
  const install = useInstallPrompt();
  const confirm = useConfirm();
  usePersonalNotesApp({ offline: true });

  const { data: status, isLoading, isError, refetch } = useQuery({
    queryKey: ["personal-notes-status", user?.id],
    queryFn: () => billing("status"),
    enabled: !!user,
    // Run even without internet, so the page can fall back to what it knew last.
    networkMode: "always",
    // Just back from paying: keep checking until the payment shows up.
    refetchInterval: (a) => {
      const data = a?.state ? a.state.data : a;
      return payment === "success" && !data?.active ? 3000 : false;
    },
  });

  useEffect(() => {
    if (payment === "cancelled") toast.info("Payment cancelled. You have not been charged.");
  }, [payment]);
  useEffect(() => {
    if (payment === "success" && status?.active) {
      toast.success("Your plan is active. Happy note-taking!");
      setParams((prev) => { const next = new URLSearchParams(prev); next.delete("payment"); return next; }, { replace: true });
    }
  }, [payment, status?.active, setParams]);

  const church = tenantMemberships?.[0]?.tenants || null;
  const backChurch = currentTenant || church;
  const isSuperAdmin = (roles || []).includes("super_admin");
  const active = !!status?.active;
  // A platform admin can give access without a paid plan ("grant") or pause it ("block").
  const override = status?.override?.mode || null;
  const overrideUntil = status?.override?.expires_at || null;
  const planActive = status?.plan_active ?? active;
  // Without internet the plan can't be checked, so use what was known last time
  // (a trial or access that has since run out no longer allows editing).
  const offlineMode = !online || (isError && !!savedAccess);
  const canWrite = offlineMode ? offlineCanWrite(savedAccess) : active || !!church || isSuperAdmin;

  useEffect(() => {
    if (!user?.id) return;
    if (online && status && !isError && !churchLoading) {
      deviceStore
        .set(offlineKey(user.id, "access"), accessSnapshot({ canWrite: active || !!church || isSuperAdmin, church: !!church, superAdmin: isSuperAdmin, status }))
        .catch(() => {});
    } else if (!online || isError) {
      deviceStore.get(offlineKey(user.id, "access")).then((saved) => setSavedAccess(saved || null));
    }
  }, [user?.id, online, status, isError, churchLoading, active, church, isSuperAdmin]);

  const handleSignOut = async () => {
    const waiting = user?.id ? await readQueue(user.id) : [];
    if (waiting.length > 0) {
      const ok = await confirm({
        title: "Sign out and lose unsaved changes?",
        description: `${waiting.length} change${waiting.length === 1 ? " is" : "s are"} only on this device and not saved online yet. Signing out removes ${waiting.length === 1 ? "it" : "them"} for good. Connect to the internet first to keep ${waiting.length === 1 ? "it" : "them"}.`,
        confirmLabel: "Sign out anyway",
      });
      if (!ok) return;
    }
    signOut();
  };
  const plan = status?.plan;
  const sub = status?.subscription;
  const isCardlessTrial = sub?.status === "trialing" && !sub?.has_stripe_subscription;
  const hasPaidSubscription = planActive && !!sub?.has_stripe_subscription;

  const go = async (action) => {
    setBusy(action);
    try {
      const data = await billing(action);
      if (data?.url) window.location.href = data.url;
    } catch (err) {
      toast.error(err.message);
      setBusy("");
    }
  };

  return (
    <TourProvider>
    <div className="personal-notes min-h-screen bg-background">
      <header className="border-b border-border/70 bg-card">
        <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
          <Button variant="ghost" size="sm" className="-ml-3" asChild disabled={churchLoading}>
            <Link to={backChurch?.slug ? `/t/${backChurch.slug}/` : "/"} aria-label={backChurch?.slug ? "Back to church dashboard" : "Back to home"} aria-disabled={churchLoading} onClick={(event) => { if (churchLoading) event.preventDefault(); }}>
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" /> Back
            </Link>
          </Button>
        </div>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <img src="/lovable-uploads/church-connect-logo-small.webp" alt="" width="32" height="32" className="h-8 w-8 shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="whitespace-nowrap font-display text-base font-bold leading-tight text-primary">My Sermon Notes</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            <Button data-tour="pn-password" variant="ghost" size="sm" onClick={() => setPasswordOpen(true)} aria-label="Change password">
              <KeyRound className="h-4 w-4 sm:mr-1" /> <span className="hidden sm:inline">Change password</span>
            </Button>
            {!install.isInstalled && (
              <Button variant="ghost" size="sm" onClick={() => setInstallOpen(true)} aria-label="Install app">
                <Download className="h-4 w-4 sm:mr-1" /> <span className="hidden sm:inline">Install app</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleSignOut} aria-label="Sign out">
              <LogOut className="h-4 w-4 sm:mr-1" /> <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
      <InstallNotesDialog open={installOpen} onOpenChange={setInstallOpen} install={install} />

      <main className="mx-auto max-w-6xl space-y-5 px-4 pb-28 pt-6 sm:space-y-6 sm:px-6 sm:pb-10 sm:pt-8">
        <section className="pn-welcome relative overflow-hidden rounded-2xl border border-primary/10 bg-secondary/60 px-5 py-5 sm:px-8 sm:py-8" aria-label="Welcome to your personal space">
          <div className="relative z-10 max-w-xl">
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary"><Sparkles className="h-3.5 w-3.5" /> Your daily moment</p>
            <h1 className="font-display text-2xl leading-tight text-primary sm:text-4xl">A little time. A deeper connection.</h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">Keep what inspires you, spend time in Scripture, and grow one day at a time.</p>
          </div>
          <BookOpen className="pointer-events-none absolute -right-6 bottom-0 h-36 w-36 -rotate-12 text-primary/[0.06] sm:right-8 sm:h-44 sm:w-44" strokeWidth={1} aria-hidden="true" />
        </section>
        <ModuleTour tourId="personal-notes-v1" extraCtx={{ canWrite }} />
        <div className={`grid items-start gap-3 ${church ? "sm:grid-cols-2" : ""}`}>
        {church && (
          <details className="pn-account rounded-xl border border-border bg-card">
            <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-medium text-primary">
              <Church className="h-4 w-4 shrink-0" /> <span className="min-w-0 flex-1">Included with {church.name}</span><ChevronDown className="pn-chevron h-4 w-4 shrink-0" />
            </summary>
            <div className="space-y-3 border-t border-border px-4 pb-4 pt-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                Your notes and folders have come with you, and Sermon Notes is included with your church.
                {" "}Your Bible Trivia scores, reading progress and badges stay here on this page, free to use, and are kept
                separate from your church's Bible Trivia. To come back, choose My Reading & Trivia in your church menu.
                {hasPaidSubscription && " You no longer need your personal plan, so you can cancel it whenever you like."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" asChild>
                  <Link to={`/t/${church.slug}/sermon-notes`}>Open my church</Link>
                </Button>
                {hasPaidSubscription && (
                  <Button size="sm" variant="outline" onClick={() => go("portal")} disabled={!!busy}>
                    Cancel personal plan
                  </Button>
                )}
              </div>
            </div>
          </details>
        )}

        <details data-tour="pn-plan" className="pn-account rounded-xl border border-border bg-card" open={offlineMode || isLoading || churchLoading || isError || !canWrite || !!payment || isCardlessTrial || undefined}>
          <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-medium text-primary">
            <CreditCard className="h-4 w-4 shrink-0" /><span className="flex-1">Your plan & access</span>
            {!isLoading && !churchLoading && !isError && !offlineMode && <Badge variant="secondary">{church ? "Included" : isCardlessTrial ? "Free trial" : canWrite ? "Active" : "Read only"}</Badge>}
            <ChevronDown className="pn-chevron h-4 w-4 shrink-0" />
          </summary>
          <section className="border-t border-border p-4" aria-label="Your plan">
          {offlineMode ? (
            <div>
              <p className="flex items-center gap-2 font-semibold"><WifiOff className="h-4 w-4" /> You're offline</p>
              <p className="text-sm text-muted-foreground">
                {canWrite
                  ? "Your plan will be checked again when you're connected."
                  : "Your plan can't be checked without internet, so adding and editing notes is paused until you're connected. You can still read your notes."}
              </p>
            </div>
          ) : isLoading || churchLoading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Checking your plan...</p>
          ) : isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">We couldn't check your plan just now.</p>
              <Button size="sm" variant="outline" onClick={() => refetch()}>Try again</Button>
            </div>
          ) : override === "block" && !church ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-semibold">
                  <Lock className="h-4 w-4" /> Your access has been paused by an administrator
                </p>
                <p className="text-sm text-muted-foreground">
                  Your notes are safe and you can still read them, but you can't add or edit notes
                  {overrideUntil ? ` until after ${format(new Date(overrideUntil), "PPP")}` : " for now"}.
                </p>
              </div>
              {status?.has_billing_account && (
                <Button size="sm" variant="outline" onClick={() => go("portal")} disabled={!!busy}>
                  <CreditCard className="mr-1 h-4 w-4" /> Manage plan
                </Button>
              )}
            </div>
          ) : active && override === "grant" && !planActive ? (
            <div>
              <div className="flex flex-wrap items-center gap-2 font-semibold">
                Personal access <Badge>Given by an administrator</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {overrideUntil
                  ? `You can add and edit notes without paying until ${format(new Date(overrideUntil), "PPP")}.`
                  : "You can add and edit notes without paying."}
              </p>
            </div>
          ) : active ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  Personal plan <Badge>{sub?.status === "trialing" ? "Free trial" : "Active"}</Badge>
                </div>
                {sub?.current_period_end && (
                  <p className="text-sm text-muted-foreground">
                    {isCardlessTrial
                      ? "Free trial ends on "
                      : sub.cancel_at_period_end
                        ? "Ends on "
                        : sub.status === "trialing"
                          ? "First payment on "
                          : "Renews on "}
                    {format(new Date(sub.current_period_end), "PPP")}
                    {isCardlessTrial && plan?.is_enabled ? `. Subscribe anytime (${formatPlanPrice(plan)}) to keep adding notes afterwards.` : ""}
                  </p>
                )}
              </div>
              {isCardlessTrial ? (
                plan?.is_enabled && (
                  <Button size="sm" onClick={() => go("checkout")} disabled={!!busy}>
                    {busy === "checkout" ? "Opening..." : "Subscribe"}
                  </Button>
                )
              ) : (
                <Button size="sm" variant="outline" onClick={() => go("portal")} disabled={!!busy}>
                  <CreditCard className="mr-1 h-4 w-4" /> Manage plan
                </Button>
              )}
            </div>
          ) : payment === "success" ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Confirming your payment...</p>
          ) : church ? (
            <p className="text-sm text-muted-foreground">Sermon Notes is included with your church. No personal plan is needed.</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-semibold">
                  <Lock className="h-4 w-4" />
                  {sub?.status === "past_due" || sub?.status === "unpaid"
                    ? "Your last payment didn't go through"
                    : isCardlessTrial
                      ? "Your free trial has ended"
                      : "Start your personal plan"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {isCardlessTrial
                    ? "Your notes are safe and you can still read or delete them. Subscribe to keep adding or editing notes."
                    : status?.has_billing_account && sub && sub.status !== "none"
                      ? "Your notes are safe and you can still read them. Renew to add or edit notes."
                      : "A plan is needed to add or edit notes."}
                  {plan?.is_enabled && ` ${formatPlanPrice(plan)}.`}
                </p>
              </div>
              {sub?.status === "past_due" || sub?.status === "unpaid" ? (
                <Button size="sm" onClick={() => go("portal")} disabled={!!busy}>Update payment</Button>
              ) : plan?.is_enabled ? (
                <Button size="sm" onClick={() => go("checkout")} disabled={!!busy}>
                  {busy === "checkout" ? "Opening..." : "Subscribe"}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">New subscriptions are not open right now.</p>
              )}
            </div>
          )}
          </section>
        </details>
        </div>
        {church && hasPaidSubscription && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
          <p className="text-muted-foreground">Your church includes access. Your personal plan still runs until you cancel it.</p>
          <Button size="sm" variant="outline" onClick={() => go("portal")} disabled={!!busy}>Cancel personal plan</Button>
        </div>}

        <Tabs value={tab} onValueChange={changeTab} className="space-y-6">
          <TabsList aria-label="Your personal space" className="pn-navigation fixed inset-x-0 bottom-0 z-40 grid h-auto w-full grid-cols-4 rounded-none border-t border-border bg-card/95 p-2 shadow-lg backdrop-blur sm:static sm:w-full sm:rounded-2xl sm:border sm:p-1.5 sm:shadow-none">
            {TABS.map(({ value, label, short, icon: Icon }) => (
              <TabsTrigger key={value} data-tour={`pn-tab-${value}`} value={value} aria-label={label} className="flex min-h-12 flex-col items-center gap-1 rounded-xl px-1 py-2 text-xs transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm sm:flex-row sm:gap-2 sm:px-3 sm:text-sm">
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="notes" className="mt-0">
            <SermonNotes personal readOnly={!canWrite} />
          </TabsContent>
          <TabsContent value="trivia" className="mt-0">
            <Suspense fallback={<TabFallback />}><PersonalTrivia readOnly={!canWrite} /></Suspense>
          </TabsContent>
          <TabsContent value="reading" className="mt-0">
            <Suspense fallback={<TabFallback />}><PersonalReading readOnly={!canWrite} /></Suspense>
          </TabsContent>
          <TabsContent value="awards" className="mt-0">
            <Suspense fallback={<TabFallback />}><PersonalAwards readOnly={!canWrite} /></Suspense>
          </TabsContent>
        </Tabs>
        <p className="pt-2 text-center text-xs text-muted-foreground">Your space to reflect, learn, and keep growing.</p>
      </main>
    </div>
    </TourProvider>
  );
}
