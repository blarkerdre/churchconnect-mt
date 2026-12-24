// Sends Pastoral Care emails and texts (cases, life events, appointments).
// deno-lint-ignore-file no-explicit-any
import { featureDisabled } from "./sender-guard.ts";
import { resolveSmsFrom } from "./sms-sender.ts";
import { checkSmsQuota } from "./sms-quota.ts";
import { sendRawManagedEmail } from "./managed-email.ts";
import { emailSentRecently, smsSentRecently } from "./notice-dedupe.ts";
import { normalizeCallNumber } from "./call-bridge.ts";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";

export interface NoticeDelivery {
  contact: { email: string | null; phone: string | null };
  memberId?: string | null;
  actor?: string | null;
  email: { subject: string; html: string; text: string; label: string; prefix: string };
  sms: { body: string; type: string; referenceId: string };
}

/**
 * Sends one person an email and a text about a saved pastoral record.
 * Each goes at most once a day per record and person, texts count towards the
 * church's allowance, and texts are skipped when the church has them switched off.
 */
export async function createNoticeSender(db: any, tenantId: string, church: string, tag: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const { data: smsSetting } = await db.from("app_settings").select("value")
    .eq("key", "sms_notifications_enabled").eq("tenant_id", tenantId).maybeSingle();
  const textsOn = (smsSetting?.value === true || smsSetting === null) && !(await featureDisabled(db, tenantId, "/sms"));
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY");
  const TWILIO_FROM = Deno.env.get("TWILIO_FROM_NUMBER");
  const sent = { emails: 0, texts: 0 };

  async function deliver(d: NoticeDelivery) {
    if (d.contact.email && !(await emailSentRecently(db, d.email.prefix))) {
      const messageId = `${d.email.prefix}${Date.now()}`;
      try {
        const result = await sendRawManagedEmail({
          supabase: db, to: d.contact.email, subject: d.email.subject, html: d.email.html, text: d.email.text,
          label: d.email.label, idempotencyKey: messageId, tenantId, messageId, fromName: church,
        });
        if (result.sent) sent.emails++;
      } catch (err) {
        console.error(`[${tag}] email failed:`, err instanceof Error ? err.message : err);
      }
    }

    const phone = textsOn ? normalizeCallNumber(d.contact.phone) : null;
    if (!phone || !LOVABLE_API_KEY || !TWILIO_API_KEY || !TWILIO_FROM) return;
    if (await smsSentRecently(db, d.sms.type, d.sms.referenceId, phone)) return;
    try {
      const quota = await checkSmsQuota(db, tenantId, "sms", 1);
      if (!quota.allowed) { console.warn(`[${tag}] text allowance used up for church`, tenantId); return; }
      const response = await fetch(`${GATEWAY_URL}/Messages.json`, {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "X-Connection-Api-Key": TWILIO_API_KEY, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          To: phone, From: await resolveSmsFrom(db, tenantId, phone, TWILIO_FROM), Body: d.sms.body,
          StatusCallback: `${supabaseUrl}/functions/v1/twilio-webhook`,
        }),
      });
      const data = await response.json().catch(() => ({}));
      await db.from("sms_log").insert({
        sender_id: d.actor ?? null, recipient_phone: phone, recipient_member_id: d.memberId ?? null, message: d.sms.body,
        sms_type: d.sms.type, reference_id: d.sms.referenceId, status: response.ok ? "sent" : "failed", message_sid: data.sid || null,
        error_message: response.ok ? null : (data.message || JSON.stringify(data)), delivery_status: response.ok ? "queued" : null,
        tenant_id: tenantId,
      });
      if (response.ok) sent.texts++;
      else console.error(`[${tag}] text failed [${response.status}]:`, data.message || data);
    } catch (err) {
      console.error(`[${tag}] text error:`, err instanceof Error ? err.message : err);
    }
  }
  return { deliver, sent };
}
