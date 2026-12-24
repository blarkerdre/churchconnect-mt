// Emails and texts about pastor appointments (booked, cancelled, details changed).
// Called only by the database after an appointment is saved - never by the app.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { authorIsChurchAdmin, featureDisabled, tenantSuspended } from "../_shared/sender-guard.ts";
import { resolveSmsFrom } from "../_shared/sms-sender.ts";
import { checkSmsQuota } from "../_shared/sms-quota.ts";
import { sendRawManagedEmail } from "../_shared/managed-email.ts";
import { emailSentRecently, smsSentRecently } from "../_shared/notice-dedupe.ts";
import { normalizeCallNumber } from "../_shared/call-bridge.ts";
import { APP_BASE, contactFor, emailContent, formatWhen, recipientsFor, smsText, type ContactRow, type Role } from "./message.ts";

const RequestSchema = z.object({
  appointment_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  event: z.enum(["booked", "cancelled", "updated"]),
  actor_user_id: z.string().uuid().nullable().optional(),
});
const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MEMBER_FIELDS = "id, user_id, first_name, email, phone, email_added_by_leader, phone_added_by_leader";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!(await isAuthorizedScheduler(req, db))) return json({ error: "Unauthorized" }, 401);

    const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { appointment_id, tenant_id, event } = parsed.data;
    const actor = parsed.data.actor_user_id ?? null;

    const { data: appt } = await db.from("pastoral_appointments")
      .select("id, tenant_id, pastor_user_id, pastor_name, member_id, member_name, starts_at, mode, location, video_link, status")
      .eq("id", appointment_id).eq("tenant_id", tenant_id).maybeSingle();
    if (!appt) return json({ error: "Appointment not found" }, 404);
    // The saved record decides what is said, so a stale or repeated call sends nothing wrong.
    if ((event === "cancelled") !== (appt.status === "Cancelled") || (event !== "cancelled" && appt.status !== "Scheduled")) {
      return json({ message: "Nothing to send for this appointment now" });
    }
    if (await tenantSuspended(db, tenant_id)) return json({ message: "Church communications paused" });

    const [{ data: tenant }, { data: memberRow }, { data: pastorRow }, { data: pastorInChurch }, actorIsAdmin] = await Promise.all([
      db.from("tenants").select("name, slug, timezone, settings").eq("id", tenant_id).maybeSingle(),
      db.from("members").select(MEMBER_FIELDS).eq("id", appt.member_id).eq("tenant_id", tenant_id).maybeSingle(),
      db.from("members").select(MEMBER_FIELDS).eq("user_id", appt.pastor_user_id).eq("tenant_id", tenant_id).order("created_at").limit(1).maybeSingle(),
      db.rpc("person_in_tenant", { _user_id: appt.pastor_user_id, _tenant_id: tenant_id }),
      authorIsChurchAdmin(db, actor, tenant_id),
    ]);
    if (!tenant || !memberRow) return json({ message: "Member is no longer in this church" });

    const userIds = [appt.pastor_user_id, memberRow.user_id].filter(Boolean) as string[];
    const { data: profiles } = await db.from("profiles").select("user_id, email, full_name").in("user_id", userIds);
    const accountEmail = (id: string | null | undefined) =>
      (profiles || []).find((p: { user_id: string }) => p.user_id === id)?.email as string | undefined;

    const settings = (tenant.settings as Record<string, unknown> | null) || {};
    const church = (settings.email_sender_name as string) || tenant.name || "Your church";
    const when = formatWhen(appt.starts_at, tenant.timezone || "Europe/London");
    const appUrl = `${APP_BASE}/t/${encodeURIComponent(tenant.slug)}/pastoral-care?tab=appointments`;
    const tell = recipientsFor(event, { pastorUserId: appt.pastor_user_id, memberUserId: memberRow.user_id, actor });

    const people: { role: Role; key: string; row: ContactRow & { id?: string } | null; firstName: string; account: string | undefined }[] = [];
    if (tell.pastor && pastorInChurch) {
      people.push({ role: "pastor", key: appt.pastor_user_id, row: pastorRow, account: accountEmail(appt.pastor_user_id),
        firstName: pastorRow?.first_name || String(appt.pastor_name || "").split(" ")[0] || "Pastor" });
    }
    if (tell.member) {
      people.push({ role: "member", key: memberRow.id, row: memberRow, account: accountEmail(memberRow.user_id), firstName: memberRow.first_name || "" });
    }

    const { data: smsSetting } = await db.from("app_settings").select("value").eq("key", "sms_notifications_enabled").eq("tenant_id", tenant_id).maybeSingle();
    const textsOn = (smsSetting?.value === true || smsSetting === null) && !(await featureDisabled(db, tenant_id, "/sms"));
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY");
    const TWILIO_FROM = Deno.env.get("TWILIO_FROM_NUMBER");
    const smsType = `pastoral-appointment-${event}`;
    const sent = { emails: 0, texts: 0 };

    for (const person of people) {
      const allowLeaderAdded = actorIsAdmin || (!!actor && actor === person.row?.user_id);
      const contact = contactFor(person.row, person.account, allowLeaderAdded);
      const notice = { event, role: person.role, firstName: person.firstName, pastorName: appt.pastor_name, memberName: appt.member_name, when, mode: appt.mode, church };

      const prefix = `pastoral-appt-${event}-${appt.id}-${person.key}-`;
      if (contact.email && !(await emailSentRecently(db, prefix))) {
        const mail = emailContent({ ...notice, location: appt.location, videoLink: appt.video_link, appUrl });
        const messageId = `${prefix}${Date.now()}`;
        try {
          const result = await sendRawManagedEmail({
            supabase: db, to: contact.email, subject: mail.subject, html: mail.html, text: mail.text,
            label: "pastoral-appointment", idempotencyKey: messageId, tenantId: tenant_id, messageId, fromName: church,
          });
          if (result.sent) sent.emails++;
        } catch (err) {
          console.error("[notify-pastoral-appointment] email failed:", err instanceof Error ? err.message : err);
        }
      }

      const phone = textsOn ? normalizeCallNumber(contact.phone) : null;
      if (phone && LOVABLE_API_KEY && TWILIO_API_KEY && TWILIO_FROM && !(await smsSentRecently(db, smsType, appt.id, phone))) {
        try {
          const quota = await checkSmsQuota(db, tenant_id, "sms", 1);
          if (!quota.allowed) { console.warn("[notify-pastoral-appointment] text allowance used up for church", tenant_id); continue; }
          const body = smsText(notice);
          const response = await fetch(`${GATEWAY_URL}/Messages.json`, {
            method: "POST",
            headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "X-Connection-Api-Key": TWILIO_API_KEY, "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              To: phone, From: await resolveSmsFrom(db, tenant_id, phone, TWILIO_FROM), Body: body,
              StatusCallback: `${supabaseUrl}/functions/v1/twilio-webhook`,
            }),
          });
          const data = await response.json().catch(() => ({}));
          await db.from("sms_log").insert({
            sender_id: actor, recipient_phone: phone, recipient_member_id: person.row?.id ?? null, message: body, sms_type: smsType,
            reference_id: appt.id, status: response.ok ? "sent" : "failed", message_sid: data.sid || null,
            error_message: response.ok ? null : (data.message || JSON.stringify(data)), delivery_status: response.ok ? "queued" : null, tenant_id,
          });
          if (response.ok) sent.texts++;
          else console.error(`[notify-pastoral-appointment] text failed [${response.status}]:`, data.message || data);
        } catch (err) {
          console.error("[notify-pastoral-appointment] text error:", err instanceof Error ? err.message : err);
        }
      }
    }
    return json({ success: true, ...sent });
  } catch (error) {
    console.error("notify-pastoral-appointment error:", error);
    return json({ error: "An unexpected error occurred" }, 500);
  }
});
