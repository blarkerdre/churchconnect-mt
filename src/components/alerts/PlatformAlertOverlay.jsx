import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import AlertCard from "./AlertCard";
import { triggerNotificationAlert } from "@/lib/notification-alert";

const DISMISS_KEY = "platform_alerts_dismissed_v1";

function getDismissed() {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) || "[]");
  } catch {
    return [];
  }
}
function addDismissed(id) {
  const list = getDismissed();
  if (!list.includes(id)) {
    list.push(id);
    localStorage.setItem(DISMISS_KEY, JSON.stringify(list.slice(-200)));
  }
}

export default function PlatformAlertOverlay() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [dismissed, setDismissed] = useState(() => getDismissed());

  const fetchAlerts = useCallback(async () => {
    const { data, error } = await supabase
      .from("platform_alerts")
      .select("*")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) {
      console.warn("[platform-alerts] fetch failed", error);
      return;
    }
    const now = Date.now();
    const visible = (data || []).filter(
      (a) => !a.expires_at || new Date(a.expires_at).getTime() > now
    );
    setAlerts(visible);
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchAlerts();
    const channel = supabase
      .channel("platform_alerts_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "platform_alerts" },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new?.active) {
            triggerNotificationAlert(
              payload.new.title || "Platform Alert",
              payload.new.message || ""
            );
          }
          fetchAlerts();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchAlerts]);

  const handleDismiss = (id) => {
    addDismissed(id);
    setDismissed((d) => [...d, id]);
  };

  if (!user) return null;
  const active = alerts.filter((a) => !dismissed.includes(a.id));
  if (active.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[100] pointer-events-none flex items-start justify-center pt-20 px-4">
      <div className="flex flex-col gap-3 w-full max-w-md pointer-events-auto">
        {active.map((alert) => (
          <AlertCard key={alert.id} alert={alert} onDismiss={() => handleDismiss(alert.id)} />
        ))}
      </div>
    </div>
  );
}
