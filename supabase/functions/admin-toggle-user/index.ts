import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller } } = await supabase.auth.getUser(token);
    if (!caller) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { data: isAdmin } = await supabase.rpc("is_admin", { _user_id: caller.id });
    if (!isAdmin) return new Response(JSON.stringify({ error: "Admin access required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { user_id, disabled, tenant_id } = await req.json();
    if (!user_id || typeof disabled !== "boolean") {
      return new Response(JSON.stringify({ error: "user_id and disabled (boolean) required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Authorization: super_admin OR admin of a tenant the target user belongs to (provided tenant_id required)
    const { data: callerIsSuperAdmin } = await supabase.rpc("has_role", { _user_id: caller.id, _role: "super_admin" });
    if (!callerIsSuperAdmin) {
      if (!tenant_id) {
        return new Response(JSON.stringify({ error: "tenant_id is required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { data: callerIsTenantAdmin } = await supabase.rpc("is_admin", { _user_id: caller.id, _tenant_id: tenant_id });
      if (!callerIsTenantAdmin) {
        return new Response(JSON.stringify({ error: "Admin access required for this tenant" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      // Confirm target user belongs to that tenant
      // Read the saved membership directly so a disabled person can be re-enabled.
      const { data: targetRows } = await supabase.from("tenant_memberships")
        .select("user_id").eq("user_id", user_id).eq("tenant_id", tenant_id).limit(1);
      const targetBelongs = (targetRows?.length ?? 0) > 0;
      if (!targetBelongs) {
        return new Response(JSON.stringify({ error: "Target user is not a member of this tenant" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      // Disabling is account-wide (it blocks sign-in to every church). A church
      // admin may only do this for people who belong to their church alone;
      // anyone who also belongs to another church needs a super-admin.
      const [{ data: otherMemberships }, { data: otherMembers }, { data: otherRoles }] = await Promise.all([
        supabase.from("tenant_memberships").select("tenant_id").eq("user_id", user_id).neq("tenant_id", tenant_id).limit(1),
        supabase.from("members").select("tenant_id").eq("user_id", user_id).neq("tenant_id", tenant_id).limit(1),
        supabase.from("user_roles").select("tenant_id").eq("user_id", user_id).not("tenant_id", "is", null).neq("tenant_id", tenant_id).limit(1),
      ]);
      if ((otherMemberships?.length || 0) > 0 || (otherMembers?.length || 0) > 0 || (otherRoles?.length || 0) > 0) {
        return new Response(JSON.stringify({ error: "This person also belongs to another church, so only a platform super-admin can disable their account. You can remove them from your church instead." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Prevent self-disable
    if (user_id === caller.id) {
      return new Response(JSON.stringify({ error: "Cannot disable your own account" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Prevent non-super-admin from disabling super_admin accounts
    // Stored role, so a disabled super-admin stays protected.
    const { data: targetIsSuperAdmin } = await supabase.rpc("holds_super_admin_role", { _user_id: user_id });
    if (targetIsSuperAdmin && !callerIsSuperAdmin) {
      return new Response(JSON.stringify({ error: "Only super-admins can disable super-admin accounts" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Use ban_duration to disable/enable. "none" unbans, a large duration effectively bans.
    const { error: updateError } = await supabase.auth.admin.updateUserById(user_id, {
      ban_duration: disabled ? "876000h" : "none", // ~100 years ban or unban
    });

    if (updateError) {
      console.error("admin-toggle-user update error:", updateError);
      return new Response(JSON.stringify({ error: "An unexpected error occurred" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ success: true, disabled }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("admin-toggle-user error:", err);
    return new Response(JSON.stringify({ error: "An unexpected error occurred" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
