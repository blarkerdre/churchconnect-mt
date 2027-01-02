import { isTenantFeatureEnabled } from "@/hooks/useSubFeature";
import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { useTenant } from "@/contexts/TenantContext";
import { useNavigate } from "react-router-dom";
import { Bell, Check, Trash2, Heart, Megaphone, CalendarDays, Info, ExternalLink, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow, format } from "date-fns";
import { toast } from "sonner";
import { requestNotificationPermission, registerServiceWorker, triggerNotificationAlert, testNotificationSound } from "@/lib/notification-alert";
import { subscribeToPush, unsubscribeFromPush } from "@/hooks/usePushSubscription";

const typeIcons = {
  pastoral_care: Heart,
  announcement: Megaphone,
  event: CalendarDays,
  general: Info,
  teen_checkin: Users,
};

const referenceTypeIcons = {
  unit_join_request: UserPlus,
  teen_attendance: Users,
};

const typeLabels = {
  pastoral_care: "Pastoral Care",
  announcement: "Announcement",
  event: "Event",
  general: "General",
  followup: "Follow-up",
  transport: "Transport",
  meeting: "Meeting",
  unit_join_request: "Join Request",
  teen_checkin: "Teens Attendance",
};

const referenceRoutes = {
  event: "/events",
  announcement: "/communications",
  followup: "/followups",
  pastoral_care: "/pastoral-care",
  transport: "/transportation",
  meeting: "/wsf",
  teen_attendance: "/teens-attendance",
};

export default function NotificationBell() {
  const { user, isTenantAdmin, isTenantOwner, roles } = useAuth();
  const { tenantId } = useTenantQuery();
  const { tenantSlug, currentTenant } = useTenant();
  const routeOn = (r) => isTenantFeatureEnabled(currentTenant, r === "/teens-attendance" ? "/children-church" : r);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.id, tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id && !!tenantId,
    refetchInterval: 30000,
  });

  // Hide billing/payment notifications from members who can't act on them.
  const canSeeBilling = isTenantAdmin || isTenantOwner;
  const visibleNotifications = canSeeBilling
    ? notifications
    : notifications.filter((n) => !["billing", "subscription_renewal", "sms_low"].includes(n.type));


  const [permission, setPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "default"
  );
  // Remember when the user turns alerts off so we don't auto-resubscribe.
  const [alertsOff, setAlertsOff] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem("push-alerts-off") === "1"
  );
  const alertsOn = permission === "granted" && !alertsOff;

  useEffect(() => {
    registerServiceWorker();
  }, []);

  // Auto-subscribe to push when permission is granted
  useEffect(() => {
    if (!user?.id || !alertsOn) return;
    subscribeToPush(user.id, tenantId);
  }, [user?.id, tenantId, alertsOn]);

  const handleEnableAlerts = async () => {
    // Play the chime immediately inside the user gesture - this both unlocks
    // mobile audio and lets the user hear that sound works before we even
    // ask for permission.
    testNotificationSound();
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === "granted") {
      localStorage.removeItem("push-alerts-off");
      setAlertsOff(false);
      toast.success("Alerts enabled");
      if (user?.id) subscribeToPush(user.id, tenantId);
    } else if (result === "denied") {
      toast.error("Notifications blocked. Enable them in your browser settings.");
    } else {
      toast.error(
        "Your browser didn't ask for permission here. Open the published app (not the preview) and try again, or allow notifications in your browser settings."
      );
    }
  };

  const handleDisableAlerts = async () => {
    const ok = await unsubscribeFromPush(user?.id);
    if (ok) {
      localStorage.setItem("push-alerts-off", "1");
      setAlertsOff(true);
      toast.success("Alerts turned off for this device");
    } else {
      toast.error("Could not turn off alerts. Try your browser settings.");
    }
  };

  const handleTestSound = () => {
    testNotificationSound();
    toast.success("Playing test sound - check your device isn't on silent");
  };

  useEffect(() => {
    if (!user?.id || !tenantId) return;
    // Server-side filter by tenant_id (the higher-cardinality tenant guard);
    // user_id is verified client-side. Supabase Realtime accepts a single
    // column filter, so the tenant boundary is the safer one to enforce upstream.
    const channel = supabase
      .channel(`my-notifications-${user.id}-${tenantId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `tenant_id=eq.${tenantId}`,
      }, (payload) => {
        if (payload.new?.user_id !== user.id) return;
        queryClient.invalidateQueries({ queryKey: ["notifications", user.id, tenantId] });
        triggerNotificationAlert(payload.new.title, payload.new.message);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, tenantId, queryClient]);

  const unreadCount = visibleNotifications.filter(n => !n.is_read).length;

  const markRead = useMutation({
    mutationFn: async (id) => {
      await supabase.from("notifications").update({ is_read: true }).eq("id", id).eq("tenant_id", tenantId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", user?.id, tenantId] }),
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("tenant_id", tenantId).eq("is_read", false);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", user?.id, tenantId] }),
  });

  const deleteNotif = useMutation({
    mutationFn: async (id) => {
      await supabase.from("notifications").delete().eq("id", id).eq("tenant_id", tenantId);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", user?.id, tenantId] }),
  });

  const handleNotificationClick = (n) => {
    if (!n.is_read) markRead.mutate(n.id);
    setSelected(n);
  };

  const handleNavigate = () => {
    if (!selected) return;
    if (selected.tenant_id && selected.tenant_id !== tenantId) {
      toast.error("This notification belongs to a different church.");
      return;
    }
    const refType = selected.reference_type || selected.type;
    let route = referenceRoutes[refType];

    // Join requests: leader-side titles (start with "New Join Request" or "Join Request")
    // route to dashboard widget; member-side approval/decline notifications route to profile.
    if (refType === "unit_join_request") {
      const title = (selected.title || "").toLowerCase();
      if (title.includes("approved") || title.includes("declined")) {
        route = "/my-profile";
      } else {
        route = "/";
      }
    }

    if (route && routeOn(route)) {
      const fullRoute = tenantSlug ? `/t/${tenantSlug}${route}` : route;
      setSelected(null);
      setOpen(false);
      navigate(fullRoute);
    }
  };

  const handleDeleteFromDialog = () => {
    if (selected) {
      deleteNotif.mutate(selected.id);
      setSelected(null);
    }
  };

  const selectedRefType = selected?.reference_type || selected?.type;
  const Icon = selected
    ? (referenceTypeIcons[selectedRefType] || typeIcons[selected.type] || Info)
    : Info;
  const selectedLabel = selected
    ? (typeLabels[selectedRefType] || typeLabels[selected.type] || selected.type || "Notification")
    : "Notification";
  const hasRoute = selected && (
    selectedRefType === "unit_join_request"
      ? (!selected.tenant_id || selected.tenant_id === tenantId)
      : (selectedRefType && referenceRoutes[selectedRefType] && routeOn(referenceRoutes[selectedRefType]) && (!selected.tenant_id || selected.tenant_id === tenantId))
  );

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="relative" data-tour="notification-bell">
            <Bell className="h-5 w-5 text-muted-foreground" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-destructive flex items-center justify-center text-[9px] font-bold text-destructive-foreground">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="end">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border gap-2">
            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
            <div className="flex items-center gap-1">
              {(isTenantOwner || roles.includes("super_admin")) && (
                <Button variant="ghost" size="sm" className="text-xs h-7" onClick={handleTestSound} title="Play test sound">
                  Test sound
                </Button>
              )}
              {unreadCount > 0 && (
                <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => markAllRead.mutate()}>
                  <Check className="h-3 w-3 mr-1" /> Mark all read
                </Button>
              )}
            </div>
          </div>
          {alertsOn ? (
            <div className="px-4 py-2 border-b border-border bg-primary/5 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground leading-tight flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-primary shrink-0" />
                Alerts are on. You'll hear a chime and get phone notifications.
              </p>
              <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" onClick={handleDisableAlerts}>
                Disable
              </Button>
            </div>
          ) : (
            <div className="px-4 py-2 border-b border-border bg-primary/5 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground leading-tight">
                {permission === "granted"
                  ? "Alerts are off for this device. Tap Enable to turn them back on."
                  : "Tap Enable and you should hear a chime. If you don't, check your device isn't on silent."}
              </p>
              <Button size="sm" className="h-7 text-xs shrink-0" onClick={handleEnableAlerts}>
                Enable
              </Button>
            </div>
          )}
          <ScrollArea className="h-[60vh] max-h-96">
            {visibleNotifications.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No notifications</p>
            ) : (
              <div className="divide-y divide-border">
                {visibleNotifications.map(n => {
                  const NIcon = referenceTypeIcons[n.reference_type] || typeIcons[n.type] || Info;
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 flex gap-3 cursor-pointer hover:bg-muted/50 transition-colors ${!n.is_read ? "bg-primary/5" : ""}`}
                      onClick={() => handleNotificationClick(n)}
                    >
                      <NIcon className={`h-4 w-4 mt-0.5 shrink-0 ${!n.is_read ? "text-primary" : "text-muted-foreground"}`} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm leading-tight ${!n.is_read ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                          {n.title}
                        </p>
                        {n.message && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                        )}
                        <p className="text-[10px] text-muted-foreground/60 mt-1">
                          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                        </p>
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); deleteNotif.mutate(n.id); }}
                        className="shrink-0 text-muted-foreground/40 hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </PopoverContent>
      </Popover>

      <Dialog open={!!selected} onOpenChange={(v) => { if (!v) setSelected(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <Icon className="h-5 w-5 text-primary" />
              <Badge variant="secondary" className="text-[10px]">
                {selectedLabel}
              </Badge>
            </div>
            <DialogTitle className="text-base">{selected?.title}</DialogTitle>
            {selected?.created_at && (
              <p className="text-xs text-muted-foreground">
                {format(new Date(selected.created_at), "PPpp")}
              </p>
            )}
          </DialogHeader>

          {selected?.message && (
            <div className="max-h-[50vh] overflow-y-auto pr-1">
              <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                {selected.message}
              </p>
            </div>
          )}

          <DialogFooter className="flex-row gap-2 sm:justify-between">
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={handleDeleteFromDialog}>
                <Trash2 className="h-4 w-4 mr-1" /> Delete
              </Button>
            </div>
            {hasRoute && (
              <Button size="sm" onClick={handleNavigate}>
                <ExternalLink className="h-4 w-4 mr-1" /> View
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
