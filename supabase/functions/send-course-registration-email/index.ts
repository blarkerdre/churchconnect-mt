import * as React from "npm:react@18.3.1";
import { renderAsync } from "npm:@react-email/components@0.0.22";
import { sendLovableEmail } from "npm:@lovable.dev/email-js";
import { createClient } from "npm:@supabase/supabase-js@2";
import { WoFBICourseRegistrationEmail } from "../_shared/email-templates/wofbi-course-registration.tsx";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_NAME = "mychurchconnect";
const SENDER_DOMAIN = "notify.app.churchmanagementsuite.org";
const FROM_DOMAIN = "notify.app.churchmanagementsuite.org";
const ROOT_DOMAIN = "app.churchmanagementsuite.org";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const apiKey = Deno.env.get("LOVABLE_API_KEY");

    // Accept either a valid user JWT (gateway-verified) or the service role key
    // (used when invoked server-to-server from other edge functions).
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Authorization: allow service-role server-to-server calls, OR an authenticated
    // tenant admin. Admin-only for this flow (no self-send). The caller is
    // verified BEFORE any database lookup so unknown callers learn nothing.
    const isServiceRole = authHeader === `Bearer ${serviceRoleKey}`;
    let callerId: string | null = null;
    if (!isServiceRole) {
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
      const anonClient = createClient(Deno.env.get("SUPABASE_URL")!, anonKey, {
        global: { headers: { Authorization: authHeader } },
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: userData, error: userErr } = await anonClient.auth.getUser();
      if (userErr || !userData?.user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      callerId = userData.user.id;
    }
    const forbidden = () => new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

    const body = await req.json();
    let { email, first_name, course_name, tenant_id, registration_id, student_number } = body ?? {};

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      serviceRoleKey,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    // If registration_id supplied, load canonical data from DB (preferred admin flow)
    let registrationEmail: string | null = null;
    let registrationRow: { id: string; tenant_id: string; student_number: string | null } | null = null;
    if (registration_id && typeof registration_id === "string") {
      const { data: reg, error: regErr } = await supabase
        .from("course_registrations")
        .select("id, tenant_id, student_number, member_id, course_id, members(first_name, email), exam_titles:course_id(name)")
        .eq("id", registration_id)
        .maybeSingle();
      if (regErr || !reg) {
        if (!isServiceRole) return forbidden();
        return new Response(JSON.stringify({ error: "Registration not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!isServiceRole) {
        const { data: isAdmin } = await supabase.rpc("is_admin", {
          _user_id: callerId,
          _tenant_id: reg.tenant_id,
        });
        if (!isAdmin) return forbidden();
      }
      const memberRow = Array.isArray((reg as any).members) ? (reg as any).members[0] : (reg as any).members;
      const courseRow = Array.isArray((reg as any).exam_titles) ? (reg as any).exam_titles[0] : (reg as any).exam_titles;
      registrationEmail = typeof memberRow?.email === "string" && memberRow.email.trim() ? memberRow.email : null;
      email = registrationEmail ?? email;
      first_name = memberRow?.first_name ?? first_name;
      course_name = courseRow?.name ?? course_name;
      tenant_id = reg.tenant_id;
      student_number = reg.student_number ?? null;
      registrationRow = { id: reg.id, tenant_id: reg.tenant_id, student_number: reg.student_number };
    }

    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const normalizedEmail = normalizeEmail(email);

    if (!isServiceRole && registrationRow && !registrationEmail) {
      // Signed-in callers may only email the address saved on the member record.
      return new Response(JSON.stringify({ error: "This person has no email address saved. Add one to their member record first." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!isServiceRole && !registrationRow) {
      // Admin callers must reference a registration so the recipient comes from the database.
      return new Response(JSON.stringify({ error: "registration_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    // Fetch tenant sender name
    let senderName = SITE_NAME;
    if (tenant_id) {
      const { data: tenantRow } = await supabase
        .from("tenants")
        .select("name, settings")
        .eq("id", tenant_id)
        .single();
      if (tenantRow) {
        const s = tenantRow.settings as Record<string, unknown> | null;
        senderName = (s?.email_sender_name as string) || tenantRow.name || senderName;
      }
    }

    // Resolve tenant slug for tenant-scoped URL
    let tenantSiteUrl = `https://${ROOT_DOMAIN}`;
    if (tenant_id) {
      const { data: tenantSlugRow } = await supabase
        .from("tenants")
        .select("slug")
        .eq("id", tenant_id)
        .maybeSingle();
      if (tenantSlugRow?.slug) {
        tenantSiteUrl = `https://${ROOT_DOMAIN}/t/${tenantSlugRow.slug}`;
      }
    }

    const templateProps = {
      firstName: first_name || "Friend",
      courseName: course_name || "Bible School Course",
      siteUrl: tenantSiteUrl,
      tenantName: senderName,
      studentNumber: student_number || null,
    };

    const [html, text] = await Promise.all([
      renderAsync(React.createElement(WoFBICourseRegistrationEmail, templateProps)),
      renderAsync(React.createElement(WoFBICourseRegistrationEmail, templateProps), {
        plainText: true,
      })
    ]);

    const messageId = crypto.randomUUID();

    if (!apiKey) {
      console.error("Missing LOVABLE_API_KEY");
      await supabase.from("email_send_log").insert({
        message_id: messageId,
        template_name: "course-registration",
        recipient_email: normalizedEmail,
        status: "failed",
        error_message: "Missing LOVABLE_API_KEY",
        ...(tenant_id ? { tenant_id } : {}),
      });
      return new Response(JSON.stringify({ error: "Server configuration error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    try {
      await sendLovableEmail(
        {
          to: normalizedEmail,
          from: `"${senderName.replace(/"/g, '')}" <noreply@${FROM_DOMAIN}>`,
          sender_domain: SENDER_DOMAIN,
          subject: `Registration Confirmed: ${course_name || "Bible School Course"}`,
          html,
          text,
          purpose: "transactional",
          label: "course-registration",
          message_id: messageId,
          idempotency_key: messageId,
        },
        { apiKey, sendUrl: Deno.env.get("LOVABLE_SEND_URL") },
      );

      await supabase.from("email_send_log").insert({
        message_id: messageId,
        template_name: "course-registration",
        recipient_email: normalizedEmail,
        status: "sent",
        ...(tenant_id ? { tenant_id } : {}),
      });

      if (registrationRow) {
        const { error: stampErr } = await supabase
          .from("course_registrations")
          .update({ registration_email_sent_at: new Date().toISOString() })
          .eq("id", registrationRow.id)
          .eq("tenant_id", registrationRow.tenant_id);
        if (stampErr) console.error("Failed to stamp registration_email_sent_at:", stampErr);
      }

      console.log("Course registration email sent", { messageId, course_name });

      return new Response(JSON.stringify({ success: true, message_id: messageId }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (sendErr) {
      const errMsg = sendErr instanceof Error ? sendErr.message : String(sendErr);
      console.error("Failed to send course registration email", { error: errMsg });
      await supabase.from("email_send_log").insert({
        message_id: messageId,
        template_name: "course-registration",
        recipient_email: normalizedEmail,
        status: "failed",
        error_message: errMsg.slice(0, 1000),
        ...(tenant_id ? { tenant_id } : {}),
      });
      return new Response(JSON.stringify({ error: "Failed to send email" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (err) {
    console.error("Send course registration email error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
