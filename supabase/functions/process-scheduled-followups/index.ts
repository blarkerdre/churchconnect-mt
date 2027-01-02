import { pickSmsFromSettings } from "../_shared/sms-sender.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { sendLoggedTemplateEmail } from "../_shared/managed-email.ts";
import { assertSmsQuota, QuotaExceededError } from "../_shared/sms-quota.ts";
import { validateOutboundUrl, validateMethod } from "../_shared/url-validator.ts";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { authorMayMessageFollowup, followupEmailLimitProblem } from "./rules.ts";
import { scheduledSmsContentProblem, callerMfaSatisfied, tenantSuspended, SUSPENDED_MESSAGE, authorIsChurchAdmin, followupSmsLastDay, FOLLOWUP_DAILY_SMS_LIMIT, smsSentBySenderLastDay, NON_ADMIN_DAILY_SMS_LIMIT } from "../_shared/sender-guard.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const TWILIO_GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";
const AT_SMS_URL = "https://api.africastalking.com/version1/messaging";
const TERMII_SMS_URL = "https://api.ng.termii.com/api/sms/send";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabase = createClient(supabaseUrl, serviceKey);

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch (_e) { body = {}; }
    const requestedId = typeof body.message_id === "string" ? body.message_id : null;

    // Scheduler / internal service callers, or an authenticated user asking to
    // dispatch one specific message they can see (the "Send Now" button).
    let allowedId: string | null = null;
    if (!(await isAuthorizedScheduler(req, supabase))) {
      const authHeader = req.headers.get("Authorization") || "";
      if (!requestedId || !authHeader.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: caller } } = await userClient.auth.getUser();
      if (!caller) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Same two-step verification rule as sending a text directly.
      if (!(await callerMfaSatisfied(supabaseUrl, anonKey, authHeader))) {
        return new Response(JSON.stringify({ error: "Two-step verification is required to send messages" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: visible, error: visibleErr } = await userClient
        .from("followup_scheduled_messages")
        .select("id, tenant_id, created_by")
        .eq("id", requestedId)
        .maybeSingle();
      if (visibleErr || !visible) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Only the person who wrote the message, or a church admin, may send it now.
      if (visible.created_by !== caller.id && !(await authorIsChurchAdmin(supabase, caller.id, visible.tenant_id))) {
        return new Response(JSON.stringify({ error: "Only the person who wrote this message or a church admin can send it" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      allowedId = requestedId;
    }

    // Fetch due scheduled messages
    let query = supabase
      .from("followup_scheduled_messages")
      .select("*")
      .eq("status", "scheduled");

    if (allowedId) {
      query = query.eq("id", allowedId);
    } else {
      query = query.lte("scheduled_at", new Date().toISOString()).limit(50);
      if (requestedId) query = query.eq("id", requestedId);
    }

    const { data: messages, error: fetchErr } = await query;

    if (fetchErr) {
      console.error("Failed to fetch scheduled messages:", fetchErr);
      return new Response(JSON.stringify({ error: "An unexpected error occurred" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!messages || messages.length === 0) {
      return new Response(JSON.stringify({ processed: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    let sent = 0;
    let failed = 0;
    const errors: string[] = [];


    for (const msg of messages) {
      try {
        // Always send to the person on the linked follow-up, never to a
        // phone number or email typed into the scheduled message row.
        const { data: fu } = await supabase
          .from("followups")
          .select("member_id, tenant_id, assigned_to, created_by")
          .eq("id", msg.followup_id)
          .maybeSingle();
        if (!fu?.member_id || !msg.tenant_id || fu.tenant_id !== msg.tenant_id) {
          throw new Error("Follow-up recipient could not be verified");
        }
        // A non-admin author may only message people on follow-ups that are
        // assigned to them or that they created (checked again at send time).
        if (!authorMayMessageFollowup(msg.created_by ?? null, fu, await authorIsChurchAdmin(supabase, msg.created_by ?? null, msg.tenant_id))) {
          throw new Error("The author is no longer assigned to this follow-up");
        }
        const { data: person } = await supabase
          .from("members")
          .select("first_name, last_name, phone, email, phone_added_by_leader, email_added_by_leader")
          .eq("id", fu.member_id)
          .eq("tenant_id", msg.tenant_id)
          .maybeSingle();
        if (!person) throw new Error("Follow-up recipient could not be verified");
        // A phone number or email typed in by a non-admin (and not yet confirmed
        // by an admin or the member) can only be used by a church admin's message.
        if ((msg.channel === "sms" && person.phone_added_by_leader) ||
            (msg.channel === "email" && person.email_added_by_leader)) {
          if (!(await authorIsChurchAdmin(supabase, msg.created_by ?? null, msg.tenant_id))) {
            throw new Error("This person's contact details need to be confirmed by a church admin first");
          }
        }
        msg.member_id = fu.member_id;
        msg.recipient_phone = person.phone || null;
        msg.recipient_email = person.email || null;
        msg.recipient_name = [person.first_name, person.last_name].filter(Boolean).join(" ") || msg.recipient_name;

        // Resolve church name for placeholder replacement
        let churchName = "our church";
        if (msg.tenant_id) {
          const { data: tenantData } = await supabase
            .from("tenants").select("name").eq("id", msg.tenant_id).single();
          if (tenantData?.name) churchName = tenantData.name;
        }
        // Replace placeholders
        msg.message = (msg.message || "")
          .replace(/\{name\}/gi, msg.recipient_name || "there")
          .replace(/\{church\}/gi, churchName);
        if (msg.subject) {
          msg.subject = msg.subject
            .replace(/\{name\}/gi, msg.recipient_name || "there")
            .replace(/\{church\}/gi, churchName);
        }

        // Suspended churches can't send messages until billing is sorted.
        if (await tenantSuspended(supabase, msg.tenant_id)) throw new Error(SUSPENDED_MESSAGE);

        if (msg.channel === "sms") {
          const contentProblem = await scheduledSmsContentProblem(supabase, msg.message, msg.created_by ?? null, msg.tenant_id);
          if (contentProblem) throw new Error(contentProblem);
          // Bound how often one person can be texted about a follow-up, and how
          // many follow-up texts a non-admin author can send per day.
          if ((await followupSmsLastDay(supabase, msg.followup_id, msg.tenant_id)) >= FOLLOWUP_DAILY_SMS_LIMIT) {
            throw new Error(`This person has already had ${FOLLOWUP_DAILY_SMS_LIMIT} follow-up texts today. Try again tomorrow.`);
          }
          if (!(await authorIsChurchAdmin(supabase, msg.created_by ?? null, msg.tenant_id))) {
            if (!msg.created_by || (await smsSentBySenderLastDay(supabase, msg.created_by, msg.tenant_id)) >= NON_ADMIN_DAILY_SMS_LIMIT) {
              throw new Error(`The author has reached the limit of ${NON_ADMIN_DAILY_SMS_LIMIT} texts a day.`);
            }
          }
          await assertSmsQuota(supabase, msg.tenant_id, "sms", 1);
          await sendSms(msg, supabase, supabaseUrl);
        } else if (msg.channel === "email") {
          const contentProblem = await scheduledSmsContentProblem(supabase, `${msg.subject || ""}\n${msg.message || ""}`, msg.created_by ?? null, msg.tenant_id, "emails");
          if (contentProblem) throw new Error(contentProblem);
          // Same bounds as follow-up texts: per follow-up for everyone, per day for non-admins.
          {
            const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const sentEmails = () => supabase.from("followup_scheduled_messages")
              .select("id", { count: "exact", head: true })
              .eq("tenant_id", msg.tenant_id).eq("channel", "email").eq("status", "sent").gte("sent_at", since);
            const [forFollowup, byAuthor, authorIsAdmin] = await Promise.all([
              sentEmails().eq("followup_id", msg.followup_id),
              msg.created_by ? sentEmails().eq("created_by", msg.created_by) : Promise.resolve({ count: Number.MAX_SAFE_INTEGER, error: null }),
              authorIsChurchAdmin(supabase, msg.created_by ?? null, msg.tenant_id),
            ]);
            // If the counts can't be read, don't send.
            if (forFollowup.error || byAuthor.error) throw new Error("Could not check today's follow-up email limits");
            const limitProblem = followupEmailLimitProblem({
              sentForFollowupLastDay: forFollowup.count ?? 0,
              sentByAuthorLastDay: byAuthor.count ?? 0,
              authorIsAdmin,
            });
            if (limitProblem) throw new Error(limitProblem);
          }
          await sendEmail(msg, supabase, supabaseUrl);
        } else {
          throw new Error("Unknown message channel");
        }

        await supabase
          .from("followup_scheduled_messages")
          .update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("id", msg.id);
        sent++;
      } catch (err) {
        // Phone numbers never go back to the caller or into the saved error text.
        const errorMsg = (err instanceof Error ? err.message : "Unknown error")
          .replace(/\+?\d[\d\s().-]{6,}\d/g, "[number hidden]");
        console.error(`Failed to send message ${msg.id}:`, errorMsg);

        await supabase
          .from("followup_scheduled_messages")
          .update({ status: "failed", error_message: errorMsg, updated_at: new Date().toISOString() })
          .eq("id", msg.id);
        failed++;
        errors.push(errorMsg);
      }
    }

    console.log(`Processed ${messages.length} scheduled followup messages: ${sent} sent, ${failed} failed`);

    return new Response(
      JSON.stringify({ processed: messages.length, sent, failed, errors }),

      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("process-scheduled-followups error:", error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function sendSms(
  msg: any,
  supabase: any,
  supabaseUrl: string
) {
  // Get tenant settings for provider
  let smsProvider = "twilio";
  let tenantSettings: Record<string, unknown> = {};
  if (msg.tenant_id) {
    const { data: tenantRow } = await supabase
      .from("tenants")
      .select("settings")
      .eq("id", msg.tenant_id)
      .single();
    if (tenantRow?.settings) {
      tenantSettings = tenantRow.settings as Record<string, unknown>;
      smsProvider = (tenantSettings.sms_provider as string) || "twilio";
    }
  }

  // Normalize phone
  let phone = (msg.recipient_phone || "").replace(/[\s\-\(\)\.]/g, "");
  if (/^0[1-9]\d{9,10}$/.test(phone)) phone = "+44" + phone.slice(1);
  if (!phone.startsWith("+")) phone = "+" + phone;
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
    throw new Error("This person has no valid phone number on file");
  }

  let messageSid: string | null = null;

  if (smsProvider === "custom") {
    // Custom provider
    const { data: customConfigRow } = await supabase
      .from("app_settings")
      .select("value, updated_by")
      .eq("tenant_id", msg.tenant_id)
      .eq("key", "custom_sms_provider_config")
      .maybeSingle();
    const customConfig = customConfigRow?.value as Record<string, string> | null;
    if (!customConfig?.endpoint) throw new Error("Custom SMS provider not configured");
    // Only use a custom text-message provider a platform super-admin set up.
    // Church admins cannot point texts (and members' numbers) at their own address.
    let approved = false;
    if (customConfigRow?.updated_by) {
      const { data: approverIsSuper } = await supabase.rpc("has_role", {
        _user_id: customConfigRow.updated_by,
        _role: "super_admin",
      });
      approved = approverIsSuper === true;
    }
    if (!approved) throw new Error("This church's custom text-message provider hasn't been approved by the platform team yet.");

    let bodyStr = (customConfig.body_template || "")
      .replace(/\{\{to\}\}/g, phone)
      .replace(/\{\{message\}\}/g, msg.message)
      .replace(/\{\{from\}\}/g, customConfig.sender_id || "");

    const headers: Record<string, string> = {};
    if (customConfig.content_type) headers["Content-Type"] = customConfig.content_type;
    if (customConfig.auth_header && customConfig.auth_value) {
      headers[customConfig.auth_header] = customConfig.auth_value;
    }

    const validatedUrl = validateOutboundUrl(customConfig.endpoint);
    const validatedMethod = validateMethod(customConfig.method);
    const response = await fetch(validatedUrl.toString(), {
      method: validatedMethod,
      headers,
      body: bodyStr,
      redirect: "manual",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Custom provider error (${response.status}): ${JSON.stringify(data)}`);
    }
    messageSid = data.id || data.message_id || data.sid || null;

  } else if (smsProvider === "africastalking") {
    const { data: credData } = await supabase
      .from("app_settings")
      .select("key, value")
      .eq("tenant_id", msg.tenant_id)
      .in("key", ["africastalking_api_key", "africastalking_username", "africastalking_sender_id"]);
    const creds: Record<string, string> = {};
    (credData || []).forEach((r: any) => { creds[r.key] = r.value || ""; });

    if (!creds.africastalking_api_key || !creds.africastalking_username) {
      throw new Error("Africa's Talking credentials not configured");
    }

    const params = new URLSearchParams({
      username: creds.africastalking_username,
      to: phone,
      message: msg.message,
      ...(creds.africastalking_sender_id ? { from: creds.africastalking_sender_id } : {}),
    });

    const response = await fetch(AT_SMS_URL, {
      method: "POST",
      headers: {
        apiKey: creds.africastalking_api_key,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(`Africa's Talking error: ${JSON.stringify(data)}`);
    const recipient = data.SMSMessageData?.Recipients?.[0];
    if (recipient?.status !== "Success") {
      throw new Error(`Africa's Talking: ${recipient?.status || JSON.stringify(data)}`);
    }
    messageSid = recipient.messageId || null;

  } else if (smsProvider === "termii") {
    const { data: credData } = await supabase
      .from("app_settings")
      .select("key, value")
      .eq("tenant_id", msg.tenant_id)
      .in("key", ["termii_api_key", "termii_sender_id"]);
    const creds: Record<string, string> = {};
    (credData || []).forEach((r: any) => { creds[r.key] = r.value || ""; });

    if (!creds.termii_api_key) throw new Error("Termii API key not configured");

    const response = await fetch(TERMII_SMS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: creds.termii_api_key,
        to: phone.replace("+", ""),
        from: creds.termii_sender_id || "N-Alert",
        sms: msg.message,
        type: "plain",
        channel: "generic",
      }),
    });
    const data = await response.json();
    if (!response.ok || data.code !== "ok") {
      throw new Error(`Termii error: ${data.message || JSON.stringify(data)}`);
    }
    messageSid = data.message_id || null;

  } else {
    // Twilio (default)
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY") || Deno.env.get("TWILIO_API_KEY_1");
    if (!TWILIO_API_KEY) throw new Error("TWILIO_API_KEY not configured");

    const TWILIO_FROM = Deno.env.get("TWILIO_FROM_NUMBER");
    if (!TWILIO_FROM) throw new Error("TWILIO_FROM_NUMBER not configured");

    const fromNumber = pickSmsFromSettings(tenantSettings, phone, TWILIO_FROM);

    const webhookUrl = `${supabaseUrl}/functions/v1/twilio-webhook`;
    const params = new URLSearchParams({
      To: phone,
      From: fromNumber,
      Body: msg.message,
      StatusCallback: webhookUrl,
    });

    const response = await fetch(`${TWILIO_GATEWAY_URL}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": TWILIO_API_KEY,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(`Twilio error: ${data.message || JSON.stringify(data)}`);
    }
    messageSid = data.sid || null;
  }

  // Log to sms_log
  await supabase.from("sms_log").insert({
    sender_id: msg.created_by,
    recipient_phone: phone,
    recipient_member_id: msg.member_id,
    message: msg.message,
    sms_type: "followup",
    reference_id: msg.followup_id,
    status: "sent",
    channel: "sms",
    message_sid: messageSid,
    delivery_status: "queued",
    ...(msg.tenant_id ? { tenant_id: msg.tenant_id } : {}),
  });
}

async function sendEmail(
  msg: any,
  supabase: any,
  supabaseUrl: string
) {
    // Resolve church name from tenant
  let churchName = "ChurchConnect";
  if (msg.tenant_id) {
    const { data: tenant } = await supabase
      .from("tenants")
      .select("name")
      .eq("id", msg.tenant_id)
      .single();
    if (tenant?.name) churchName = tenant.name;
  }

  // Replace placeholders in message
  let finalMessage = msg.message;
  finalMessage = finalMessage.replace(/\{name\}/gi, msg.recipient_name || "there");
  finalMessage = finalMessage.replace(/\{church\}/gi, churchName);

  // Resolve followup type
  let followupType = "";
  if (msg.followup_id) {
    const { data: followup } = await supabase
      .from("followups")
      .select("followup_type")
      .eq("id", msg.followup_id)
      .single();
    if (followup?.followup_type) followupType = followup.followup_type;
  }

  // Name the person who wrote it, so the email can't pass as an anonymous notice.
  let senderName = "";
  if (msg.created_by) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", msg.created_by)
      .maybeSingle();
    senderName = String(prof?.full_name || "").replace(/[\u0000-\u001F\u007F<>]/g, "").trim().slice(0, 120);
  }

  // Send via managed email helper.
  const result = await sendLoggedTemplateEmail({
    supabase,
    templateName: "followup-reminder",
    to: msg.recipient_email,
    tenantId: msg.tenant_id,
    templateData: {
      recipientName: msg.recipient_name || "",
      churchName,
      message: msg.message,
      followupType,
      senderName,
    },
  });

  if (!result.sent) {
    throw new Error("Email send failed: recipient has unsubscribed or bounced");
  }
}
