import React, { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import WSFAttendanceTab from "@/components/wsf/WSFAttendanceTab";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import WSFCentreMembersDialog from "@/components/wsf/WSFCentreMembersDialog";
import WSFCreationReport from "@/components/wsf/WSFCreationReport";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import ModuleTour from "@/components/tour/ModuleTour";

export default function WSFManagement() {
  const { isAdmin, isWSFLeader, isReportsOfficer, user } = useAuth();
  const { tenantId, scopeQuery } = useTenantQuery();
  const [selectedCentre, setSelectedCentre] = useState(null);

  const { data: myMember } = useQuery({
    queryKey: ["my-member-record", user?.id, tenantId],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data } = await supabase.from("members").select("id").eq("user_id", user.id).eq("tenant_id", tenantId).maybeSingle();
      return data;
    },
    enabled: !!user?.id && !isAdmin,
  });

  const { data: centres = [] } = useQuery({
    queryKey: ["wsf-centres", tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(supabase.from("wsf_centres").select("*").order("name"));
      if (error) throw error;
      return data;
    },
  });

  const { data: zones = [] } = useQuery({
    queryKey: ["wsf-zones", tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(supabase.from("wsf_zones").select("*").order("name"));
      if (error) throw error;
      return data;
    },
  });

  const leaderIds = useMemo(() => {
    const ids = new Set();
    centres.forEach(c => {
      if (c.leader_id) ids.add(c.leader_id);
      if (c.host_member_id) ids.add(c.host_member_id);
    });
    return Array.from(ids);
  }, [centres]);

  const { data: centreMembers = [] } = useQuery({
    queryKey: ["wsf-centre-members", leaderIds, tenantId],
    queryFn: async () => {
      if (leaderIds.length === 0) return [];
      const { data, error } = await scopeQuery(
        supabase.from("members").select("id, first_name, last_name").in("id", leaderIds)
      );
      if (error) throw error;
      return data;
    },
    enabled: leaderIds.length > 0,
  });

  // Get member counts per centre for leaders/hosts
  const ledCentres = !isAdmin && myMember
    ? centres.filter(c => c.leader_id === myMember.id || c.host_member_id === myMember.id)
    : [];
  const isHomeCellHost = !isAdmin && myMember
    ? centres.some(c => c.host_member_id === myMember.id)
    : false;

  const visibleCentres = (isAdmin || isReportsOfficer) ? centres : ledCentres;

  const { data: memberCounts = {} } = useQuery({
    queryKey: ["wsf-member-counts", ledCentres.map(c => c.id), tenantId],
    queryFn: async () => {
      const counts = {};
      for (const centre of ledCentres) {
        const { count } = await scopeQuery(
          supabase.from("members").select("id", { count: "exact", head: true }).eq("wsf_centre_id", centre.id)
        );
        counts[centre.id] = count || 0;
      }
      return counts;
    },
    enabled: ledCentres.length > 0,
  });

  if (!isAdmin && !isWSFLeader && !isReportsOfficer && !isHomeCellHost) {
    return (
      <Card className="border-0 shadow-sm">
        <CardContent className="p-8 text-center text-muted-foreground">
          You don't have access to Home Cell management.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <ModuleTour tourId="wsf-v1" />
      <div>
        <h2 className="text-lg font-display font-bold text-foreground">Home Cell</h2>
        <p className="text-sm text-muted-foreground">Attendance{isAdmin ? " and reports" : ""}</p>
      </div>

      <Tabs defaultValue="attendance" className="space-y-4">
        <TabsList>
          <TabsTrigger data-tour="wsf-attendance" value="attendance">Attendance</TabsTrigger>
          {isAdmin && <TabsTrigger value="created">Home Cells Created</TabsTrigger>}
        </TabsList>

        <TabsContent value="attendance" className="space-y-6">
          <WSFAttendanceTab centres={visibleCentres} />

          {!isAdmin && ledCentres.length > 0 && (
            <>
              <div>
                <h2 data-tour="wsf-members" className="text-lg font-display font-bold text-foreground">My Centre Members</h2>
                <p className="text-sm text-muted-foreground">View members assigned to your centre</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {ledCentres.map(centre => (
                  <Card
                    key={centre.id}
                    className="cursor-pointer hover:bg-muted/50 transition-colors border"
                    onClick={() => setSelectedCentre(centre)}
                  >
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{centre.name}</p>
                      </div>
                      <Badge variant="secondary" className="font-mono">
                        {memberCounts[centre.id] ?? "…"}
                      </Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <WSFCentreMembersDialog
                open={!!selectedCentre}
                onOpenChange={(open) => { if (!open) setSelectedCentre(null); }}
                centre={selectedCentre}
                isReadOnly={true}
              />
            </>
          )}
        </TabsContent>

        {isAdmin && (
          <TabsContent value="created">
            <WSFCreationReport centres={visibleCentres} zones={zones} members={centreMembers} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
