// Trusted saved-record notices only; recipients and wording never come from callers.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { authorIsChurchAdmin, featureDisabled, tenantSuspended } from "../_shared/sender-guard.ts";
import { APP_BASE, contactFor, noticeEmail, type ContactRow } from "../_shared/pastoral-notice.ts";
import { normalizeCallNumber } from "../_shared/call-bridge.ts";
import { notificationSentRecently } from "../_shared/notice-dedupe.ts";
import { createNoticeSender } from "../_shared/pastoral-notice-sender.ts";
import { EVENTS, followupNotice, noticeRecipients, isOverdue, type NoticeEvent } from "./message.ts";

const Schema = z.union([
  z.object({ task: z.literal("reminders") }),
  z.object({ followup_id: z.string().uuid().optional(), record_id: z.string().uuid().optional(), tenant_id: z.string().uuid(),
    event: z.enum(EVENTS).default("assigned"), actor_user_id: z.string().uuid().nullable().optional(), status: z.string().max(40).nullable().optional() })
    .refine(b => !!(b.record_id || b.followup_id), "Record required"),
]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const FIELDS = "id, user_id, first_name, email, phone, email_added_by_leader, phone_added_by_leader";

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!(await isAuthorizedScheduler(req, db)) && authenticateCronRequest(req)) return json({ error: "Unauthorized" }, 401);
    const parsed = Schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
    const totals = { emails: 0, texts: 0 };

    async function send(id: string, tenantId: string, event: NoticeEvent, actor: string | null, expectedStatus?: string | null) {
      const referral = event.startsWith("referral_");
      const { data: record, error } = await db.from(referral ? "followup_referrals" : "followups").select("*")
        .eq("id", id).eq("tenant_id", tenantId).maybeSingle();
      if (error) throw error;
      if (!record) return false;
      if (expectedStatus && expectedStatus !== record.status) return true; // stale job
      if (event === "overdue" && !isOverdue(record.status, record.due_date, new Date().toISOString().slice(0,10))) return true;
      if (await tenantSuspended(db, tenantId) || await featureDisabled(db, tenantId, "/followups")) return true;
      const ids = noticeRecipients(event, record, actor);
      // Derive team recipients from church assignments, never from editable bell rows.
      if (event === "created") {
        const [{ data: leaders }, { data: team }] = await Promise.all([
          db.from("unit_leader_assignments").select("user_id,unit_name").eq("tenant_id",tenantId),
          db.from("members").select("user_id,church_unit").eq("tenant_id",tenantId).not("user_id","is",null),
        ]);
        for (const person of [...(leaders || []).filter(p => p.unit_name?.toLowerCase().replace(/[^a-z]/g,"") === "followup"),
          ...(team || []).filter(p => /follow[- ]up/i.test(p.church_unit || ""))]) {
          if (person.user_id && person.user_id !== actor && !ids.includes(person.user_id)) ids.push(person.user_id);
        }
      }
      const { data: tenant } = await db.from("tenants").select("name,slug,settings").eq("id",tenantId).maybeSingle();
      if (!tenant) return true;
      const church = tenant.settings?.email_sender_name || tenant.name || "Your church";
      const sender = await createNoticeSender(db, tenantId, church, "notify-followup-assignment");
      const actorIsAdmin = await authorIsChurchAdmin(db, actor, tenantId);
      for (const userId of ids.slice(0,50)) {
        const { data: belongs } = await db.rpc("person_in_tenant", { _user_id: userId, _tenant_id: tenantId });
        if (!belongs) continue;
        const [{ data: member }, { data: profile }] = await Promise.all([
          db.from("members").select(FIELDS).eq("tenant_id",tenantId).eq("user_id",userId).maybeSingle(),
          db.from("profiles").select("email,full_name").eq("user_id",userId).maybeSingle(),
        ]);
        const contact = contactFor(member as ContactRow, profile?.email, actorIsAdmin || actor === userId);
        if (contact.email) {
          const { count, error: capError } = await db.from("email_send_log").select("id",{count:"exact",head:true})
            .eq("tenant_id",tenantId).eq("recipient_email",contact.email).eq("status","sent")
            .gte("created_at",new Date(Date.now()-86400000).toISOString());
          if (capError || (count || 0) >= 3) contact.email = null;
        }
        // Automatic alerts must not bombard the same phone: five texts per day, any wording.
        if (contact.phone) {
          const { count, error: capError } = await db.from("sms_log").select("id",{count:"exact",head:true})
            .eq("tenant_id",tenantId).eq("recipient_phone",normalizeCallNumber(contact.phone) || "invalid")
            .gte("created_at",new Date(Date.now()-86400000).toISOString()).neq("status","failed");
          if (capError || (count || 0) >= 5) contact.phone = null;
        }
        if (event === "overdue" && !(await notificationSentRecently(db,userId,"followup",id))) {
          const { error: bellError } = await db.from("notifications").insert({user_id:userId,tenant_id:tenantId,title:"Overdue follow-up reminder",message:"Please open Follow-ups to review your overdue task.",type:"general",reference_id:id,reference_type:"followup"});
          if (bellError) throw bellError;
        }
        const firstName = member?.first_name || profile?.full_name?.split(" ")[0] || "";
        const n = followupNotice(event, record.status, record.due_date || null);
        const mail = noticeEmail({ church, firstName, ...n, footer: "This is an automated Follow-ups notice.",
          button: { href: `${APP_BASE}/t/${encodeURIComponent(tenant.slug)}/followups`, label: "Open Follow-ups" } });
        const key = `${event}${event === "status_changed" ? `-${record.status.toLowerCase().replace(/[^a-z]/g,"-")}` : ""}`;
        await sender.deliver({ contact, memberId: member?.id, actor,
          email: { subject:n.heading, ...mail, label:"followup-notice", prefix:`followup-${key}-${id}-${userId}-` },
          sms: { body:n.sms, type:`followup-${key}`, referenceId:id } });
      }
      totals.emails += sender.sent.emails; totals.texts += sender.sent.texts;
      return true;
    }

    if ("task" in parsed.data) {
      // Stable keyset pages ensure growing churches do not lose overdue tasks beyond the API row cap.
      let after = "00000000-0000-0000-0000-000000000000";
      while (true) {
        const { data: rows, error } = await db.from("followups").select("id,tenant_id,due_date,status")
          .in("status",["Pending","In Progress"]).lt("due_date",new Date().toISOString().slice(0,10))
          .not("assigned_to","is",null).gt("id",after).order("id").limit(100);
        if (error) throw error;
        if (!rows?.length) break;
        for (const row of rows) await send(row.id,row.tenant_id,"overdue",null);
        after = rows[rows.length-1].id;
      }
    } else {
      const b = parsed.data;
      if (!(await send(b.record_id || b.followup_id!, b.tenant_id,b.event,b.actor_user_id || null,b.status))) return json({error:"Record not found"},404);
    }
    return json({ success:true,...totals });
  } catch (error) {
    console.error("notify-followup-assignment:",error);
    return json({error:"Unable to deliver follow-up notices"},500);
  }
});
