import { createClient } from "npm:@supabase/supabase-js@2";
import { sendLoggedTemplateEmail, sendRawManagedEmail } from "../_shared/managed-email.ts";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Tells platform admins about a new church, only once its owner has proven their email.
// Welcome email for the new church owner, sent only once their address is confirmed.
async function sendOwnerWelcome(admin: any, tenantId: string) {
  const { data: tenant } = await admin.from("tenants").select("id, name, slug").eq("id", tenantId).maybeSingle();
  if (!tenant) return false;
  const { data: owner } = await admin.from("tenant_memberships").select("user_id").eq("tenant_id", tenantId).eq("role", "owner").limit(1).maybeSingle();
  if (!owner?.user_id) return false;
  const { data: ownerUser } = await admin.auth.admin.getUserById(owner.user_id);
  const email = ownerUser?.user?.email;
  if (!email || !ownerUser.user.email_confirmed_at) return false;
  const { data: profile } = await admin.from("profiles").select("full_name").eq("user_id", owner.user_id).maybeSingle();
  try {
    await sendLoggedTemplateEmail({
      supabase: admin,
      templateName: "tenant-welcome",
      to: email,
      idempotencyKey: `tenant-welcome-${tenant.id}`,
      tenantId: tenant.id,
      templateData: {
        name: profile?.full_name || email,
        churchName: tenant.name,
        slug: tenant.slug,
        loginUrl: `https://app.churchmanagementsuite.org/t/${tenant.slug}/auth`,
      },
    });
    return true;
  } catch (e) {
    console.error("Failed to send welcome email:", (e as Error).message);
    return false;
  }
}

async function notifyPlatformAdmins(admin: any, tenantId: string) {
  const { data: tenant } = await admin.from("tenants").select("id, name, slug, created_at").eq("id", tenantId).maybeSingle();
  if (!tenant) return false;
  const { data: owner } = await admin.from("tenant_memberships").select("user_id").eq("tenant_id", tenantId).eq("role", "owner").limit(1).maybeSingle();
  if (!owner?.user_id) return false;
  const { data: ownerUser } = await admin.auth.admin.getUserById(owner.user_id);
  if (!ownerUser?.user?.email_confirmed_at) return false;
  const { data: ownerProfile } = await admin.from("profiles").select("full_name, email").eq("user_id", owner.user_id).maybeSingle();
  const ownerEmail = ownerUser.user.email || ownerProfile?.email || "";
  const { data: superAdminRoles } = await admin.from("user_roles").select("user_id").eq("role", "super_admin").is("tenant_id", null);
  const ids = (superAdminRoles || []).map((r: any) => r.user_id).filter((uid: string) => uid !== owner.user_id);
  if (ids.length === 0) return true;
  const { data: adminProfiles } = await admin.from("profiles").select("email").in("user_id", ids);
  for (const profile of adminProfiles || []) {
    if (!profile.email) continue;
    try {
      await sendLoggedTemplateEmail({
        supabase: admin,
        templateName: "new-tenant-notification",
        to: profile.email,
        idempotencyKey: `new-tenant-notify-${tenant.id}-${profile.email}`,
        tenantId: tenant.id,
        templateData: {
          churchName: tenant.name,
          slug: tenant.slug,
          adminName: ownerProfile?.full_name || ownerEmail,
          adminEmail: ownerEmail,
          createdAt: tenant.created_at || new Date().toISOString(),
        },
      });
    } catch (e) {
      console.error("Failed to notify super admin:", (e as Error).message);
    }
  }
  return true;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return new Response(JSON.stringify({ error: "Invalid request" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Trusted follow-up job, sent by the database once the new owner confirms their email.
    if ((body as any).task === "owner_confirmed") {
      if (!(await isAuthorizedScheduler(req, admin))) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const tenantId = String((body as any).tenant_id || "");
      if (!UUID_RE.test(tenantId)) {
        return new Response(JSON.stringify({ error: "Invalid church" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      await sendOwnerWelcome(admin, tenantId);
      const notified = await notifyPlatformAdmins(admin, tenantId);
      return new Response(JSON.stringify({ success: true, notified }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const {
      church_name,
      slug,
      admin_email,
      admin_password,
      admin_full_name,
      timezone,
      logo_url,
      features,
    } = body as any;

    // Validate required fields
    if (!church_name || !slug || !admin_email || !admin_password) {
      return new Response(
        JSON.stringify({
          error: "church_name, slug, admin_email, and admin_password are required",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Validate slug format & length
    if (!/^[a-z0-9-]+$/.test(slug) || slug.length < 3 || slug.length > 40) {
      return new Response(
        JSON.stringify({ error: "Slug must be 3-40 characters of lowercase letters, numbers, and hyphens" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Reject reserved slugs
    const RESERVED_SLUGS = new Set([
      "admin", "api", "auth", "app", "www", "t", "onboard", "landing",
      "public", "static", "assets", "settings", "dashboard", "system",
    ]);
    if (RESERVED_SLUGS.has(slug)) {
      return new Response(
        JSON.stringify({ error: "This slug is reserved. Please choose a different one." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate church_name, email, password
    if (typeof church_name !== "string" || church_name.trim().length < 2 || church_name.length > 120) {
      return new Response(
        JSON.stringify({ error: "Church name must be between 2 and 120 characters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (typeof admin_email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin_email) || admin_email.length > 255) {
      return new Response(
        JSON.stringify({ error: "A valid admin email is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (typeof admin_password !== "string" || admin_password.length < 10 || admin_password.length > 200) {
      return new Response(
        JSON.stringify({ error: "Admin password must be at least 10 characters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check slug uniqueness
    const { data: existing } = await admin
      .from("tenants")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (existing) {
      return new Response(
        JSON.stringify({ error: "This slug is already taken. Please choose a different one." }),
        {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 1. Create auth user or reuse existing
    let userId: string;
    await admin.from("tenant_owner_provisioning").upsert({
      email: String(admin_email).toLowerCase(),
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    const { data: newUser, error: userError } = await admin.auth.admin.createUser({
      email: admin_email,
      password: admin_password,
      // The owner must prove the mailbox is theirs before the first sign-in.
      email_confirm: false,
      user_metadata: { full_name: admin_full_name || admin_email },
    });

    await admin.from("tenant_owner_provisioning").delete().eq("email", String(admin_email).toLowerCase());

    if (userError) {
      if (userError.message?.includes("already been registered")) {
        // SECURITY: never silently assign an existing user as owner of a new
        // tenant they didn't authorize. The answer on screen is the same as for a
        // new address, so this page cannot be used to find out who has an account;
        // the real owner of the mailbox is told by email instead (once a day at most).
        try {
          const day = new Date().toISOString().slice(0, 10);
          const signInUrl = "https://app.churchmanagementsuite.org/auth";
          await sendRawManagedEmail({
            supabase: admin,
            to: String(admin_email).toLowerCase(),
            label: "account-exists",
            idempotencyKey: `account-exists-${String(admin_email).toLowerCase()}-${day}`,
            subject: "You already have an account",
            html: `<p>Hello,</p><p>Someone tried to register a new church with this email address, but it already has an account, so no church was created.</p><p>If this was you, <a href="${signInUrl}">sign in</a> with your existing account, or register the church with a different email address.</p><p>If this wasn't you, you can ignore this email. Nothing has changed.</p>`,
            text: `Someone tried to register a new church with this email address, but it already has an account, so no church was created.\n\nIf this was you, sign in at ${signInUrl} with your existing account, or register the church with a different email address.\n\nIf this wasn't you, you can ignore this email. Nothing has changed.`,
          });
        } catch (e) {
          console.error("register-tenant: account-exists notice failed:", (e as Error).message);
        }
        return new Response(
          JSON.stringify({ success: true, slug }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.error("register-tenant: createUser failed:", userError);
      return new Response(
        JSON.stringify({ error: "An unexpected error occurred" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    userId = newUser.user.id;

    // 2. Build disabled_features array from feature toggles
    // Features map: key -> route path
    const featureRouteMap: Record<string, string> = {
      sms_enabled: "/communications",
      exams_enabled: "/exam-management",
      transportation: "/transportation",
      pastoral_care: "/pastoral-care",
      wsf_enabled: "/wsf",
    };

    const disabledFeatures: string[] = [];
    if (features) {
      for (const [key, route] of Object.entries(featureRouteMap)) {
        if (features[key] === false) {
          disabledFeatures.push(route);
        }
      }
    }

    // 3. Create tenant
    const { data: tenant, error: tenantError } = await admin
      .from("tenants")
      .insert({
        name: church_name,
        slug,
        timezone: timezone || "Europe/London",
        logo_url: logo_url || null,
        created_by: userId,
        settings: {
          features: features || {},
          disabled_features: disabledFeatures,
        },
        setup_complete: true,
      })
      .select("id")
      .single();

    if (tenantError) {
      console.error("register-tenant: tenant insert failed:", tenantError);
      await admin.auth.admin.deleteUser(userId);
      return new Response(
        JSON.stringify({ error: "An unexpected error occurred" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 4. The owner role is granted by the database only once this email address is
    // confirmed (handle_user_email_confirmed), so an unproven address holds no powers.
    const { error: pendingErr } = await admin.from("pending_tenant_owners").insert({
      tenant_id: tenant.id,
      user_id: userId,
    });
    if (pendingErr) {
      console.error("register-tenant: pending owner insert failed:", pendingErr.message);
      await admin.from("tenants").delete().eq("id", tenant.id);
      await admin.auth.admin.deleteUser(userId);
      return new Response(
        JSON.stringify({ error: "An unexpected error occurred" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6. Update profile (created by handle_new_user trigger) with tenant_id
    await admin.from("profiles").update({
      full_name: admin_full_name || admin_email,
      tenant_id: tenant.id,
    }).eq("user_id", userId);

    // 7. Seed app_settings with disabled_features for this tenant
    if (disabledFeatures.length > 0) {
      await admin.from("app_settings").insert({
        key: "disabled_features",
        value: disabledFeatures,
        tenant_id: tenant.id,
        updated_by: userId,
      });
    }

    // 8. Send the confirmation email
    const loginUrl = `https://app.churchmanagementsuite.org/t/${slug}/auth`;
    // Confirmation link for the new account (same email normal sign-ups receive).
    try {
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
      const pub = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
      const { error: confirmErr } = await pub.auth.resend({ type: "signup", email: admin_email, options: { emailRedirectTo: loginUrl } });
      if (confirmErr) console.error("register-tenant: confirmation email failed:", confirmErr.message);
    } catch (e) {
      console.error("register-tenant: confirmation email failed:", (e as Error).message);
    }
    // The welcome email is sent only after the address is confirmed (the
    // "owner_confirmed" job), so nobody can aim it at someone else's inbox.

    // 9. Platform admins are told about the new church after the owner confirms
    // their email (the "owner_confirmed" job above), not on an unproven request.

    return new Response(
      // Same shape whether or not the address already had an account.
      JSON.stringify({ success: true, slug }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Tenant registration error:", err);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});