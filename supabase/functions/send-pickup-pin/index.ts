// Sends the Children's Church pickup code to the adults linked to the
// children the caller has just checked in (in-app notification only).
// The code and the children's names are never taken on trust from the
// request: the code must match a check-in this caller recorded in the last
// few minutes, and the names come from the saved records.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { PIN_WINDOW_MINUTES, allowedRecipientIds, checkinsMatchingPin } from "./rules.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const Body = z.object({
  tenant_id: z.string().uuid(),
  pin: z.string().regex(/^\d{6}$/, "PIN must be 6 digits"),
  recipient_member_ids: z.array(z.string().uuid()).min(1).max(10),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { tenant_id, pin, recipient_member_ids } = parsed.data;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Unauthorized" }, 401);
    const { data: ures } = await admin.auth.getUser(token);
    const caller = ures?.user;
    if (!caller) return json({ error: "Unauthorized" }, 401);

    const [{ data: isCcWorker }, { data: isAdmin }] = await Promise.all([
      admin.rpc("is_children_church_member", { _user_id: caller.id, _tenant_id: tenant_id }),
      admin.rpc("is_admin", { _user_id: caller.id, _tenant_id: tenant_id }),
    ]);
    if (!isCcWorker && !isAdmin) return json({ error: "Forbidden" }, 403);

    // The code must belong to a check-in this caller has just recorded.
    const since = new Date(Date.now() - PIN_WINDOW_MINUTES * 60_000).toISOString();
    const { data: recent, error: recentErr } = await admin
      .from("child_checkins")
      .select("id, child_id, dropoff_parent_member_id")
      .eq("tenant_id", tenant_id)
      .eq("dropoff_worker_user_id", caller.id)
      .eq("status", "checked_in")
      .gte("dropoff_at", since)
      .order("dropoff_at", { ascending: false })
      .limit(50);
    if (recentErr) throw recentErr;
    const recentRows = recent || [];
    let confirmed: unknown = [];
    if (recentRows.length) {
      const { data: ids, error: matchErr } = await admin.rpc("checkins_matching_pin", {
        _checkin_ids: recentRows.map((c: { id: string }) => c.id),
        _pin: pin,
      });
      if (matchErr) throw matchErr;
      confirmed = ids;
    }
    const checkins = checkinsMatchingPin(recentRows, confirmed);
    if (checkins.length === 0) {
      return json({ error: "This code does not match a check-in you have just recorded." }, 403);
    }
    const childIds = Array.from(new Set(checkins.map((c) => c.child_id)));

    // Names and linked adults come from the saved records.
    const [{ data: kids, error: kidsErr }, { data: guardians, error: gErr }] = await Promise.all([
      admin.from("children").select("id, first_name, primary_guardian_member_id").eq("tenant_id", tenant_id).in("id", childIds),
      admin.from("child_guardians").select("member_id").eq("tenant_id", tenant_id).in("child_id", childIds),
    ]);
    if (kidsErr) throw kidsErr;
    if (gErr) throw gErr;

    const linked = [
      ...(kids || []).map((k: { primary_guardian_member_id: string | null }) => k.primary_guardian_member_id),
      ...(guardians || []).map((g: { member_id: string | null }) => g.member_id),
      ...checkins.map((c) => c.dropoff_parent_member_id),
    ].filter((v): v is string => !!v);
    const recipientIds = allowedRecipientIds(recipient_member_ids, linked);

    const { data: recipients, error: recErr } = recipientIds.length
      ? await admin.from("members").select("id, user_id").eq("tenant_id", tenant_id).in("id", recipientIds)
      : { data: [], error: null };
    if (recErr) throw recErr;

    const childNames = (kids || []).map((k: { first_name: string }) => k.first_name).join(", ").slice(0, 120) || "your child";
    const title = `Pickup code for ${childNames}`;
    const userIds = Array.from(new Set((recipients || []).map((r: { user_id: string | null }) => r.user_id).filter(Boolean))) as string[];

    // Do not send the same code notice again for this check-in.
    let alreadyTold = new Set<string>();
    if (userIds.length) {
      const { data: sent, error: sentErr } = await admin
        .from("notifications")
        .select("user_id")
        .eq("tenant_id", tenant_id)
        .eq("reference_type", "children_church")
        .eq("title", title)
        .gte("created_at", since)
        .in("user_id", userIds);
      if (sentErr) throw sentErr;
      alreadyTold = new Set((sent || []).map((s: { user_id: string }) => s.user_id));
    }

    const rows = userIds
      .filter((id) => !alreadyTold.has(id))
      .map((user_id) => ({
        user_id,
        tenant_id,
        title,
        message: `Your pickup PIN is ${pin}. Show this at pickup. Do not share.`,
        type: "children_church",
        reference_type: "children_church",
      }));

    let notified = 0;
    const errors: Array<{ member_id: string; channel: string; error: string }> = [];
    if (rows.length) {
      const { error: nErr } = await admin.from("notifications").insert(rows);
      if (nErr) errors.push({ member_id: "*", channel: "in_app", error: "Could not save the notification" });
      else notified = rows.length;
    }

    return json({ notified: notified + alreadyTold.size, recipients: recipientIds.length, errors });
  } catch (err) {
    console.error("send-pickup-pin error:", (err as Error)?.message || err);
    return json({ error: "Could not send the pickup code" }, 500);
  }
});
