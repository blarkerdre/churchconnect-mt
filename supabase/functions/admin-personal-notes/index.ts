// Platform admins manage Personal Sermon Notes users (people with no church):
// "refresh" (re-read the plan from Stripe), "cancel" (end at the paid-up date),
// "resume" (undo that), "override" (grant or block access whatever the paid plan says, or remove
// that) and "delete" (stop any plan, then remove the account and its notes).
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { syncPersonalNotes } from "../_shared/personal-notes.ts";
import { deleteProblem, endOfDay, overrideProblem, STOPPABLE } from "./rules.ts";

const Body = z.object({
  action: z.enum(["refresh", "cancel", "resume", "delete", "override"]),
  user_id: z.string().uuid(),
  mode: z.enum(["grant", "block", "clear"]).optional(),
  expires_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-01-31").nullable().optional(),
  reason: z.string().trim().max(300).nullable().optional(),
}).refine((b) => b.action !== "override" || !!b.mode, { path: ["mode"], message: "Choose grant, block or clear" });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    if (!token) return json({ error: "Please sign in." }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: userData, error: userError } = await db.auth.getUser(token);
    const caller = userData?.user;
    if (userError || !caller) return json({ error: "Please sign in." }, 401);

    const isSuper = async (id: string) => {
      const { data } = await db.from("user_roles").select("user_id").eq("user_id", id).eq("role", "super_admin").limit(1);
      return (data || []).length > 0;
    };
    if (!(await isSuper(caller.id))) return json({ error: "Only platform admins can do this." }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request", fields: parsed.error.flatten().fieldErrors }, 400);
    const { action, user_id } = parsed.data;

    // Overrides never touch Stripe: they sit beside the paid plan, so a payment update can't undo them.
    if (action === "override") {
      const mode = parsed.data.mode!;
      const expiresAt = mode === "clear" ? null : endOfDay(parsed.data.expires_on);
      const { data: person } = await db.auth.admin.getUserById(user_id);
      if (!person?.user) return json({ error: "That account no longer exists." }, 404);
      const problem = overrideProblem({ isSelf: user_id === caller.id, isSuperAdmin: await isSuper(user_id), mode, expiresAt });
      if (problem) return json({ error: problem }, 400);
      const { error } = mode === "clear"
        ? await db.from("personal_note_overrides").delete().eq("user_id", user_id)
        : await db.from("personal_note_overrides").upsert({
          user_id, mode, expires_at: expiresAt, reason: parsed.data.reason || null, set_by: caller.id, updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      return json({ ok: true, override: mode === "clear" ? null : { mode, expires_at: expiresAt } });
    }

    const { data: row } = await db.from("personal_note_subscriptions").select("*").eq("user_id", user_id).maybeSingle();
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" }) : null;
    const needsStripe = !!row?.stripe_customer_id;
    if (needsStripe && !stripe) return json({ error: "Payments are not set up yet." }, 503);

    if (action === "refresh") {
      if (!needsStripe) return json({ ok: true, status: row?.status || "none" });
      const saved = await syncPersonalNotes(db, stripe, user_id);
      return json({ ok: true, status: saved?.status || "none" });
    }

    if (action === "cancel" || action === "resume") {
      if (!needsStripe) return json({ error: "This person has no personal plan." }, 400);
      const current = await syncPersonalNotes(db, stripe, user_id);
      if (!current?.stripe_subscription_id || !STOPPABLE.includes(current.status)) {
        return json({ error: "This person has no running personal plan." }, 400);
      }
      await stripe!.subscriptions.update(current.stripe_subscription_id, { cancel_at_period_end: action === "cancel" });
      const saved = await syncPersonalNotes(db, stripe, user_id);
      return json({ ok: true, status: saved?.status || "none", cancel_at_period_end: !!saved?.cancel_at_period_end });
    }

    // delete
    const { data: target } = await db.auth.admin.getUserById(user_id);
    if (!target?.user) return json({ error: "That account no longer exists." }, 404);
    const { count } = await db.from("tenant_memberships").select("user_id", { count: "exact", head: true }).eq("user_id", user_id);
    const [{ data: profile }, { data: pendingOwner }] = await Promise.all([
      db.from("profiles").select("tenant_id").eq("user_id", user_id).maybeSingle(),
      db.from("pending_tenant_owners").select("user_id").eq("user_id", user_id).limit(1),
    ]);
    const problem = deleteProblem({
      isSelf: user_id === caller.id,
      isSuperAdmin: await isSuper(user_id),
      churchCount: count || 0,
      awaitingChurch: !!profile?.tenant_id || (pendingOwner || []).length > 0,
    });
    if (problem) return json({ error: problem }, 400);

    // Stop every running personal plan first, so nobody is charged for an account that is gone.
    let stopped = 0;
    if (needsStripe) {
      const list = await stripe!.subscriptions.list({ customer: row.stripe_customer_id, status: "all", limit: 20 });
      for (const s of list.data) {
        if (s.metadata?.type === "personal_notes" && s.metadata?.user_id === user_id && STOPPABLE.includes(s.status)) {
          await stripe!.subscriptions.cancel(s.id);
          stopped += 1;
        }
      }
    }

    await db.from("personal_note_subscriptions").delete().eq("user_id", user_id);
    await db.from("personal_note_overrides").delete().eq("user_id", user_id);
    await db.from("user_roles").delete().eq("user_id", user_id);
    const { error: deleteError } = await db.auth.admin.deleteUser(user_id);
    if (deleteError) {
      console.error("[admin-personal-notes] delete failed", deleteError.message);
      return json({ error: "The plan was stopped, but the account could not be deleted. Please try again." }, 500);
    }
    return json({ ok: true, deleted: true, plans_stopped: stopped });
  } catch (e) {
    console.error("[admin-personal-notes]", (e as Error).message);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
