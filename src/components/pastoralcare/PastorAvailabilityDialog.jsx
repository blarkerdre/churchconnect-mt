import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { APPOINTMENT_MODES, SLOT_LENGTHS, WEEKDAYS, availabilityLabel, availabilityProblem, appointmentModeLabel } from "@/lib/pastoral-appointments";

const emptyForm = {
  pastor_user_id: "", kind: "weekly", weekday: "", specific_date: "", start_time: "10:00", end_time: "13:00",
  slot_minutes: "30", modes: ["video", "physical"], location: "", video_link: "",
};

// ownOnly: a pastor setting their own times (church admins set everyone's).
export default function PastorAvailabilityDialog({ open, onOpenChange, ownOnly = false, self = null }) {
  const { tenantId, scopeQuery, withTenant } = useTenantQuery();
  const queryClient = useQueryClient();
  const confirmDelete = useConfirmDelete();
  const [form, setForm] = useState(() => (ownOnly && self ? { ...emptyForm, pastor_user_id: self.user_id } : emptyForm));
  const [search, setSearch] = useState("");
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data: rules = [], isLoading, error } = useQuery({
    queryKey: ["pastor-availability", tenantId],
    enabled: open && !!tenantId,
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        supabase.from("pastor_availability").select("*").order("pastor_user_id").order("weekday", { nullsFirst: false }).order("specific_date").order("start_time").order("id")
      );
      if (error) throw error;
      return data || [];
    },
  });

  const { data: people = [], error: peopleError } = useQuery({
    queryKey: ["pastor-candidates", tenantId, search],
    enabled: open && !!tenantId && !ownOnly,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pastor_candidate_options", { _tenant_id: tenantId, _search: search });
      if (error) throw error;
      return (data || []).sort((a, b) => a.full_name.localeCompare(b.full_name));
    },
  });
  const { data: allPeople = [] } = useQuery({
    queryKey: ["pastor-candidates", tenantId, ""],
    enabled: open && !!tenantId && !ownOnly,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pastor_candidate_options", { _tenant_id: tenantId, _search: "" });
      if (error) throw error;
      return data || [];
    },
  });
  const nameOf = (id) => (self && id === self.user_id && self.full_name) || [...people, ...allPeople].find(p => p.user_id === id)?.full_name || "Pastor";

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["pastor-availability"] });
    queryClient.invalidateQueries({ queryKey: ["pastor-open-slots"] });
  };

  const problem = availabilityProblem(form);
  const add = useMutation({
    mutationFn: async () => {
      const dayOff = form.kind === "day_off";
      const { error } = await supabase.from("pastor_availability").insert(withTenant({
        pastor_user_id: form.pastor_user_id,
        weekday: form.kind === "weekly" ? Number(form.weekday) : null,
        specific_date: form.kind === "weekly" ? null : form.specific_date,
        unavailable: dayOff,
        ...(dayOff ? {} : {
          start_time: form.start_time, end_time: form.end_time, slot_minutes: Number(form.slot_minutes),
          modes: form.modes, location: form.location.trim() || null, video_link: form.video_link.trim() || null,
        }),
      }));
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast({ title: ownOnly ? "Your times are saved" : "Pastor's times saved" });
      setForm(f => ({ ...f, weekday: "", specific_date: "" }));
    },
    onError: (err) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from("pastor_availability").delete().eq("id", id).eq("tenant_id", tenantId);
      if (error) throw error;
    },
    onSuccess: () => { refresh(); toast({ title: "Removed" }); },
    onError: (err) => toast({ title: "Could not remove", description: err.message, variant: "destructive" }),
  });

  const toggleMode = (value, on) => set("modes", on ? [...new Set([...form.modes, value])] : form.modes.filter(m => m !== value));
  const pastorIds = [...new Set(rules.map(r => r.pastor_user_id))];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display">{ownOnly ? "My available times" : "Pastors' available times"}</DialogTitle></DialogHeader>
        <div className="space-y-5 py-1">
          <div className="space-y-3 rounded-lg border border-border p-3">
            <p className="text-sm font-medium text-foreground">Add times</p>
            {ownOnly ? (
              <p className="text-xs text-muted-foreground">Choose the days and times members can book you.</p>
            ) : (<>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="avail-search">Find pastor</Label>
                <Input id="avail-search" placeholder="Search names..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="avail-pastor">Pastor</Label>
                <Select value={form.pastor_user_id} onValueChange={v => set("pastor_user_id", v)}>
                  <SelectTrigger id="avail-pastor"><SelectValue placeholder="Select pastor" /></SelectTrigger>
                  <SelectContent>
                    {form.pastor_user_id && !people.some(p => p.user_id === form.pastor_user_id) && <SelectItem value={form.pastor_user_id}>{nameOf(form.pastor_user_id)}</SelectItem>}
                    {people.map(p => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {peopleError && <p className="text-xs text-destructive">Could not load people: {peopleError.message}</p>}
            <p className="text-xs text-muted-foreground">Only members who have signed in to the app can be chosen. Pastors can also set their own times.</p>
            </>)}

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="avail-kind">When</Label>
                <Select value={form.kind} onValueChange={v => set("kind", v)}>
                  <SelectTrigger id="avail-kind"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Every week</SelectItem>
                    <SelectItem value="date">One date only</SelectItem>
                    <SelectItem value="day_off">Day off (not available)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.kind === "weekly" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="avail-weekday">Day of the week</Label>
                  <Select value={String(form.weekday)} onValueChange={v => set("weekday", v)}>
                    <SelectTrigger id="avail-weekday"><SelectValue placeholder="Select day" /></SelectTrigger>
                    <SelectContent>{WEEKDAYS.map((d, i) => <SelectItem key={d} value={String(i)}>{d}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="avail-date">Date</Label>
                  <Input id="avail-date" type="date" value={form.specific_date} onChange={e => set("specific_date", e.target.value)} />
                </div>
              )}
            </div>

            {form.kind !== "day_off" && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="avail-start">From</Label>
                    <Input id="avail-start" type="time" value={form.start_time} onChange={e => set("start_time", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="avail-end">To</Label>
                    <Input id="avail-end" type="time" value={form.end_time} onChange={e => set("end_time", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="avail-length">Each lasts</Label>
                    <Select value={form.slot_minutes} onValueChange={v => set("slot_minutes", v)}>
                      <SelectTrigger id="avail-length"><SelectValue /></SelectTrigger>
                      <SelectContent>{SLOT_LENGTHS.map(n => <SelectItem key={n} value={String(n)}>{n} min</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4">
                  {APPOINTMENT_MODES.map(m => (
                    <label key={m.value} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={form.modes.includes(m.value)} onCheckedChange={v => toggleMode(m.value, !!v)} />
                      {m.label}
                    </label>
                  ))}
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="avail-location">Meeting place (in person)</Label>
                    <Input id="avail-location" maxLength={200} placeholder="Pastor's office" value={form.location} onChange={e => set("location", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="avail-link">Own video link (optional)</Label>
                    <Input id="avail-link" maxLength={500} placeholder="https://..." value={form.video_link} onChange={e => set("video_link", e.target.value)} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Leave the video link empty and a private link is created for each booking.</p>
              </>
            )}
            <Button className="w-full bg-primary" disabled={!!problem || add.isPending} onClick={() => add.mutate()}>
              {add.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {problem || "Save times"}
            </Button>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Saved times</p>
            {isLoading ? (
              <div className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : error ? (
              <p className="text-sm text-destructive">Could not load times: {error.message}</p>
            ) : rules.length === 0 ? (
              <p className="text-sm text-muted-foreground">{ownOnly ? "You have no times yet, so members can't book you." : "No times set yet. Members can't book until a pastor has times."}</p>
            ) : pastorIds.map(pid => (
              <div key={pid} className="space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{nameOf(pid)}</p>
                {rules.filter(r => r.pastor_user_id === pid).map(r => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="text-foreground">{availabilityLabel(r)}</p>
                      {!r.unavailable && (
                        <p className="text-xs text-muted-foreground truncate">
                          {(r.modes || []).map(appointmentModeLabel).join(" / ")}{r.location ? ` - ${r.location}` : ""}{(r.modes || []).includes("video") ? (r.video_link ? " - own video link" : " - video link created on booking") : ""}
                        </p>
                      )}
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Remove ${availabilityLabel(r)}`} disabled={remove.isPending}
                      onClick={async () => {
                        if (await confirmDelete({ title: "Remove pastor's times", itemName: `${nameOf(pid)}: ${availabilityLabel(r)}`, impacts: ["Appointments already booked stay in place."] })) remove.mutate(r.id);
                      }}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
