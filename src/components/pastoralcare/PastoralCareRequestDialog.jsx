import React, { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import TenantDialogHeader from "@/components/ui/TenantDialogHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Heart } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { pastoralRequestMemberId } from "@/lib/pastoral-request";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { CARE_CATEGORIES as CATEGORIES, LIFE_EVENT_SUBTYPES as SUBTYPES } from "@/lib/pastoral-records";

export default function PastoralCareRequestDialog({ open, onOpenChange, currentUser, myMember, canLogForMember = false, mode = "care" }) {
  const { user } = useAuth();
  const { withTenant, tenantId } = useTenantQuery();
  const queryClient = useQueryClient();
  const lifeEventMode = mode === "lifeEvent";
  const [form, setForm] = useState({
    category: "", title: "", description: "",
    subtype: "childbirth", subject_name: "", event_date: "",
    pastor_requested: true,
    route_home_cell: false, route_unit: false,
  });
  const [submitted, setSubmitted] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMember, setSelectedMember] = useState(null);
  const memberId = pastoralRequestMemberId({ canLogForMember, selectedMember, myMember });
  const { data: memberOptions = [], isLoading: membersLoading, error: memberSearchError } = useQuery({
    queryKey: ["pastoral-member-options", tenantId, memberSearch],
    enabled: open && canLogForMember && !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("pastoral_member_options", { _tenant_id: tenantId, _search: memberSearch });
      if (error) throw error;
      return data || [];
    },
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const isLifeEvent = lifeEventMode;

  // Who can review a life event for the chosen member (worked out by the server).
  const { data: routeOptions, error: routeError } = useQuery({
    queryKey: ["life-event-route-options", tenantId, memberId],
    enabled: open && isLifeEvent && !!tenantId && !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("life_event_route_options", { _tenant_id: tenantId, _member_id: memberId });
      if (error) throw error;
      const rows = data || [];
      return {
        homeCell: rows.find(r => r.kind === "home_cell_leader")?.label || null,
        units: rows.filter(r => r.kind === "unit_leader").map(r => r.label),
      };
    },
  });

  useEffect(() => {
    // Tick every available approver whenever the member (and so the leaders) changes.
    if (isLifeEvent && routeOptions) {
      setForm(f => ({ ...f, route_home_cell: !!routeOptions.homeCell, route_unit: routeOptions.units.length > 0 }));
    }
  }, [isLifeEvent, routeOptions]);

  const lifeEventMutation = useMutation({
    mutationFn: async (data) => {
      const route = [];
      if (data.route_home_cell && routeOptions?.homeCell) route.push("home_cell_leader");
      if (data.route_unit && routeOptions?.units.length) route.push("unit_leader");
      if (route.length === 0) throw new Error("Please select at least one approver (Home Cell Leader or Unit Leader).");
      // The life event and its pastoral case are saved together, or not at all.
      const { error } = await supabase.rpc("submit_life_event", {
        _tenant_id: tenantId,
        _member_id: memberId,
        _subtype: data.subtype,
        _subject_name: data.subject_name,
        _event_date: data.event_date || null,
        _pastor_requested: !!data.pastor_requested,
        _notes: data.description || null,
        _route: route,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pastoral-care"] });
      queryClient.invalidateQueries({ queryKey: ["life-events"] });
      queryClient.invalidateQueries({ queryKey: ["pastoral-history"] });
      setSubmitted(true);
    },
  });

  const careMutation = useMutation({
    mutationFn: async (data) => {
      // Auto-assign to least-busy Pastoral Care unit leader
      let assignedTo = null;
      try {
        let leadersQuery = supabase
          .from("unit_leader_assignments").select("user_id")
          .in("unit_name", ["Pastoral Care", "Pastoral care", "pastoral care"]);
        leadersQuery = leadersQuery.eq("tenant_id", tenantId || "00000000-0000-0000-0000-000000000000");
        const { data: pcLeaders } = await leadersQuery;
        if (pcLeaders && pcLeaders.length > 0) {
          const leaderIds = pcLeaders.map(l => l.user_id);
          const { data: counts } = await supabase.from("pastoral_care")
            .select("assigned_to").eq("tenant_id", tenantId).in("status", ["Open", "In Progress"]).in("assigned_to", leaderIds);
          const countMap = {};
          leaderIds.forEach(id => { countMap[id] = 0; });
          (counts || []).forEach(c => { if (c.assigned_to) countMap[c.assigned_to] = (countMap[c.assigned_to] || 0) + 1; });
          assignedTo = Object.entries(countMap).sort((a, b) => a[1] - b[1])[0]?.[0] || null;
        }
      } catch (err) { console.error(err); }

      const { error } = await supabase.from("pastoral_care").insert(withTenant({
        ...data, assigned_to: assignedTo,
      }));
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pastoral-care"] });
      setSubmitted(true);
    },
  });

  const handleSubmit = () => {
    if (isLifeEvent) {
      lifeEventMutation.mutate(form);
    } else {
      careMutation.mutate({
        member_id: memberId,
        care_type: form.category,
        subject: form.title,
        description: form.description,
        status: "Open",
        confidential: true,
        created_by: user?.id,
      });
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    setSelectedMember(null);
    setMemberSearch("");
    setTimeout(() => {
      setForm({
        category: "", title: "", description: "",
        subtype: "childbirth", subject_name: "", event_date: "",
        pastor_requested: true, route_home_cell: false, route_unit: false,
      });
      setSubmitted(false);
    }, 300);
  };

  const pending = lifeEventMutation.isPending || careMutation.isPending;
  const error = lifeEventMutation.error || careMutation.error;

  const canSubmit = useMemo(() => {
    if (isLifeEvent) {
      return !!memberId && !!form.subject_name.trim() && !!form.subtype
        && ((form.route_home_cell && !!routeOptions?.homeCell) || (form.route_unit && routeOptions?.units.length > 0));
    }
    return !!form.category && !!form.title;
  }, [form, isLifeEvent, memberId, routeOptions]);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <TenantDialogHeader>
          <Heart className="h-4 w-4 text-destructive" />
          {lifeEventMode ? "Submit Life Event" : "Request Pastoral Care"}
        </TenantDialogHeader>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="h-14 w-14 rounded-full bg-chart-3/10 flex items-center justify-center mx-auto">
              <Heart className="h-7 w-7 text-chart-3" />
            </div>
            <h3 className="font-semibold text-foreground">Request Submitted</h3>
            <p className="text-sm text-muted-foreground">
              {isLifeEvent
                ? "Your life event has been submitted to your selected leader(s) for review."
                : "Your pastoral care request has been received. A leader will be in touch with you soon."}
            </p>
            <Button onClick={handleClose} className="mt-2">Close</Button>
          </div>
        ) : (
          <>
            <div className="space-y-4 py-2">
              <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3 border border-border">
                {isLifeEvent
                  ? "Life events are reviewed by your leader(s), then visible to the Altar Ministry for pastor assignment."
                  : "Your request is confidential and will only be seen by pastoral leaders."}
              </p>

              {canLogForMember && (
                <div className="space-y-2">
                  <Label htmlFor="pastoral-member-search">Find church member</Label>
                  <Input id="pastoral-member-search" placeholder="Search member names..." value={memberSearch} onChange={e => setMemberSearch(e.target.value)} />
                  <Label htmlFor="pastoral-member-select">{lifeEventMode ? "Life event for" : "Care for"}</Label>
                  <Select value={selectedMember?.id || "self"} onValueChange={id => setSelectedMember(memberOptions.find(m => m.id === id) || null)}>
                    <SelectTrigger id="pastoral-member-select"><SelectValue placeholder="Select member" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="self">{lifeEventMode ? "Myself" : "My own request"}</SelectItem>
                      {selectedMember && !memberOptions.some(m => m.id === selectedMember.id) && <SelectItem value={selectedMember.id}>{selectedMember.first_name} {selectedMember.last_name}</SelectItem>}
                      {memberOptions.map(m => <SelectItem key={m.id} value={m.id}>{m.first_name} {m.last_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {membersLoading && <p className="text-xs text-muted-foreground">Searching members...</p>}
                  {memberSearchError && <p className="text-xs text-destructive">Could not load members: {memberSearchError.message}</p>}
                </div>
              )}

              {!lifeEventMode && (
                <div className="space-y-1.5">
                  <Label>Type of Support Needed *</Label>
                  <Select value={form.category} onValueChange={(v) => set("category", v)}>
                    <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {isLifeEvent ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Life event *</Label>
                    <Select value={form.subtype} onValueChange={v => set("subtype", v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SUBTYPES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Name of child / individual involved *</Label>
                    <Input value={form.subject_name} onChange={e => set("subject_name", e.target.value)} placeholder="e.g. Baby Joseph; Late Mr Adams" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Event date</Label>
                    <Input type="date" value={form.event_date} onChange={e => set("event_date", e.target.value)} />
                  </div>
                  <div className="flex items-center gap-2">
                    <input id="pastor_req" type="checkbox" checked={form.pastor_requested}
                           onChange={e => set("pastor_requested", e.target.checked)}
                           className="rounded border-border" />
                    <Label htmlFor="pastor_req" className="text-sm">Request a pastor's presence</Label>
                  </div>

                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <Label className="text-sm">Send approval request to *</Label>
                    <div className="flex items-center gap-2">
                      <input id="route_hc" type="checkbox"
                             disabled={!routeOptions?.homeCell}
                             checked={form.route_home_cell}
                             onChange={e => set("route_home_cell", e.target.checked)}
                             className="rounded border-border" />
                      <Label htmlFor="route_hc" className="text-sm">
                        Home Cell Leader
                        {routeOptions?.homeCell && <span className="text-muted-foreground"> ({routeOptions.homeCell})</span>}
                        {routeOptions && !routeOptions.homeCell && <span className="text-muted-foreground"> - none on record</span>}
                      </Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <input id="route_ul" type="checkbox"
                             disabled={!routeOptions?.units.length}
                             checked={form.route_unit}
                             onChange={e => set("route_unit", e.target.checked)}
                             className="rounded border-border" />
                      <Label htmlFor="route_ul" className="text-sm">
                        Unit Leader
                        {routeOptions?.units.length ? <span className="text-muted-foreground"> ({routeOptions.units.join(", ")})</span> : null}
                        {routeOptions && !routeOptions.units.length && <span className="text-muted-foreground"> - none on record</span>}
                      </Label>
                    </div>
                    {!memberId && <p className="text-xs text-destructive">Your sign-in is not linked to a member record yet, so a life event cannot be submitted.</p>}
                    {routeError && <p className="text-xs text-destructive">Could not load approvers: {routeError.message}</p>}
                    {routeOptions && !routeOptions.homeCell && !routeOptions.units.length && (
                      <p className="text-xs text-muted-foreground">No other Home Cell or unit leader is on record for this member, so there is nobody to approve the request yet.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Additional details</Label>
                    <Textarea value={form.description} onChange={e => set("description", e.target.value)} rows={3}
                              placeholder="Anything the pastor should know" />
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label>Subject *</Label>
                    <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Brief description of your need" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Details</Label>
                    <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Share more details (optional)" rows={4} />
                  </div>
                </>
              )}

              {error && <p className="text-sm text-destructive">{error.message}</p>}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={pending || !canSubmit}>
                {pending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Submit Request
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
