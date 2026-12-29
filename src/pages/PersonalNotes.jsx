import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BookOpen, Church, CreditCard, KeyRound, Lock, LogOut, Loader2, Trophy } from "lucide-react";
import ChangePasswordDialog from "@/components/personalnotes/ChangePasswordDialog";
import PersonalTrivia from "@/components/personalnotes/PersonalTrivia";
import SermonNotes from "@/pages/SermonNotes";
import { TourProvider } from "@/components/tour/TourProvider";
import ModuleTour from "@/components/tour/ModuleTour";
import { formatPlanPrice } from "@/lib/personal-notes";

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

export default function PersonalNotes() {
  const { user, roles, signOut } = useAuth();
  const { tenantMemberships, loading: churchLoading } = useTenant();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const payment = params.get("payment");

  const { data: status, isLoading, isError, refetch } = useQuery({
    queryKey: ["personal-notes-status", user?.id],
    queryFn: () => billing("status"),
    enabled: !!user,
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
  const isSuperAdmin = (roles || []).includes("super_admin");
  const active = !!status?.active;
  // A platform admin can give access without a paid plan ("grant") or pause it ("block").
  const override = status?.override?.mode || null;
  const overrideUntil = status?.override?.expires_at || null;
  const planActive = status?.plan_active ?? active;
  const canWrite = active || !!church || isSuperAdmin;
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
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <img src="/lovable-uploads/church-connect-logo-transparent.png" alt="" className="h-8 w-8 shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold leading-tight text-primary">My Sermon Notes</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button data-tour="pn-password" variant="ghost" size="sm" onClick={() => setPasswordOpen(true)} aria-label="Change password">
              <KeyRound className="h-4 w-4 sm:mr-1" /> <span className="hidden sm:inline">Change password</span>
            </Button>
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="mr-1 h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        <ModuleTour tourId="personal-notes-v1" extraCtx={{ canWrite }} />
        {church && (
          <Alert>
            <Church className="h-4 w-4" />
            <AlertTitle>You're now part of {church.name}</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>
                Your notes and folders have come with you, and Sermon Notes is included with your church.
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
            </AlertDescription>
          </Alert>
        )}

        <section data-tour="pn-plan" className="rounded-lg border border-border bg-card p-4" aria-label="Your plan">
          {isLoading || churchLoading ? (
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
              <p className="flex items-center gap-2 font-semibold">
                Personal access <Badge>Given by an administrator</Badge>
              </p>
              <p className="text-sm text-muted-foreground">
                {overrideUntil
                  ? `You can add and edit notes without paying until ${format(new Date(overrideUntil), "PPP")}.`
                  : "You can add and edit notes without paying."}
              </p>
            </div>
          ) : active ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-semibold">
                  Personal plan <Badge>{sub?.status === "trialing" ? "Free trial" : "Active"}</Badge>
                </p>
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

        <Tabs defaultValue="notes" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:inline-grid">
            <TabsTrigger value="notes" className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4" /> Sermon Notes
            </TabsTrigger>
            <TabsTrigger value="trivia" className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4" /> Bible Trivia
            </TabsTrigger>
          </TabsList>
          <TabsContent value="notes" className="mt-0">
            <SermonNotes personal readOnly={!canWrite} />
          </TabsContent>
          <TabsContent value="trivia" className="mt-0">
            <PersonalTrivia readOnly={!canWrite} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
    </TourProvider>
  );
}
