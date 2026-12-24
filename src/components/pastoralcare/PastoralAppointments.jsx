import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CalendarClock, Clock, Loader2, MapPin, Plus, Settings, User, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import BookAppointmentDialog from "@/components/pastoralcare/BookAppointmentDialog";
import AppointmentBookingQR from "@/components/pastoralcare/AppointmentBookingQR";
import PastorAvailabilityDialog from "@/components/pastoralcare/PastorAvailabilityDialog";
import {
  APPOINTMENT_STATUS_COLORS, DEFAULT_TIME_ZONE, appointmentActions, appointmentModeLabel, formatAppointmentTime, safeMeetingLink,
} from "@/lib/pastoral-appointments";

export default function PastoralAppointments({ showPast, onShowPast, canBookForMember }) {
  const { user, isAdmin, myMember } = useAuth();
  const { currentTenant } = useTenant();
  const { tenantId, scopeQuery } = useTenantQuery();
  const queryClient = useQueryClient();
  const timeZone = currentTenant?.timezone || DEFAULT_TIME_ZONE;
  const [qrOpen, setQrOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [cancelling, setCancelling] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState({ video_link: "", location: "" });

  const { data: appointments = [], isLoading, error } = useQuery({
    queryKey: ["pastoral-appointments", tenantId, showPast],
    enabled: !!tenantId,
    queryFn: async () => {
      const now = new Date().toISOString();
      let q = scopeQuery(supabase.from("pastoral_appointments").select("*"));
      q = showPast
        ? q.lt("starts_at", now).order("starts_at", { ascending: false }).order("id")
        : q.gte("starts_at", now).order("starts_at", { ascending: true }).order("id");
      const { data, error } = await q.limit(200);
      if (error) throw error;
      let publicQuery = scopeQuery(supabase.from("pastoral_public_appointments").select("*"));
      publicQuery = showPast ? publicQuery.lt("starts_at", now).order("starts_at", { ascending: false }).order("id")
        : publicQuery.gte("starts_at", now).order("starts_at").order("id");
      const { data: guests, error: guestError } = await publicQuery.limit(200);
      if (guestError) throw guestError;
      return [...(data || []), ...(guests || []).map(a => ({ ...a, public_booking: true }))]
        .sort((a,b) => (showPast ? -1 : 1) * (new Date(a.starts_at) - new Date(b.starts_at)));
    },
  });

  // Pastors (the Pastoral Care team, or anyone an admin has listed) set their own times.
  const { data: canSetOwnTimes = false } = useQuery({
    queryKey: ["pastor-own-times-allowed", tenantId, user?.id],
    enabled: !!tenantId && !!user?.id && !isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pastor_can_manage_own_times", { _tenant_id: tenantId });
      if (error) throw error;
      return !!data;
    },
  });
  const ownTimesOnly = !isAdmin && canSetOwnTimes;
  const selfPastor = user ? { user_id: user.id, full_name: [myMember?.first_name, myMember?.last_name].filter(Boolean).join(" ") || "Me" } : null;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["pastoral-appointments"] });
    queryClient.invalidateQueries({ queryKey: ["pastor-open-slots"] });
  };
  const fail = (title) => (err) => toast({ title, description: err.message, variant: "destructive" });

  const cancel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc(cancelling.public_booking ? "manage_public_pastoral_appointment" : "cancel_pastoral_appointment", { _appointment_id: cancelling.id, _reason: cancelReason.trim() || null, ...(cancelling.public_booking ? { _status: "Cancelled" } : {}) });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); toast({ title: "Appointment cancelled" }); setCancelling(null); },
    onError: fail("Could not cancel"),
  });

  const update = useMutation({
    mutationFn: async ({ appointment, status, video_link, location }) => {
      const { error } = await supabase.rpc(appointment.public_booking ? "manage_public_pastoral_appointment" : "update_pastoral_appointment", {
        _appointment_id: appointment.id, _status: status,
        ...(appointment.public_booking ? {} : { _video_link: video_link ?? appointment.video_link, _location: location ?? appointment.location }),
      });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); toast({ title: "Appointment updated" }); setEditing(null); },
    onError: fail("Could not update"),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Which appointments">
          <Button size="sm" variant={showPast ? "outline" : "default"} aria-pressed={!showPast} onClick={() => onShowPast(false)}>Upcoming</Button>
          <Button size="sm" variant={showPast ? "default" : "outline"} aria-pressed={!!showPast} onClick={() => onShowPast(true)}>Past</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && <Button variant="outline" size="sm" onClick={() => setQrOpen(true)}>Booking QR Code</Button>}
          {(isAdmin || ownTimesOnly) && (
            <Button variant="outline" size="sm" onClick={() => setAvailabilityOpen(true)}>
              <Settings className="h-4 w-4 mr-2" /> {isAdmin ? "Pastors' times" : "My times"}
            </Button>
          )}
          <Button onClick={() => setBookOpen(true)} className="bg-primary hover:bg-primary/90">
            <Plus className="h-4 w-4 mr-2" /> Book Appointment
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <Card className="border-0 shadow-sm p-8 text-center text-destructive">Could not load appointments: {error.message}</Card>
      ) : appointments.length === 0 ? (
        <Card className="border-0 shadow-sm p-12 text-center text-muted-foreground">
          <CalendarClock className="h-10 w-10 mx-auto mb-3 opacity-20" />
          <p className="text-lg font-medium">{showPast ? "No past appointments" : "No upcoming appointments"}</p>
          {!showPast && <p className="text-sm mt-1">Book a video or in-person meeting with a pastor.</p>}
        </Card>
      ) : (
        <div className="space-y-3">
          {appointments.map(a => {
            const actions = appointmentActions({ appointment: a, userId: user?.id, isAdmin, myMemberId: myMember?.id });
            const link = a.mode === "video" && a.status === "Scheduled" ? safeMeetingLink(a.video_link) : null;
            const mine = myMember?.id && a.member_id === myMember.id;
            return (
              <Card key={a.id} className="border-0 shadow-sm">
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      {a.mode === "video" ? <Video className="h-5 w-5 text-primary" /> : <MapPin className="h-5 w-5 text-primary" />}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-foreground">{formatAppointmentTime(a.starts_at, timeZone)}</h3>
                        <Badge className={`border-0 ${APPOINTMENT_STATUS_COLORS[a.status] || ""}`}>{a.status}</Badge>
                        <Badge variant="outline">{appointmentModeLabel(a.mode)}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> {mine ? `With ${a.pastor_name}` : `${a.member_name} with ${a.pastor_name}`}</span>
                        <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {Math.round((new Date(a.ends_at) - new Date(a.starts_at)) / 60000)} min</span>
                        {a.mode === "physical" && a.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {a.location}</span>}
                      </div>
                      {a.public_booking && !mine && <p className="text-xs text-muted-foreground">QR booking · {a.email}{a.phone ? ` · ${a.phone}` : ""}</p>}
                      {a.reason && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.reason}</p>}
                      {a.status === "Cancelled" && a.cancel_reason && <p className="text-xs text-muted-foreground">Cancelled: {a.cancel_reason}</p>}
                      {a.mode === "video" && a.status === "Scheduled" && !link && (
                        <p className="text-xs text-muted-foreground">The video link will appear here once the pastor adds it.</p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-2">
                        {link && (
                          <Button asChild size="sm"><a href={link} target="_blank" rel="noopener noreferrer"><Video className="h-4 w-4 mr-2" /> Join video call</a></Button>
                        )}
                        {actions.canRecordOutcome && (
                          <>
                            <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ appointment: a, status: "Completed" })}>Mark completed</Button>
                            <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ appointment: a, status: "No Show" })}>Did not attend</Button>
                          </>
                        )}
                        {actions.canManage && !a.public_booking && a.status === "Scheduled" && (
                          <Button size="sm" variant="outline" onClick={() => { setDetails({ video_link: a.video_link || "", location: a.location || "" }); setEditing(a); }}>
                            {a.mode === "video" ? "Video link" : "Meeting place"}
                          </Button>
                        )}
                        {actions.canCancel && (
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { setCancelReason(""); setCancelling(a); }}>Cancel</Button>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AppointmentBookingQR open={qrOpen} onOpenChange={setQrOpen} />
      <BookAppointmentDialog open={bookOpen} onOpenChange={setBookOpen} myMember={myMember} canBookForMember={canBookForMember} timeZone={timeZone} />
      {(isAdmin || ownTimesOnly) && <PastorAvailabilityDialog open={availabilityOpen} onOpenChange={setAvailabilityOpen} ownOnly={ownTimesOnly} self={selfPastor} />}

      <Dialog open={!!cancelling} onOpenChange={v => !v && setCancelling(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="font-display">Cancel appointment</DialogTitle></DialogHeader>
          {cancelling && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{formatAppointmentTime(cancelling.starts_at, timeZone)} with {cancelling.pastor_name}. The time becomes free for others.</p>
              <Label htmlFor="appt-cancel-reason">Reason (optional)</Label>
              <Textarea id="appt-cancel-reason" rows={2} maxLength={500} value={cancelReason} onChange={e => setCancelReason(e.target.value)} />
              <Button variant="destructive" className="w-full" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                {cancel.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Cancel appointment
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={v => !v && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="font-display">{editing?.mode === "video" ? "Video link" : "Meeting place"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              {editing.mode === "video" ? (
                <>
                  <Label htmlFor="appt-link">Video link</Label>
                  <Input id="appt-link" maxLength={500} placeholder="https://..." value={details.video_link} onChange={e => setDetails(d => ({ ...d, video_link: e.target.value }))} />
                </>
              ) : (
                <>
                  <Label htmlFor="appt-place">Meeting place</Label>
                  <Input id="appt-place" maxLength={200} value={details.location} onChange={e => setDetails(d => ({ ...d, location: e.target.value }))} />
                </>
              )}
              <Button className="w-full bg-primary" disabled={update.isPending || (!!details.video_link.trim() && !safeMeetingLink(details.video_link.trim()))}
                onClick={() => update.mutate({ appointment: editing, status: "Scheduled", video_link: details.video_link.trim(), location: details.location.trim() })}>
                {update.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Save
              </Button>
              {!!details.video_link.trim() && !safeMeetingLink(details.video_link.trim()) && <p className="text-xs text-destructive">The link must start with https://</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
