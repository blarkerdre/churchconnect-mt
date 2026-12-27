import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { csvSafeCell } from "@/lib/csv-safe";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Heart, Lock, User, CalendarDays, CalendarClock, Plus, Loader2, UserCheck, Download, Sparkles, Settings } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useUnitMembership } from "@/hooks/useUnitMembership";
import { useSubFeature } from "@/hooks/useSubFeature";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { useAltarMinistry } from "@/hooks/useAltarMinistry";
import PrintReportButton from "@/components/PrintReportButton";
import LifeEventApprovalDialog, { LifeEventStageBadge } from "@/components/pastoralcare/LifeEventApprovalDialog";
import PastoralCareRequestDialog from "@/components/pastoralcare/PastoralCareRequestDialog";
import PastoralRecordFilters from "@/components/pastoralcare/PastoralRecordFilters";
import PastoralAppointments from "@/components/pastoralcare/PastoralAppointments";
import ModuleTour from "@/components/tour/ModuleTour";
import {
  CARE_STATUSES, CARE_STATUS_COLORS as statusColors, LIFE_EVENT_STAGES, careStatusCounts, downloadCsv,
  lifeEventStageLabel, lifeEventTitle, matchesRecordFilters, recordMemberName,
} from "@/lib/pastoral-records";

const CASE_STATUS_OPTIONS = CARE_STATUSES.map(s => ({ value: s, label: s }));
const today = () => new Date().toISOString().split("T")[0];
const ukDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB") : "");

export default function PastoralCare() {
  const { user, isAdmin, leaderUnits, myMember } = useAuth();
  const { tenantId, scopeQuery, withTenant } = useTenantQuery();
  const { isMemberOfUnit: isPastoralUnit } = useUnitMembership("Pastoral Care");
  const { unitName: altarUnitName, isMember: isAltarMember, isLeader: isAltarLeader } = useAltarMinistry();
  const canManage = isAdmin || leaderUnits.includes("Pastoral Care") || isPastoralUnit;
  const canManageEvents = isAdmin || isAltarMember || isAltarLeader;
  const isPastoralLeader = isAdmin || leaderUnits.includes("Pastoral Care");
  const { enabled: canCreateRequest } = useSubFeature("pastoral.create_request");
  const { enabled: canAssignCases } = useSubFeature("pastoral.assign_cases");
  const queryClient = useQueryClient();

  // Tab, filters and the open life event live in the page address so they can be linked to.
  const [params, setParams] = useSearchParams();
  const setParam = (key, value) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (value && value !== "All") next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const activeTab = ["events", "appointments"].includes(params.get("tab")) ? params.get("tab") : "cases";
  // The search text stays out of the page address: it can hold a person's name.
  const [search, setSearch] = useState("");
  const dateFrom = params.get("from") || "";
  const dateTo = params.get("to") || "";
  const filterStatus = params.get("status") || "All";
  const filterStage = params.get("stage") || "All";

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestMode, setRequestMode] = useState("care");
  const openRequest = (mode) => { setRequestMode(mode); setRequestOpen(true); };
  const [manageDialogOpen, setManageDialogOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);
  const [statusUpdate, setStatusUpdate] = useState({ status: "", resolution_notes: "", assigned_to: "" });
  const [detailCase, setDetailCase] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [altarSetting, setAltarSetting] = useState("");

  const { data: cases = [], isLoading, error: casesError } = useQuery({
    queryKey: ["pastoral-care", tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        supabase.from("pastoral_care")
          .select("*, members(first_name, last_name)")
          .order("created_at", { ascending: false })
      );
      if (error) throw error;
      return data;
    },
  });

  const { data: pastoralUnitMembers = [] } = useQuery({
    queryKey: ["pastoral-unit-members", tenantId],
    enabled: isPastoralLeader,
    queryFn: async () => {
      // 1. Get unit leaders
      const { data: assignments, error: aErr } = await scopeQuery(
        supabase
          .from("unit_leader_assignments")
          .select("user_id")
          .in("unit_name", ["Pastoral Care", "pastoral care", "Pastoral care"])
      );
      if (aErr) throw aErr;
      const leaderIds = new Set((assignments || []).map(a => a.user_id));

      // 2. Get regular unit members whose church_unit contains "Pastoral Care"
      const { data: unitMembers, error: mErr } = await scopeQuery(
        supabase
          .from("members")
          .select("user_id")
          .ilike("church_unit", "%Pastoral Care%")
          .not("user_id", "is", null)
      );
      if (mErr) throw mErr;

      // 3. Combine and deduplicate
      const allIds = new Set([...leaderIds]);
      (unitMembers || []).forEach(m => { if (m.user_id) allIds.add(m.user_id); });
      const userIds = [...allIds];
      if (userIds.length === 0) return [];

      const { data: profiles, error: pErr } = await scopeQuery(
        supabase.from("profiles").select("user_id, full_name, email").in("user_id", userIds)
      );
      if (pErr) throw pErr;
      return profiles || [];
    },
  });

  const { data: lifeEvents = [], isLoading: eventsLoading, error: eventsError } = useQuery({
    queryKey: ["life-events", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        supabase.from("life_event_requests")
          .select("*, members(first_name, last_name)")
          .order("created_at", { ascending: false })
      );
      if (error) throw error;
      return data || [];
    },
  });

  // A life event's linked case is the same request, so it is listed once, under Life Events.
  const lifeEventCaseIds = new Set(lifeEvents.map(le => le.pastoral_care_id).filter(Boolean));
  const regularCases = cases.filter(c => !lifeEventCaseIds.has(c.id) && c.care_type !== "Life Event");
  const visibleCases = canManage ? regularCases : regularCases.filter(c => c.created_by === user?.id);

  const filtered = visibleCases.filter(r => matchesRecordFilters(
    { text: `${r.subject} ${recordMemberName(r)} ${r.care_type}`, state: r.status, createdAt: r.created_at },
    { search, state: filterStatus, from: dateFrom, to: dateTo },
  ));
  const filteredEvents = lifeEvents.filter(le => matchesRecordFilters(
    { text: `${lifeEventTitle(le)} ${recordMemberName(le)}`, state: le.stage, createdAt: le.created_at },
    { search, state: filterStage, from: dateFrom, to: dateTo },
  ));
  const counts = careStatusCounts(filtered, filteredEvents);

  const canOpenEvent = (le) => isAdmin || isAltarMember || isAltarLeader
    || (le.route_user_ids || []).includes(user?.id)
    || le.created_by === user?.id || le.assigned_owner_id === user?.id
    || (le.assigned_pastor_ids || []).includes(user?.id);
  const requestedEvent = lifeEvents.find(le => le.id === params.get("event"));
  const activeLifeEvent = requestedEvent && canOpenEvent(requestedEvent) ? requestedEvent : null;

  const assigneeMap = {};
  pastoralUnitMembers.forEach(p => { assigneeMap[p.user_id] = p.full_name || p.email || "Unknown"; });

  const saveAltarSetting = useMutation({
    mutationFn: async (value) => {
      const { error } = await supabase.from("app_settings").upsert(withTenant({
        key: "pastoral.altar_ministry_unit",
        value,
      }), { onConflict: "tenant_id,key" });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["altar-ministry-unit"] });
      queryClient.invalidateQueries({ queryKey: ["altar-ministry-people"] });
      toast({ title: "Altar Ministry unit updated" });
      setSettingsOpen(false);
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, updates, caseData }) => {
      const payload = { status: updates.status, resolution_notes: updates.resolution_notes };
      if (isPastoralLeader) payload.assigned_to = updates.assigned_to || null;
      const { error } = await supabase.from("pastoral_care").update(payload).eq("id", id).eq("tenant_id", tenantId);
      if (error) throw error;

    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pastoral-care"] });
      queryClient.invalidateQueries({ queryKey: ["pastoral-history"] });
      toast({ title: "Case updated" });
      setManageDialogOpen(false);
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const caseHeaders = ["Subject", "Member", "Type", "Status", "Confidential", "Assigned To", "Created Date", "Resolution Notes"];
  const caseRows = () => filtered.map(r => [
    r.subject, recordMemberName(r), r.care_type, r.status, r.confidential ? "Yes" : "No",
    r.assigned_to ? (assigneeMap[r.assigned_to] || "") : "", ukDate(r.created_at), r.resolution_notes || "",
  ]);
  const eventHeaders = ["Life Event", "Member", "Event Date", "Stage", "Pastor Requested", "Submitted"];
  const eventRows = () => filteredEvents.map(le => [
    lifeEventTitle(le), recordMemberName(le), ukDate(le.event_date), lifeEventStageLabel(le.stage),
    le.pastor_requested ? "Yes" : "No", ukDate(le.created_at),
  ]);

  const openManage = (c) => {
    setSelectedCase(c);
    setStatusUpdate({ status: c.status, resolution_notes: c.resolution_notes || "", assigned_to: c.assigned_to || "" });
    setManageDialogOpen(true);
  };

  return (
    <div className="space-y-6">
    <ModuleTour tourId="pastoral-care-v1" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-foreground">{counts.total}</p><p className="text-xs text-muted-foreground">Cases &amp; Life Events</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-accent">{counts.Open}</p><p className="text-xs text-muted-foreground">Open</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-primary">{counts["In Progress"]}</p><p className="text-xs text-muted-foreground">In Progress</p></CardContent></Card>
        <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-2xl font-display font-bold text-chart-3">{counts.Resolved}</p><p className="text-xs text-muted-foreground">Resolved</p></CardContent></Card>
      </div>

      <Tabs value={activeTab} onValueChange={v => setParam("tab", v === "cases" ? "" : v)} className="w-full">
        <TabsList className="grid w-full grid-cols-3 max-w-xl h-auto">
          <TabsTrigger data-tour="pc-cases" value="cases" className="gap-1.5 px-1.5 text-xs sm:text-sm"><Heart className="h-4 w-4 hidden sm:block" /> Cases <Badge variant="outline" className="px-1.5">{filtered.length}</Badge></TabsTrigger>
          <TabsTrigger data-tour="pc-life-events" value="events" className="gap-1.5 px-1.5 text-xs sm:text-sm"><Sparkles className="h-4 w-4 hidden sm:block" /> Life Events <Badge variant="outline" className="px-1.5">{filteredEvents.length}</Badge></TabsTrigger>
          <TabsTrigger data-tour="pc-appointments" value="appointments" className="gap-1.5 px-1.5 text-xs sm:text-sm"><CalendarClock className="h-4 w-4 hidden sm:block" /> Appointments</TabsTrigger>
        </TabsList>

        <TabsContent value="cases" className="space-y-6 mt-6">
          <PastoralRecordFilters
            search={search} onSearch={setSearch} searchPlaceholder="Search cases..."
            actions={<>
              {canCreateRequest && (
                <Button data-tour="pc-request" onClick={() => openRequest("care")} className="bg-primary hover:bg-primary/90">
                  <Plus className="h-4 w-4 mr-2" /> New Request
                </Button>
              )}
            </>}
            showAdvanced={canManage}
            from={dateFrom} to={dateTo} onFrom={v => setParam("from", v)} onTo={v => setParam("to", v)}
            stateLabel="Status" state={filterStatus} stateOptions={CASE_STATUS_OPTIONS} onState={v => setParam("status", v)}
            exports={<>
              <Button variant="outline" onClick={() => downloadCsv(`pastoral-care-${today()}.csv`, caseHeaders, caseRows(), csvSafeCell)} disabled={filtered.length === 0}>
                <Download className="h-4 w-4 mr-2" /> CSV
              </Button>
              <PrintReportButton label="Print" buildRows={() => ({ title: "Pastoral Care Report", headers: caseHeaders, rows: caseRows() })} />
            </>}
          />

          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
          ) : casesError ? (
            <Card className="border-0 shadow-sm p-8 text-center text-destructive">Could not load cases: {casesError.message}</Card>
          ) : filtered.length === 0 ? (
            <Card className="border-0 shadow-sm p-12 text-center text-muted-foreground">
              <Heart className="h-10 w-10 mx-auto mb-3 opacity-20" />
              <p className="text-lg font-medium">No cases found</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map(r => (
                <Card key={r.id} className="border-0 shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => setDetailCase(r)}>
                  <CardContent className="p-5">
                    <div className="flex items-start gap-4">
                      <div className="h-10 w-10 rounded-xl bg-chart-5/10 flex items-center justify-center shrink-0">
                        <Heart className="h-5 w-5 text-chart-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <h3 className="font-display font-bold text-foreground">{r.subject}</h3>
                          {r.confidential && <Lock className="h-3.5 w-3.5 text-destructive" />}
                          <Badge className={`border-0 ${statusColors[r.status]}`}>{r.status}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                          {r.members && <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> {r.members.first_name} {r.members.last_name}</span>}
                          <span>{r.care_type}</span>
                          <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {new Date(r.created_at).toLocaleDateString()}</span>
                          {r.assigned_to && assigneeMap[r.assigned_to] && (
                            <span className="flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" /> {assigneeMap[r.assigned_to]}</span>
                          )}
                        </div>
                      </div>
                      {canManage && canAssignCases && (r.status === "Open" || r.status === "In Progress") && (
                        <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); openManage(r); }}>Manage</Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="events" className="space-y-6 mt-6">
          <PastoralRecordFilters
            search={search} onSearch={setSearch} searchPlaceholder="Search life events..."
            actions={<>
              {isAdmin && (
                <Button variant="outline" size="sm" onClick={() => { setAltarSetting(altarUnitName); setSettingsOpen(true); }}>
                  <Settings className="h-4 w-4 mr-2" /> Altar Ministry unit
                </Button>
              )}
              {canCreateRequest && (
                <Button onClick={() => openRequest("lifeEvent")} className="bg-primary hover:bg-primary/90">
                  <Plus className="h-4 w-4 mr-2" /> New Life Event
                </Button>
              )}
            </>}
            showAdvanced={canManageEvents}
            from={dateFrom} to={dateTo} onFrom={v => setParam("from", v)} onTo={v => setParam("to", v)}
            stateLabel="Stage" state={filterStage} stateOptions={LIFE_EVENT_STAGES} onState={v => setParam("stage", v)}
            exports={<>
              <Button variant="outline" onClick={() => downloadCsv(`life-events-${today()}.csv`, eventHeaders, eventRows(), csvSafeCell)} disabled={filteredEvents.length === 0}>
                <Download className="h-4 w-4 mr-2" /> CSV
              </Button>
              <PrintReportButton label="Print" buildRows={() => ({ title: "Life Events Report", headers: eventHeaders, rows: eventRows() })} />
            </>}
          />

          {eventsLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
          ) : eventsError ? (
            <Card className="border-0 shadow-sm p-8 text-center text-destructive">Could not load life events: {eventsError.message}</Card>
          ) : filteredEvents.length === 0 ? (
            <Card className="border-0 shadow-sm p-12 text-center text-muted-foreground">
              <Sparkles className="h-10 w-10 mx-auto mb-3 opacity-20" />
              <p className="text-lg font-medium">{lifeEvents.length === 0 ? "No life events yet" : "No life events found"}</p>
              {lifeEvents.length === 0 && <p className="text-sm mt-1">Submit births, dedications, marriages, or bereavements for pastoral coverage.</p>}
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredEvents.map(le => {
                const canOpen = canOpenEvent(le);
                const open = () => canOpen && setParam("event", le.id);
                return (
                  <Card key={le.id} className="border-0 shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={open}>
                    <CardContent className="p-5">
                      <div className="flex items-start gap-4">
                        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                          <Sparkles className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <h3 className="font-display font-bold text-foreground">
                              {lifeEventTitle(le)}
                            </h3>
                            <LifeEventStageBadge stage={le.stage} />
                            {le.pastor_requested && <Badge variant="outline">Pastor requested</Badge>}
                          </div>
                          <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                            {le.members && <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> {le.members.first_name} {le.members.last_name}</span>}
                            {le.event_date && <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {new Date(le.event_date).toLocaleDateString("en-GB")}</span>}
                            <span>Submitted {new Date(le.created_at).toLocaleDateString("en-GB")}</span>
                          </div>
                        </div>
                        {canOpen && (
                          <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); open(); }}>Open</Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="appointments" className="mt-6">
          <PastoralAppointments showPast={params.get("show") === "past"} onShowPast={v => setParam("show", v ? "past" : "")} canBookForMember={canManage} />
        </TabsContent>
      </Tabs>



      {/* One form for both kinds of request */}
      <PastoralCareRequestDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        myMember={myMember}
        canLogForMember={canManage}
        mode={requestMode}
      />

      <LifeEventApprovalDialog
        open={!!activeLifeEvent}
        onOpenChange={(v) => !v && setParam("event", "")}
        request={activeLifeEvent}
        isRoutedLeader={activeLifeEvent ? (activeLifeEvent.route_user_ids || []).includes(user?.id) : false}
      />

      {/* Altar Ministry unit setting */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="font-display">Altar Ministry unit</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-2">
            <p className="text-xs text-muted-foreground">
              Pick the church unit responsible for life-event pastoral coverage. Members of this unit will see approved life events; the unit's leaders give final approval and assign pastors.
            </p>
            <Label className="text-xs">Unit name</Label>
            <Input value={altarSetting} onChange={e => setAltarSetting(e.target.value)} placeholder="Altar Ministry" />
            <Button onClick={() => saveAltarSetting.mutate(altarSetting || "Altar Ministry")} disabled={saveAltarSetting.isPending} className="w-full">
              {saveAltarSetting.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Case Detail Dialog */}
      <Dialog open={!!detailCase} onOpenChange={(v) => !v && setDetailCase(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              {detailCase?.subject}
              {detailCase?.confidential && <Lock className="h-4 w-4 text-destructive" />}
            </DialogTitle>
          </DialogHeader>
          {detailCase && (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge className={`border-0 ${statusColors[detailCase.status]}`}>{detailCase.status}</Badge>
                <Badge variant="outline">{detailCase.care_type}</Badge>
              </div>
              {detailCase.members && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <User className="h-4 w-4" />
                  <span>{detailCase.members.first_name} {detailCase.members.last_name}</span>
                </div>
              )}
              {detailCase.assigned_to && assigneeMap[detailCase.assigned_to] && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <UserCheck className="h-4 w-4" />
                  <span>Assigned to {assigneeMap[detailCase.assigned_to]}</span>
                </div>
              )}
              <div className="flex items-center gap-2 text-muted-foreground">
                <CalendarDays className="h-4 w-4" />
                <span>{new Date(detailCase.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span>
              </div>
              {detailCase.description && (
                <div>
                  <p className="font-medium text-foreground mb-1">Description</p>
                  <p className="whitespace-pre-wrap text-muted-foreground">{detailCase.description}</p>
                </div>
              )}
              {detailCase.resolution_notes && (
                <div>
                  <p className="font-medium text-foreground mb-1">Resolution Notes</p>
                  <p className="whitespace-pre-wrap text-muted-foreground">{detailCase.resolution_notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Manage Case Dialog */}
      <Dialog open={manageDialogOpen} onOpenChange={setManageDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-display">Manage Case</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            {isPastoralLeader && pastoralUnitMembers.length > 0 && (
              <div>
                <Label>Assign To</Label>
                <Select value={statusUpdate.assigned_to || "unassigned"} onValueChange={v => setStatusUpdate(f => ({ ...f, assigned_to: v === "unassigned" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Select unit member" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">- Unassigned -</SelectItem>
                    {pastoralUnitMembers.map(p => (
                      <SelectItem key={p.user_id} value={p.user_id}>{p.full_name || p.email}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Status</Label>
              <Select value={statusUpdate.status} onValueChange={v => setStatusUpdate(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CARE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Resolution Notes</Label><Textarea value={statusUpdate.resolution_notes} onChange={e => setStatusUpdate(f => ({ ...f, resolution_notes: e.target.value }))} rows={3} /></div>
            <Button onClick={() => updateMutation.mutate({ id: selectedCase.id, updates: statusUpdate, caseData: selectedCase })} disabled={updateMutation.isPending} className="w-full bg-primary">
              {updateMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Update Case
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
