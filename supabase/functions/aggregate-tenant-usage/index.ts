import { resolveSmsUnitPrice } from "../_shared/sms-quota.ts";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { periodsToRun, unbilledOverage, type Period } from "./overage.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Works out this month's usage per church per metric, compares it with the
// church's pricing plan, saves tenant_usage_counters, and leaves one pending
// tenant_overage_charges row per metric holding only the extra units that have
// not been billed yet. Runs daily on a schedule; a platform admin can also run it.

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Trusted schedule, or a signed-in platform admin pressing "Refresh usage".
    const trusted = (await isAuthorizedScheduler(req, admin)) || !authenticateCronRequest(req);
    if (!trusted) {
      const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
      const { data: who } = token ? await admin.auth.getUser(token) : { data: null as any };
      const userId = who?.user?.id;
      if (!userId) return json({ error: "Unauthorized" }, 401);
      const { data: isSuper } = await admin.rpc("has_role", { _user_id: userId, _role: "super_admin" });
      if (!isSuper) return json({ error: "Forbidden" }, 403);
    }

    const { data: tenants } = await admin.from("tenants").select("id, name, pricing_plan_id, sms_unit_price_override, billing_currency");
    const { data: plans } = await admin.from("pricing_plans").select("*");
    const planMap = Object.fromEntries((plans || []).map((p: any) => [p.id, p]));

    const metrics: Array<{
      key: string;
      includedField: string;
      overagePriceField: string;
      allowField: string;
      /** Not counted for a month that has already ended (it is a snapshot, not a total). */
      snapshot?: boolean;
      count: (tenantId: string, period: Period) => Promise<number>;
    }> = [
      {
        key: "sms",
        includedField: "included_sms",
        overagePriceField: "overage_price_sms",
        allowField: "allow_overage_sms",
        count: async (tid, p) => {
          const { count } = await admin.from("sms_log")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tid).gte("created_at", p.start.toISOString()).lt("created_at", p.next.toISOString());
          return count || 0;
        },
      },
      {
        key: "email",
        includedField: "included_email",
        overagePriceField: "overage_price_email",
        allowField: "allow_overage_email",
        count: async (tid, p) => {
          const { count } = await admin.from("email_send_log")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tid).gte("created_at", p.start.toISOString()).lt("created_at", p.next.toISOString());
          return count || 0;
        },
      },
      {
        key: "member",
        includedField: "included_members",
        overagePriceField: "overage_price_member",
        allowField: "allow_overage_member",
        snapshot: true,
        count: async (tid) => {
          const { count } = await admin.from("members")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tid);
          return count || 0;
        },
      },
    ];

    const results: any[] = [];

    for (const period of periodsToRun(new Date())) {
      for (const t of tenants || []) {
        const plan = t.pricing_plan_id ? planMap[t.pricing_plan_id] : null;
        for (const m of metrics) {
          if (period.closed && m.snapshot) continue;
          const used = await m.count(t.id, period);
          const included = plan ? Number(plan[m.includedField] || 0) : 0;
          const unitPrice = m.key === "sms"
            ? resolveSmsUnitPrice(t.sms_unit_price_override, plan?.[m.overagePriceField], plan?.currency, t.billing_currency)
            : (plan ? Number(plan[m.overagePriceField] || 0) : 0);
          let creditsUsed = 0;
          if (m.key === "sms") {
            const { data: led } = await admin.from("sms_credit_ledger").select("delta")
              .eq("tenant_id", t.id).eq("reason", "send")
              .gte("created_at", period.start.toISOString()).lt("created_at", period.next.toISOString());
            creditsUsed = (led || []).reduce((a: number, r: any) => a - Number(r.delta || 0), 0);
          }
          const allowOverage = plan ? Boolean(plan[m.allowField]) : false;
          const currency = t.billing_currency || plan?.currency || "GBP";

          const overageUnits = Math.max(0, used - included - creditsUsed);
          const overageAmount = allowOverage ? overageUnits * unitPrice : 0;

          const { error: counterError } = await admin.from("tenant_usage_counters").upsert(
            {
              tenant_id: t.id,
              period_start: period.ps,
              period_end: period.pe,
              metric: m.key,
              used,
              included,
              overage_units: overageUnits,
              overage_amount: overageAmount,
              currency,
            },
            { onConflict: "tenant_id,period_start,metric" },
          );
          if (counterError) throw counterError;

          // Units already sent for payment (card or invoice) for this month.
          const { data: billedRows, error: billedError } = await admin.from("tenant_overage_charges")
            .select("quantity")
            .eq("tenant_id", t.id).eq("period_start", period.ps)
            .eq("metric", m.key).neq("status", "pending");
          if (billedError) throw billedError;
          const billedUnits = (billedRows || []).reduce((a: number, r: any) => a + Number(r.quantity || 0), 0);
          const due = unbilledOverage({ overageUnits, unitPrice, allowOverage, billedUnits });

          // Replace the pending row for this month and metric with what is still due.
          const { error: clearError } = await admin.from("tenant_overage_charges")
            .delete()
            .eq("tenant_id", t.id).eq("period_start", period.ps)
            .eq("metric", m.key).eq("status", "pending");
          if (clearError) throw clearError;

          if (due.amount > 0) {
            const { error: insertError } = await admin.from("tenant_overage_charges").insert({
              tenant_id: t.id,
              period_start: period.ps,
              period_end: period.pe,
              metric: m.key,
              quantity: due.units,
              unit_price: unitPrice,
              amount: due.amount,
              currency,
              status: "pending",
            });
            if (insertError) throw insertError;
          }

          results.push({ tenant_id: t.id, period: period.ps, metric: m.key, used, included, overageUnits, due: due.amount });
        }
      }
    }

    return json({ ok: true, results });
  } catch (err) {
    console.error("aggregate-tenant-usage error", err);
    return json({ error: "Usage could not be worked out" }, 500);
  }
});
