import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClipboardList, Plus, FileBarChart, Loader2, ChevronRight, Users, ChevronDown } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import UnitTaskFormDialog from "@/components/unitTasks/UnitTaskFormDialog";
import UnitTaskDetailPanel from "@/components/unitTasks/UnitTaskDetailPanel";
import UnitTaskReportDialog from "@/components/unitTasks/UnitTaskReportDialog";
import ServiceRosterDialog from "@/components/unitTasks/ServiceRosterDialog";
import ModuleTour from "@/components/tour/ModuleTour";

const priorityColor = {
  Urgent: "bg-destructive/10 text-destructive",
  High: "bg-chart-5/10 text-chart-5",
  Medium: "bg-accent/10 text-accent",
  Low: "bg-muted text-muted-foreground",
};
const statusColor = {
  Open: "bg-primary/10 text-primary",
  Completed: "bg-chart-3/10 text-chart-3",
  Cancelled: "bg-muted text-muted-foreground",
};
const assignStatusColor = {
  Pending: "bg-accent/10 text-accent",
  Acknowledged: "bg-primary/10 text-primary",
  Completed: "bg-chart-3/10 text-chart-3",
};

export default function UnitTasks() {
  const { user, isAdmin, isUnitLeader, leaderUnits, myUnits = [], roles } = useAuth();
  const { tenantId } = useTenantQuery();
  const queryClient = useQueryClient();
  const isSuperAdmin = roles.includes("super_admin");
  const canLead = isAdmin || isUnitLeader || isSuperAdmin;
  // Plain unit member (no leader role) still gets a read-only view of their unit's tasks
  const isUnitMemberOnly = !canLead && (myUnits?.length || 0) > 0;
  const canViewUnit = canLead || isUnitMemberOnly;

  // Units available for filter/scoping. Leaders see their leaderUnits; plain members see their myUnits.
  const { data: unitRows = [] } = useQuery({
    queryKey: ["active-units-for-tasks", tenantId, isAdmin, (leaderUnits || []).join("|"), (myUnits || []).join("|")],
    enabled: !!tenantId && canViewUnit,
    queryFn: async () => {
      if (isAdmin || isSuperAdmin) {
        let q = supabase
          .from("church_units")
          .select("name, is_active")
          .eq("tenant_id", tenantId)
          .order("name");
        const { data, error } = await q;
        if (error) return [];
        return (data || []).filter((r) => r.name).map((r) => ({ name: r.name, is_active: r.is_active }));
      }
      // Union of leader + member units (dedupe case-insensitive)
      const seen = new Set();
      const out = [];
      [...(leaderUnits || []), ...(myUnits || [])].forEach((u) => {
        const k = String(u || "").toLowerCase();
        if (k && !seen.has(k)) { seen.add(k); out.push({ name: u, is_active: true }); }
      });
      return out;
    },
  });
  const allUnits = useMemo(() => unitRows.map((r) => r.name), [unitRows]);
  const hiddenUnitNames = useMemo(() => new Set(unitRows.filter((r) => r.is_active === false).map((r) => r.name)), [unitRows]);

  const [activeTab, setActiveTab] = useState(canViewUnit ? "leading" : "mine");
  const [unitFilter, setUnitFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("Open");
  const [formOpen, setFormOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [editing, setEditing] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const didSetInitialLeaderTab = useRef(false);

  useEffect(() => {
    if (canViewUnit && !didSetInitialLeaderTab.current) {
      setActiveTab("leading");
      didSetInitialLeaderTab.current = true;
    }
    if (!canViewUnit) didSetInitialLeaderTab.current = false;
  }, [canViewUnit, activeTab]);


  // Tasks for "Leading" tab
  const { data: leadTasks = [], isLoading: leadLoading, isFetching: leadFetching, error: leadError, refetch: refetchLead } = useQuery({
    queryKey: ["leading-tasks", tenantId, unitFilter, statusFilter, allUnits.join("|")],
    enabled: !!tenantId && canViewUnit,
    queryFn: async () => {
      let q = supabase
        .from("unit_tasks")
        .select("*, unit_task_assignments(id, status)")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (unitFilter !== "All") q = q.eq("unit_name", unitFilter);
      else if (!isAdmin && !isSuperAdmin) q = q.in("unit_name", allUnits.length ? allUnits : ["__none__"]);
      if (statusFilter !== "All") q = q.eq("status", statusFilter);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
    staleTime: 0,
  });


  // My assignments
  const { data: myAssignments = [], isLoading: mineLoading, refetch: refetchMine } = useQuery({
    queryKey: ["my-assignments", tenantId, user?.id],
    enabled: !!tenantId && !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_task_assignments")
        .select("*, unit_tasks(*)")
        .eq("tenant_id", tenantId)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 0,
  });

  const mineGrouped = useMemo(() => {
    const buckets = { Pending: [], Acknowledged: [], Completed: [] };
    myAssignments.forEach((a) => {
      if (!a.unit_tasks) return;
      (buckets[a.status] || buckets.Pending).push(a);
    });
    return buckets;
  }, [myAssignments]);

  const onChanged = () => {
    if (canViewUnit) setActiveTab("leading");
    setStatusFilter("Open");
    queryClient.invalidateQueries({ queryKey: ["leading-tasks"] });
    queryClient.invalidateQueries({ queryKey: ["my-assignments"] });
    refetchLead();
    refetchMine();
  };


  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
    <ModuleTour tourId="unit-tasks-v1" />
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-6 w-6 text-primary" />
          <h1 className="font-display text-2xl font-bold">Unit Tasks</h1>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {canLead && (
            <>
              <Button data-tour="tasks-report" variant="outline" onClick={() => setReportOpen(true)}>
                <FileBarChart className="h-4 w-4 mr-2" /> Report
              </Button>
              <Button data-tour="tasks-new" variant="outline" onClick={() => setRosterOpen(true)} disabled={!allUnits.length}>
                <Users className="h-4 w-4 mr-2" /> New Service Roster
              </Button>
            </>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          {canViewUnit && (
            <TabsTrigger value="leading">{canLead ? "Leading" : "My Unit"}</TabsTrigger>
          )}
          <TabsTrigger value="mine">My Tasks ({myAssignments.filter((a) => a.status !== "Completed").length})</TabsTrigger>
        </TabsList>

        {canViewUnit && (

          <TabsContent value="leading" className="space-y-4 mt-4">
            <div className="flex flex-wrap gap-3">
              <Select value={unitFilter} onValueChange={setUnitFilter}>
                <SelectTrigger className="w-56"><SelectValue placeholder="Unit" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All my units</SelectItem>
                  {allUnits.map((u) => (
                    <SelectItem key={u} value={u}>
                      <span className="inline-flex items-center gap-1.5">
                        {u}
                        {hiddenUnitNames.has(u) && (
                          <span className="text-[9px] uppercase px-1 rounded bg-muted text-muted-foreground">Hidden</span>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All statuses</SelectItem>
                  <SelectItem value="Open">Open</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {leadError && (
              <Card><CardContent className="py-4 text-sm text-destructive">Unable to load leading tasks: {leadError.message}</CardContent></Card>
            )}
            {leadFetching && !leadLoading && (
              <p className="text-xs text-muted-foreground">Refreshing tasks…</p>
            )}
            {leadLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : leadTasks.length === 0 ? (
              <Card><CardContent className="py-12 text-center text-muted-foreground">{canLead ? "No tasks yet. Create one to get started." : "No tasks for your unit yet."}</CardContent></Card>
            ) : (() => {
              // Split into ungrouped tasks and rosters keyed by group_id
              const ungrouped = [];
              const groupsMap = new Map();
              for (const t of leadTasks) {
                if (t.group_id) {
                  if (!groupsMap.has(t.group_id)) groupsMap.set(t.group_id, []);
                  groupsMap.get(t.group_id).push(t);
                } else {
                  ungrouped.push(t);
                }
              }
              const groups = Array.from(groupsMap.entries()).map(([id, tasks]) => {
                const sample = tasks[0];
                const ts = new Date(sample.created_at || 0).getTime();
                return { id, tasks, sample, ts };
              }).sort((a, b) => b.ts - a.ts);

              const renderTaskCard = (t) => {
                const total = t.unit_task_assignments?.length || 0;
                const done = (t.unit_task_assignments || []).filter((a) => a.status === "Completed").length;
                const ack = (t.unit_task_assignments || []).filter((a) => a.status !== "Pending").length;
                return (
                  <Card key={t.id} className="cursor-pointer hover:shadow-md transition" onClick={() => setSelected(t)}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold truncate">{t.title}</h3>
                          <p className="text-xs text-muted-foreground">{t.unit_name}{t.due_date ? ` · due ${t.due_date}` : ""}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                      {t.description && <p className="text-sm text-muted-foreground line-clamp-2">{t.description}</p>}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge className={priorityColor[t.priority]}>{t.priority}</Badge>
                        <Badge className={statusColor[t.status]}>{t.status}</Badge>
                        <span className="text-muted-foreground ml-auto">{ack}/{total} ack · {done} done</span>
                      </div>
                    </CardContent>
                  </Card>
                );
              };

              return (
                <div className="space-y-4">
                  {groups.map((g) => {
                    const isOpen = !!expandedGroups[g.id];
                    const totalDone = g.tasks.filter((t) => t.status === "Completed").length;
                    return (
                      <div key={g.id} className="border border-border rounded-md overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedGroups((p) => ({ ...p, [g.id]: !p[g.id] }))}
                          className="w-full flex items-center gap-3 px-4 py-3 bg-muted/40 hover:bg-muted/60 text-left"
                        >
                          <Users className="h-4 w-4 text-primary" />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-sm truncate">
                              {g.sample.service_type || "Service"} - {g.sample.service_date || ""}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                              {g.sample.unit_name} · {g.tasks.length} member{g.tasks.length === 1 ? "" : "s"} · {totalDone}/{g.tasks.length} done
                            </div>
                          </div>
                          {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                        </button>
                        {isOpen && (
                          <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 bg-background">
                            {g.tasks.map(renderTaskCard)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {ungrouped.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {ungrouped.map(renderTaskCard)}
                    </div>
                  )}
                </div>
              );
            })()}
          </TabsContent>
        )}

        <TabsContent value="mine" className="space-y-4 mt-4">
          {mineLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : myAssignments.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">No tasks assigned to you.</CardContent></Card>
          ) : (
            ["Pending", "Acknowledged", "Completed"].map((bucket) => (
              mineGrouped[bucket].length > 0 && (
                <div key={bucket} className="space-y-2">
                  <h3 className="font-semibold text-sm text-muted-foreground">{bucket} ({mineGrouped[bucket].length})</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {mineGrouped[bucket].map((a) => (
                      <Card key={a.id} className="cursor-pointer hover:shadow-md transition" onClick={() => setSelected(a.unit_tasks)}>
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <h3 className="font-semibold truncate">{a.unit_tasks.title}</h3>
                              <p className="text-xs text-muted-foreground">
                                {a.unit_tasks.unit_name}{a.unit_tasks.due_date ? ` · due ${a.unit_tasks.due_date}` : ""}
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </div>
                          {a.unit_tasks.description && (
                            <p className="text-sm text-muted-foreground line-clamp-2">{a.unit_tasks.description}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge className={priorityColor[a.unit_tasks.priority]}>{a.unit_tasks.priority}</Badge>
                            <Badge className={assignStatusColor[a.status]}>{a.status}</Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )
            ))
          )}
        </TabsContent>
      </Tabs>

      <UnitTaskFormDialog
        open={formOpen}
        onOpenChange={(v) => { setFormOpen(v); if (!v) setEditing(null); }}
        unitOptions={allUnits}
        hiddenUnitNames={hiddenUnitNames}
        defaultUnit={unitFilter !== "All" ? unitFilter : ""}
        task={editing}
        onSaved={onChanged}
      />
      <UnitTaskReportDialog open={reportOpen} onOpenChange={setReportOpen} unitOptions={allUnits} hiddenUnitNames={hiddenUnitNames} />
      <ServiceRosterDialog
        open={rosterOpen}
        onOpenChange={setRosterOpen}
        unitOptions={allUnits}
        defaultUnit={unitFilter !== "All" ? unitFilter : ""}
        onSaved={onChanged}
      />
      <UnitTaskDetailPanel
        open={!!selected}
        onOpenChange={(v) => !v && setSelected(null)}
        task={selected}
        canManage={canLead && selected && (isAdmin || isSuperAdmin || (leaderUnits || []).some((u) => u.toLowerCase() === (selected.unit_name || "").toLowerCase()))}
        onEdit={(t) => { setSelected(null); setEditing(t); setFormOpen(true); }}
        onChanged={onChanged}
      />
    </div>
  );
}
