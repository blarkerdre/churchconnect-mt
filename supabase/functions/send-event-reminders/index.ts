import { createClient } from "npm:@supabase/supabase-js@2";
import { isAuthorizedScheduler } from "../_shared/scheduler-auth.ts";
import { reminderDue } from "../_shared/event-reminder.ts";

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

    const supabase = createClient(supabaseUrl, serviceKey);

    // Only the scheduler (or other server code) may run this.
    if (!(await isAuthorizedScheduler(req, supabase))) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const now = new Date();
    const today = now.toISOString().split("T")[0];

    // Get all events with reminders that haven't been fully sent yet
    const { data: events, error: fetchError } = await supabase
      .from("events")
      .select("id, title, event_date, location, start_time, audience, reminder_days_before, reminder_hours_before, reminder_sent, tenant_id")
      .eq("reminder_sent", false)
      .gte("event_date", today);

    if (fetchError) throw fetchError;

    let notificationCount = 0;

    for (const event of events || []) {
      const { notify, diffDays, done } = reminderDue(event, now);
      const dayReminders: number[] = event.reminder_days_before || [];
      if (!notify) {
        if (done && dayReminders.length + (event.reminder_hours_before || []).length > 0) {
          await supabase.from("events").update({ reminder_sent: true }).eq("id", event.id);
        }
        continue;
      }

      // Build notification message
      const timeStr = event.start_time ? ` at ${event.start_time}` : "";
      const locStr = event.location ? ` - ${event.location}` : "";
      const message = diffDays > 0
        ? `${event.title} is in ${diffDays} day${diffDays !== 1 ? "s" : ""}${timeStr}${locStr}`
        : `${event.title} is today${timeStr}${locStr}`;

      // Use notify_all_users with tenant_id to scope notifications
      const rpcParams: Record<string, unknown> = {
        _title: `Event Reminder: ${event.title}`,
        _message: message,
        _type: "event",
        _reference_id: event.id,
        _reference_type: "event",
      };
      if (event.tenant_id) {
        rpcParams._tenant_id = event.tenant_id;
      }

      const { error: notifyError } = await supabase.rpc("notify_all_users", rpcParams);

      if (notifyError) {
        console.error(`Failed to notify for event ${event.id}:`, notifyError);
        continue;
      }

      notificationCount++;

      if (done) {
        await supabase.from("events").update({ reminder_sent: true }).eq("id", event.id);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        notifications_sent: notificationCount,
        events_checked: events?.length || 0,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Reminder error:", error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
