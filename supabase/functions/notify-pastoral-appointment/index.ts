// Emails and texts about pastor appointments (booked, cancelled, details changed) and their reminders.
// Called only by the database after an appointment is saved, or by the hourly reminder job - never by the app.
// deno-lint-ignore-file no-explicit-any
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { authorIsChurchAdmin, tenantSuspended } from "../_shared/sender-guard.ts";
import { createNoticeSender } from "../_shared/pastoral-notice-sender.ts";
import {
  APP_BASE, contactFor, emailContent, formatWhen, recipientsFor, remindersDue, smsText,
  type AppointmentEvent, type ContactRow, type Role,
} from "./message.ts";

const NoticeSchema = z.object({
  appointment_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  event: z.enum(["booked", "cancelled", "updated"]),
  actor_user_id: z.string().uuid().nullable().optional(),
});
const ReminderSchema = z.object({ task: z.literal("reminders") });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MEMBER_FIELDS = "id, user_id, first_name, email, phone, email_added_by_leader, phone_added_by_leader";

/** Sends one appointment's notice. The saved record decides what is said, so a stale or repeated call sends nothing wrong. */
export async function sendAppointmentNotice(db: any, appointmentId: string, tenantId: string, event: AppointmentEvent, actor: string | null) {
  const reminder = event === "reminder_day" || event === "reminder_hour";
  let { data: appt } = await db.from("pastoral_appointments")
    .select("id, tenant_id, pastor_user_id, pastor_name, member_id, member_name, starts_at, mode, location, video_link, status")
    .eq("id", appointmentId).eq("tenant_id", tenantId).maybeSingle();
  let publicBooking = false;
  if (!appt) {
    const { data } = await db.from("pastoral_public_appointments").select("*").eq("id", appointmentId).eq("tenant_id", tenantId).maybeSingle();
    appt = data;
    publicBooking = !!data;
  }
  if (!appt) return { status: 404, body: { error: "Appointment not found" } };
  if ((event === "cancelled") !== (appt.status === "Cancelled") || (event !== "cancelled" && appt.status !== "Scheduled")
    || (reminder && new Date(appt.starts_at).getTime() <= Date.now())) {
    return { status: 200, body: { message: "Nothing to send for this appointment now" } };
  }
  if (await tenantSuspended(db, tenantId)) return { status: 200, body: { message: "Church communications paused" } };

  const [{ data: tenant }, { data: memberRow }, { data: pastorRow }, { data: pastorInChurch }, actorIsAdmin] = await Promise.all([
    db.from("tenants").select("name, slug, timezone, settings").eq("id", tenantId).maybeSingle(),
    appt.member_id ? db.from("members").select(MEMBER_FIELDS).eq("id", appt.member_id).eq("tenant_id", tenantId).maybeSingle() : Promise.resolve({ data: null }),
    db.from("members").select(MEMBER_FIELDS).eq("user_id", appt.pastor_user_id).eq("tenant_id", tenantId).order("created_at").limit(1).maybeSingle(),
    db.rpc("person_in_tenant", { _user_id: appt.pastor_user_id, _tenant_id: tenantId }),
    authorIsChurchAdmin(db, actor, tenantId),
  ]);
  if (!tenant || (!memberRow && !publicBooking)) return { status: 200, body: { message: "Member is no longer in this church" } };

  const recipientRow = publicBooking ? { id: appt.member_id || undefined, user_id: memberRow?.user_id || null,
    first_name: appt.member_name, email: appt.email, phone: appt.phone } : memberRow;
  const userIds = [appt.pastor_user_id, recipientRow.user_id].filter(Boolean) as string[];
  const { data: profiles } = await db.from("profiles").select("user_id, email, full_name").in("user_id", userIds);
  const accountEmail = (id: string | null | undefined) =>
    (profiles || []).find((p: { user_id: string }) => p.user_id === id)?.email as string | undefined;

  const settings = (tenant.settings as Record<string, unknown> | null) || {};
  const church = (settings.email_sender_name as string) || tenant.name || "Your church";
  const when = formatWhen(appt.starts_at, tenant.timezone || "Europe/London");
  const appUrl = `${APP_BASE}/t/${encodeURIComponent(tenant.slug)}/pastoral-care?tab=appointments`;
  const tell = recipientsFor(event, { pastorUserId: appt.pastor_user_id, memberUserId: recipientRow.user_id, actor });

  const people: { role: Role; key: string; userId: string | null; row: ContactRow | null; firstName: string; account: string | undefined }[] = [];
  if (tell.pastor && pastorInChurch) {
    people.push({ role: "pastor", key: appt.pastor_user_id, userId: appt.pastor_user_id, row: pastorRow, account: accountEmail(appt.pastor_user_id),
      firstName: pastorRow?.first_name || String(appt.pastor_name || "").split(" ")[0] || "Pastor" });
  }
  if (tell.member) {
    people.push({ role: "member", key: publicBooking ? appt.id : memberRow.id, userId: recipientRow.user_id, row: recipientRow, account: publicBooking ? undefined : accountEmail(memberRow.user_id), firstName: recipientRow.first_name || "" });
  }

  if (reminder) {
    // Booked, cancelled and changed appointments get their bell alert from the database; reminders get it here.
    const bells = people.filter((p) => p.userId).map((p) => ({
      user_id: p.userId, tenant_id: tenantId, type: "pastoral_care", reference_id: appt.id, reference_type: "pastoral_appointments",
      title: event === "reminder_day" ? "Appointment tomorrow" : "Appointment starts soon",
      message: `${when} with ${p.role === "pastor" ? appt.member_name : appt.pastor_name}`,
    }));
    if (bells.length) {
      const { error } = await db.from("notifications").insert(bells);
      if (error) console.error("[notify-pastoral-appointment] reminder bell failed:", error.message);
    }
  }

  const sender = await createNoticeSender(db, tenantId, church, "notify-pastoral-appointment");
  const slug = event.replace("_", "-");
  for (const person of people) {
    const allowLeaderAdded = (publicBooking && person.role === "member") || actorIsAdmin || (!!actor && actor === person.row?.user_id);
    const notice = { event, role: person.role, firstName: person.firstName, pastorName: appt.pastor_name, memberName: appt.member_name, when, mode: appt.mode, church };
    const recipientUrl = publicBooking && person.role === "member" ? `${APP_BASE}/t/${encodeURIComponent(tenant.slug)}/book-appointment` : appUrl;
    const mail = emailContent({ ...notice, location: appt.location, videoLink: appt.video_link, appUrl: recipientUrl });
    await sender.deliver({
      contact: contactFor(person.row, person.account, allowLeaderAdded), memberId: person.row?.id ?? null, actor,
      email: { ...mail, label: "pastoral-appointment", prefix: `pastoral-appt-${event}-${appt.id}-${person.key}-` },
      sms: { body: publicBooking && person.role === "member" ? smsText(notice).replace(/church app/g, "booking page") : smsText(notice), type: `pastoral-appointment-${slug}`, referenceId: appt.id },
    });
  }
  return { status: 200, body: { success: true, ...sender.sent } };
}

/** Hourly job: finds appointments due a reminder and sends each one once. */
async function sendDueReminders(db: any) {
  const now = new Date();
  const { data: original, error } = await db.from("pastoral_appointments")
    .select("id, tenant_id, starts_at, created_at")
    .eq("status", "Scheduled").gt("starts_at", now.toISOString())
    .lte("starts_at", new Date(now.getTime() + 25 * 60 * 60 * 1000).toISOString())
    .order("starts_at").limit(500);
  if (error) throw error;
  const { data: publicUpcoming, error: publicError } = await db.from("pastoral_public_appointments")
    .select("id, tenant_id, starts_at, created_at").eq("status", "Scheduled").gt("starts_at", now.toISOString())
    .lte("starts_at", new Date(now.getTime() + 25 * 60 * 60 * 1000).toISOString()).order("starts_at").limit(500);
  if (publicError) throw publicError;
  let reminders = 0;
  for (const appt of [...(original || []), ...(publicUpcoming || [])]) {
    for (const kind of remindersDue(appt.starts_at, appt.created_at, now)) {
      // Saving the row first claims the reminder, so two runs can never both send it.
      const { error: claimError } = await db.from((publicUpcoming || []).some((p: any) => p.id === appt.id) ? "pastoral_public_reminders" : "pastoral_appointment_reminders")
        .insert({ appointment_id: appt.id, tenant_id: appt.tenant_id, kind });
      if (claimError) {
        if (claimError.code !== "23505") console.error("[notify-pastoral-appointment] reminder not claimed:", claimError.message);
        continue;
      }
      try {
        await sendAppointmentNotice(db, appt.id, appt.tenant_id, `reminder_${kind}`, null);
        reminders++;
      } catch (err) {
        console.error("[notify-pastoral-appointment] reminder failed:", err instanceof Error ? err.message : err);
      }
    }
  }
  return { success: true, reminders };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // Trusted callers only: the hourly reminder schedule or the database's saved-record job.
    if (authenticateCronRequest(req) !== null && !(await isAuthorizedScheduler(req, db))) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => null);
    if (ReminderSchema.safeParse(body).success) return json(await sendDueReminders(db));

    const parsed = NoticeSchema.safeParse(body);
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { appointment_id, tenant_id, event } = parsed.data;
    const result = await sendAppointmentNotice(db, appointment_id, tenant_id, event, parsed.data.actor_user_id ?? null);
    return json(result.body, result.status);
  } catch (error) {
    console.error("notify-pastoral-appointment error:", error);
    return json({ error: "An unexpected error occurred" }, 500);
  }
});
