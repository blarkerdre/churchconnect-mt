// Personal Sermon Notes billing for a signed-in person with no church:
// "status" (refreshes from Stripe), "checkout" (start the plan) and "portal" (manage or cancel).
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { checkoutTrialEnd, overrideInEffect, personalNotesAccess, personalNotesActive, syncPersonalNotes } from "../_shared/personal-notes.ts";

const Body = z.object({ action: z.enum(["status", "checkout", "portal"]) });

const ALLOWED_ORIGINS = [
  "https://churchconnect-mt.lovable.app",
  "https://app.churchmanagementsuite.org",
  "https://id-preview--1edfff3c-782e-429b-b0ad-97087fdfd80e.lovable.app",
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    if (!token) return json({ error: "Please sign in." }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: userData, error: userError } = await db.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user?.email) return json({ error: "Please sign in." }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request", fields: parsed.error.flatten().fieldErrors }, 400);
    const { action } = parsed.data;

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) return json({ error: "Payments are not set up yet." }, 503);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const { data: plan } = await db.from("personal_notes_plan")
      .select("is_enabled, amount_minor, currency, billing_interval, trial_days").eq("id", true).maybeSingle();
    let row = await syncPersonalNotes(db, stripe, user.id);
    const { data: overrideRow } = await db.from("personal_note_overrides").select("mode, expires_at").eq("user_id", user.id).maybeSingle();
    const override = overrideInEffect(overrideRow);
    const planActive = personalNotesActive(row);
    const active = personalNotesAccess(row, overrideRow);

    if (action === "status") {
      return json({
        plan,
        active,
        plan_active: planActive,
        // The admin's note about why is never sent to the person.
        override: override ? { mode: override, expires_at: overrideRow?.expires_at || null } : null,
        subscription: row ? {
          status: row.status,
          current_period_end: row.current_period_end,
          cancel_at_period_end: row.cancel_at_period_end,
          has_stripe_subscription: !!row.stripe_subscription_id,
        } : null,
        has_billing_account: !!row?.stripe_customer_id,
      });
    }

    const reqOrigin = req.headers.get("origin") || "";
    const origin = ALLOWED_ORIGINS.includes(reqOrigin) ? reqOrigin : "https://app.churchmanagementsuite.org";

    if (action === "portal") {
      if (!row?.stripe_customer_id) return json({ error: "You have no personal plan to manage yet." }, 400);
      const portal = await stripe.billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: `${origin}/my-notes` });
      return json({ url: portal.url });
    }

    // checkout
    if (!plan?.is_enabled) return json({ error: "Personal Sermon Notes is not open for new subscribers right now." }, 403);
    if (!user.email_confirmed_at) return json({ error: "Please confirm your email address first." }, 403);
    if (override === "block") return json({ error: "An administrator has paused your personal plan, so you can't subscribe right now." }, 403);
    const hasStripePlan = !!row?.stripe_subscription_id && (planActive || ["past_due", "unpaid", "incomplete"].includes(row?.status || ""));
    if (hasStripePlan) {
      return json({ error: "You already have a personal plan. Use Manage plan instead." }, 409);
    }

    let customerId = row?.stripe_customer_id as string | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id, type: "personal_notes" } });
      customerId = customer.id;
      const { error } = await db.from("personal_note_subscriptions")
        .upsert({ user_id: user.id, stripe_customer_id: customerId }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
    }

    const meta = { type: "personal_notes", user_id: user.id };
    const trialEnd = checkoutTrialEnd(row);
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: plan.currency,
          unit_amount: plan.amount_minor,
          product_data: { name: "Personal Sermon Notes" },
          recurring: { interval: plan.billing_interval === "year" ? "year" : "month" },
        },
      }],
      metadata: meta,
      subscription_data: { metadata: meta, ...(trialEnd ? { trial_end: trialEnd } : {}) },
      success_url: `${origin}/my-notes?payment=success`,
      cancel_url: `${origin}/my-notes?payment=cancelled`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error("[personal-notes-billing]", (e as Error).message);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
