// Emails and texts about pastoral cases and life events (the bell alert is saved by the database).
// Called only by the database after a record is saved - never by the app.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { authorIsChurchAdmin, tenantSuspended } from "../_shared/sender-guard.ts";
import { APP_BASE, contactFor, noticeEmail, type ContactRow } from "../_shared/pastoral-notice.ts";
import { createNoticeSender } from "../_shared/pastoral-notice-sender.ts";
import { EVENTS, recordNotice, stateAllows, type RecordKind, type Role } from "./message.ts";

const RequestSchema = z.object({
  kind: z.enum(["case", "life_event"]),
  record_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  event: z.string().max(40),
  actor_user_id: z.string().uuid().nullable().optional(),
}).refine((b) => EVENTS[b.kind].includes(b.event), { message: "Unknown notice", path: ["event"] });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MEMBER_FIELDS = "id, user_id, first_name, email, phone, email_added_by_leader, phone_added_by_leader";
const MAX_RECIPIENTS = 50;
const norm = (v: string | null | undefined) => (v || "").replace(/\s+/g, "").toLowerCase();
const slug = (v: string | null | undefined) => (v || "").toLowerCase().replace(/[^a-z]+/g, "-");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!(await isAuthorizedScheduler(req, db))) return json({ error: "Unauthorized" }, 401);

    const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { record_id, tenant_id, event } = parsed.data;
    const kind = parsed.data.kind as RecordKind;
    const actor = parsed.data.actor_user_id ?? null;

    // Who is told is worked out here from the saved record, never taken from the caller.
    const people: { userId: string; role: Role }[] = [];
    const add = (userId: string | null | undefined, role: Role) => {
      if (userId && userId !== actor && !people.some((p) => p.userId === userId)) people.push({ userId, role });
    };
    let details: Record<string, unknown> = {};
    let stateKey = "";

    if (kind === "case") {
      const { data: record } = await db.from("pastoral_care")
        .select("id, member_id, created_by, assigned_to, care_type, subject, status, created_at")
        .eq("id", record_id).eq("tenant_id", tenant_id).maybeSingle();
      if (!record) return json({ error: "Record not found" }, 404);
      // A life event's own notices cover its linked case.
      if (record.care_type === "Life Event" || !stateAllows(kind, event, record.status)) return json({ message: "Nothing to send for this record now" });
      if (event === "new_request") {
        if (Date.now() - new Date(record.created_at).getTime() > 24 * 60 * 60 * 1000) return json({ message: "Nothing to send for this record now" });
        const { data: leaders } = await db.from("unit_leader_assignments").select("user_id, unit_name").eq("tenant_id", tenant_id);
        for (const l of leaders || []) {
          if (norm(l.unit_name) === "pastoralcare" && l.user_id !== record.assigned_to) add(l.user_id, "leader");
        }
      } else {
        add(record.created_by, "requester");
        if (record.member_id) {
          const { data: member } = await db.from("members").select("user_id").eq("id", record.member_id).eq("tenant_id", tenant_id).maybeSingle();
          add(member?.user_id, "requester");
        }
        stateKey = slug(record.status);
      }
      details = { status: record.status, careType: record.care_type, subject: record.subject };
    } else {
      const { data: record } = await db.from("life_event_requests")
        .select("id, created_by, subtype, subject_name, event_date, stage, route_user_ids, assigned_owner_id, assigned_pastor_ids")
        .eq("id", record_id).eq("tenant_id", tenant_id).maybeSingle();
      if (!record) return json({ error: "Record not found" }, 404);
      if (!stateAllows(kind, event, record.stage)) return json({ message: "Nothing to send for this record now" });
      const pastorIds: string[] = record.assigned_pastor_ids || [];
      let pastorNames: string[] = [];
      if (event === "submitted") {
        for (const id of record.route_user_ids || []) add(id, "approver");
      } else if (event === "awaiting_altar") {
        const { data: altar } = await db.rpc("altar_ministry_user_ids", { _tenant_id: tenant_id });
        for (const id of (altar as string[] | null) || []) add(id, "altar");
      } else if (event === "rejected") {
        add(record.created_by, "requester");
      } else {
        add(record.created_by, "requester");
        for (const id of [record.assigned_owner_id, ...pastorIds]) add(id, "team");
        if (pastorIds.length) {
          const { data: names } = await db.from("profiles").select("full_name").in("user_id", pastorIds);
          pastorNames = (names || []).map((p: { full_name: string | null }) => p.full_name || "").filter(Boolean);
        }
      }
      details = { subtype: record.subtype, subjectName: record.subject_name, eventDate: record.event_date, pastorNames };
    }

    if (people.length === 0) return json({ message: "Nobody to tell" });
    if (await tenantSuspended(db, tenant_id)) return json({ message: "Church communications paused" });

    const userIds = people.slice(0, MAX_RECIPIENTS).map((p) => p.userId);
    const [{ data: tenant }, { data: profiles }, { data: memberRows }, actorIsAdmin] = await Promise.all([
      db.from("tenants").select("name, slug, settings").eq("id", tenant_id).maybeSingle(),
      db.from("profiles").select("user_id, email, full_name").in("user_id", userIds),
      db.from("members").select(MEMBER_FIELDS).eq("tenant_id", tenant_id).in("user_id", userIds).order("created_at"),
      authorIsChurchAdmin(db, actor, tenant_id),
    ]);
    if (!tenant) return json({ message: "Church not found" });

    const settings = (tenant.settings as Record<string, unknown> | null) || {};
    const church = (settings.email_sender_name as string) || tenant.name || "Your church";
    const appUrl = `${APP_BASE}/t/${encodeURIComponent(tenant.slug)}/pastoral-care${kind === "life_event" ? `?tab=events&event=${record_id}` : ""}`;
    const sender = await createNoticeSender(db, tenant_id, church, "notify-pastoral-record");

    for (const userId of userIds) {
      const role = people.find((p) => p.userId === userId)!.role;
      // Only people who still belong to this church are told.
      const { data: inChurch } = await db.rpc("person_in_tenant", { _user_id: userId, _tenant_id: tenant_id });
      if (!inChurch) continue;
      const row = ((memberRows || []) as ContactRow[]).find((m) => m.user_id === userId) || null;
      const profile = (profiles || []).find((p: { user_id: string }) => p.user_id === userId) as { email?: string; full_name?: string } | undefined;
      const firstName = row?.first_name || String(profile?.full_name || "").split(" ")[0] || "";
      const notice = recordNotice({ kind, event, role, firstName, church, ...details });
      const mail = noticeEmail({
        church, firstName, heading: notice.heading, intro: notice.intro, rows: notice.rows, note: notice.note,
        footer: "This is an automated notice from Pastoral Care.", button: { href: appUrl, label: "Open Pastoral Care" },
      });
      const key = `${kind}-${event}${stateKey ? `-${stateKey}` : ""}`;
      await sender.deliver({
        contact: contactFor(row, profile?.email, actorIsAdmin || actor === userId),
        memberId: row?.id ?? null, actor,
        email: { subject: notice.heading, html: mail.html, text: mail.text, label: "pastoral-record", prefix: `pastoral-${key}-${record_id}-${userId}-` },
        sms: { body: notice.sms, type: `pastoral-${key}`, referenceId: record_id },
      });
    }
    return json({ success: true, ...sender.sent });
  } catch (error) {
    console.error("notify-pastoral-record error:", error);
    return json({ error: "An unexpected error occurred" }, 500);
  }
});
