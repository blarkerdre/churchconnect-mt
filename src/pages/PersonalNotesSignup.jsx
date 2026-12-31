import React, { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BookOpen, CheckCircle2, FolderOpen, Printer, Church, Eye, EyeOff, WifiOff, Download, Trophy, BookOpenCheck } from "lucide-react";
import { formatPlanPrice } from "@/lib/personal-notes";
import usePersonalNotesApp from "@/hooks/usePersonalNotesApp";

const POINTS = [
  { icon: BookOpen, text: "Write and format notes for every sermon you hear" },
  { icon: FolderOpen, text: "Keep them organised in your own folders" },
  { icon: Printer, text: "Print or save any note as a PDF" },
  { icon: WifiOff, text: "Read and write offline after your first connected visit" },
  { icon: Download, text: "Install My Sermon Notes on your home screen" },
  { icon: Trophy, text: "Enjoy daily Bible Trivia and unlimited practice" },
  { icon: BookOpenCheck, text: "Follow a Bible reading plan and earn streak badges" },
  { icon: Church, text: "Join a church later and your notes come with you" },
];

export default function PersonalNotesSignup({ embedded = false }) {
  usePersonalNotesApp();
  const { user, loading } = useAuth();
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Wait a minute between confirmation emails so the button can't flood an inbox.
  const [wait, setWait] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendNote, setResendNote] = useState(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    setResendNote(null);
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: form.email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/my-notes` },
      });
      if (error) throw error;
      setResendNote({ ok: true, text: "We've sent the email again. Check your spam folder too." });
      setWait(60);
    } catch (err) {
      setResendNote({ ok: false, text: err.message || "We couldn't send the email. Please try again shortly." });
    } finally {
      setResending(false);
    }
  };

  const { data: plan, isLoading, isError } = useQuery({
    queryKey: ["personal-notes-plan"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("personal_notes_plan")
        .select("is_enabled, amount_minor, currency, billing_interval, trial_days")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (!embedded && !loading && user) return <Navigate to="/my-notes" replace />;

  const Heading = embedded ? "h2" : "h1";

  const update = (key, value) => setForm((p) => ({ ...p, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setProblem("");
    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          data: { full_name: form.fullName.trim(), account_type: "personal_notes" },
          emailRedirectTo: `${window.location.origin}/my-notes`,
        },
      });
      if (error) throw error;
      if (data?.user?.identities?.length === 0) {
        setProblem("An account with this email already exists. Please sign in instead.");
        return;
      }
      setDone(true);
      setWait(60);
    } catch (err) {
      setProblem(err.message || "We couldn't create your account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={embedded ? "w-full" : "min-h-screen bg-background px-4 py-10"}>
      <div className="mx-auto grid w-full max-w-4xl gap-8 md:grid-cols-2 md:items-center">
        <div>
          {!embedded && <Link to="/" className="mb-6 inline-flex items-center gap-2">
            <img src="/lovable-uploads/church-connect-logo-small.webp" alt="" width="36" height="36" className="h-9 w-9 object-contain" />
            <span className="font-display text-lg font-bold text-primary">ChurchConnect</span>
          </Link>}
          <Heading className="font-display text-3xl font-bold text-foreground">Personal Sermon Notes</Heading>
          <p className="mt-2 text-muted-foreground">
            Not part of a church on ChurchConnect yet? Keep your own sermon notes in one place.
          </p>
          <ul className="mt-6 space-y-3">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-sm text-foreground">
                <p.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{p.text}</span>
              </li>
            ))}
          </ul>
          {plan?.is_enabled && (
            <p className="mt-6 text-lg font-semibold text-foreground">
              {plan.trial_days > 0 ? (
                <>
                  {plan.trial_days}-day free trial
                  <span className="ml-2 text-sm font-normal text-muted-foreground">then {formatPlanPrice(plan)}</span>
                </>
              ) : formatPlanPrice(plan)}
            </p>
          )}
        </div>

        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="font-display text-xl">{user ? "Your sermon notes" : "Create your account"}</CardTitle>
            <CardDescription>
              {user
                ? "Open your notes with your existing account."
                : plan?.trial_days > 0
                  ? "Your free trial starts as soon as you confirm your email - no card needed."
                  : "You choose your plan after confirming your email."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : user ? (
              <Button className="w-full" asChild><Link to="/my-notes">Open my notes</Link></Button>
            ) : isLoading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : isError ? (
              <Alert variant="destructive"><AlertDescription>We couldn't load this page. Please try again shortly.</AlertDescription></Alert>
            ) : !plan?.is_enabled ? (
              <Alert>
                <AlertTitle>Not open yet</AlertTitle>
                <AlertDescription>Personal Sermon Notes is not open for new sign-ups right now. Please check back soon.</AlertDescription>
              </Alert>
            ) : done ? (
              <Alert className="border-green-200 bg-green-50 text-green-800">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <AlertTitle>Check your email</AlertTitle>
                <AlertDescription className="space-y-3">
                  <p>
                    We sent a confirmation link to {form.email}.{" "}
                    {plan?.trial_days > 0
                      ? "Open it, then sign in to start your free trial."
                      : "Open it, then sign in to start your plan."}
                  </p>
                  <div>
                    <p className="text-sm">Didn't get it?</p>
                    <Button type="button" size="sm" variant="outline" className="mt-1" onClick={resend} disabled={resending || wait > 0}>
                      {resending ? "Sending..." : wait > 0 ? `Resend in ${wait}s` : "Resend confirmation email"}
                    </Button>
                  </div>
                  {resendNote && <p role="status" className={resendNote.ok ? "text-sm" : "text-sm text-destructive"}>{resendNote.text}</p>}
                </AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="pn-name">Full name</Label>
                  <Input id="pn-name" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} required maxLength={100} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pn-email">Email</Label>
                  <Input id="pn-email" type="email" value={form.email} onChange={(e) => update("email", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pn-password">Password</Label>
                  <div className="relative">
                    <Input id="pn-password" type={showPassword ? "text" : "password"} value={form.password} onChange={(e) => update("password", e.target.value)} required minLength={8} className="pr-10" autoComplete="new-password" />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">At least 8 characters.</p>
                </div>
                {problem && <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert>}
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Please wait..." : "Create account"}
                </Button>
              </form>
            )}
            {!user && <p className="mt-4 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/auth" className="font-medium text-primary hover:underline">Sign in</Link>
            </p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
