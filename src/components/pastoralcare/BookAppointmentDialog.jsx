import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Loader2, MapPin, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { pastoralRequestMemberId } from "@/lib/pastoral-request";
import { addDays, churchToday, formatDay, slotDates, slotsForChoice } from "@/lib/pastoral-appointments";

const MAX_WEEKS_AHEAD = 8;

export default function BookAppointmentDialog({ open, onOpenChange, myMember, canBookForMember, timeZone }) {
  const { tenantId } = useTenantQuery();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState("video");
  const [pastorId, setPastorId] = useState("any");
  const [week, setWeek] = useState(0);
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState(null);
  const [reason, setReason] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMember, setSelectedMember] = useState(null);

  useEffect(() => {
    if (open) { setMode("video"); setPastorId("any"); setWeek(0); setDay(""); setSlot(null); setReason(""); setMemberSearch(""); setSelectedMember(null); }
  }, [open]);

  const from = addDays(churchToday(timeZone), week * 7);
  const to = addDays(from, 6);
  const memberId = pastoralRequestMemberId({ canLogForMember: canBookForMember, selectedMember, myMember });

  const { data: slots = [], isLoading, error } = useQuery({
    queryKey: ["pastor-open-slots", tenantId, from, to],
    enabled: open && !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pastor_open_slots", { _tenant_id: tenantId, _from: from, _to: to });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: memberOptions = [] } = useQuery({
    queryKey: ["pastoral-member-options", tenantId, memberSearch],
    enabled: open && !!tenantId && !!canBookForMember,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pastoral_member_options", { _tenant_id: tenantId, _search: memberSearch });
      if (error) throw error;
      return data || [];
    },
  });

  const pastors = useMemo(() => {
    const map = new Map();
    slots.forEach(s => map.set(s.pastor_user_id, s.pastor_name));
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [slots]);
  const fitting = slotsForChoice(slots, { mode, pastorId });
  const dates = slotDates(fitting);
  const activeDay = dates.includes(day) ? day : (dates[0] || "");
  const times = fitting.filter(s => s.slot_date === activeDay);
  const chosen = slot && times.find(s => s.pastor_user_id === slot.pastor_user_id && s.starts_at === slot.starts_at) ? slot : null;

  const book = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("book_pastoral_appointment", {
        _tenant_id: tenantId, _pastor_user_id: chosen.pastor_user_id, _starts_at: chosen.starts_at,
        _mode: mode, _reason: reason.trim() || null, _member_id: memberId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pastoral-appointments"] });
      queryClient.invalidateQueries({ queryKey: ["pastor-open-slots"] });
      toast({ title: "Appointment booked", description: `${formatDay(chosen.slot_date)} at ${chosen.slot_time} with ${chosen.pastor_name}` });
      onOpenChange(false);
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ["pastor-open-slots"] });
      toast({ title: "Could not book", description: err.message, variant: "destructive" });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display">Book an appointment with a pastor</DialogTitle></DialogHeader>
        <div className="space-y-4 py-1">
          {canBookForMember && (
            <div className="space-y-2">
              <Label htmlFor="appt-member-search">Find church member</Label>
              <Input id="appt-member-search" placeholder="Search member names..." value={memberSearch} onChange={e => setMemberSearch(e.target.value)} />
              <Label htmlFor="appt-member-select">Appointment for</Label>
              <Select value={selectedMember?.id || "self"} onValueChange={id => setSelectedMember(memberOptions.find(m => m.id === id) || null)}>
                <SelectTrigger id="appt-member-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="self">Myself</SelectItem>
                  {selectedMember && !memberOptions.some(m => m.id === selectedMember.id) && <SelectItem value={selectedMember.id}>{selectedMember.first_name} {selectedMember.last_name}</SelectItem>}
                  {memberOptions.map(m => <SelectItem key={m.id} value={m.id}>{m.first_name} {m.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>How would you like to meet?</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={mode === "video" ? "default" : "outline"} aria-pressed={mode === "video"} onClick={() => setMode("video")}>
                <Video className="h-4 w-4 mr-2" /> Video call
              </Button>
              <Button type="button" variant={mode === "physical" ? "default" : "outline"} aria-pressed={mode === "physical"} onClick={() => setMode("physical")}>
                <MapPin className="h-4 w-4 mr-2" /> In person
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="appt-pastor">Pastor</Label>
            <Select value={pastors.some(p => p.id === pastorId) ? pastorId : "any"} onValueChange={setPastorId}>
              <SelectTrigger id="appt-pastor"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any available pastor</SelectItem>
                {pastors.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" disabled={week === 0} onClick={() => setWeek(w => w - 1)}>
                <ChevronLeft className="h-4 w-4" /> Earlier
              </Button>
              <span className="text-xs text-muted-foreground text-center">{formatDay(from)} - {formatDay(to)}</span>
              <Button type="button" variant="outline" size="sm" disabled={week >= MAX_WEEKS_AHEAD} onClick={() => setWeek(w => w + 1)}>
                Later <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            {isLoading ? (
              <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : error ? (
              <p className="text-sm text-destructive">Could not load times: {error.message}</p>
            ) : dates.length === 0 ? (
              <p className="text-sm text-muted-foreground bg-muted/50 rounded-lg p-3 border border-border">
                No {mode === "video" ? "video" : "in-person"} times are open this week. Try a later week or the other kind of meeting.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Day">
                  {dates.map(d => (
                    <Button key={d} type="button" size="sm" variant={d === activeDay ? "default" : "outline"} aria-pressed={d === activeDay} onClick={() => { setDay(d); setSlot(null); }}>
                      {formatDay(d)}
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="group" aria-label="Time">
                  {times.map(s => {
                    const on = chosen && chosen.pastor_user_id === s.pastor_user_id && chosen.starts_at === s.starts_at;
                    return (
                      <Button key={`${s.pastor_user_id}-${s.starts_at}`} type="button" variant={on ? "default" : "outline"} aria-pressed={!!on}
                        className="h-auto py-2 flex-col items-start" onClick={() => setSlot(s)}>
                        <span className="font-semibold">{s.slot_time}</span>
                        <span className="text-[11px] opacity-80 truncate max-w-full">{s.pastor_name}</span>
                      </Button>
                    );
                  })}
                </div>
              </>
            )}
            <p className="text-xs text-muted-foreground">Times are shown in the church's local time.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="appt-reason">What would you like to talk about? (optional)</Label>
            <Textarea id="appt-reason" rows={3} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}
              placeholder="Only the pastor and church admins can read this" />
          </div>

          <Button className="w-full bg-primary" disabled={!chosen || !memberId || book.isPending} onClick={() => book.mutate()}>
            {book.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            {chosen ? `Book ${formatDay(chosen.slot_date)} at ${chosen.slot_time}` : "Choose a time"}
          </Button>
          <p className="text-xs text-muted-foreground text-center">A confirmation is sent by email and text{mode === "video" ? ", with the video link" : ""}. Reminders follow the day before and an hour before.</p>
          {!memberId && <p className="text-xs text-destructive">Your account is not linked to a member record in this church yet.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
