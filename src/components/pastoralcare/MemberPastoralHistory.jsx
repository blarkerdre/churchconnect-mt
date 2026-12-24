import React from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Lock } from "lucide-react";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { useTenant } from "@/contexts/TenantContext";
import { LifeEventStageBadge } from "@/components/pastoralcare/LifeEventApprovalDialog";
import { CARE_STATUS_COLORS as statusColors } from "@/lib/pastoral-records";

export default function MemberPastoralHistory({ memberId }) {
  const { tenantId, scopeQuery } = useTenantQuery();
  const { tenantSlug } = useTenant();

  const { data: records = [], isLoading, error } = useQuery({
    queryKey: ["pastoral-history", tenantId, memberId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        supabase.from("pastoral_care").select("*, life_event_requests(id, stage, event_date)").eq("member_id", memberId).order("created_at", { ascending: false })
      );
      if (error) throw error;
      return data;
    },
    enabled: !!memberId && !!tenantId,
  });

  if (isLoading) return <p className="text-xs text-muted-foreground py-2">Loading pastoral history...</p>;
  if (error) return <p className="text-xs text-destructive py-2">Could not load pastoral history: {error.message}</p>;
  if (!records.length) return <p className="text-xs text-muted-foreground py-2">No pastoral care records for this member.</p>;

  return (
    <div className="space-y-2">
      {records.map((r) => {
        // Present only when this person is allowed to see the life event itself.
        const lifeEvent = [r.life_event_requests].flat().filter(Boolean)[0];
        return (
        <div key={r.id} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border border-border text-sm">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <span className="font-medium text-foreground">{r.subject}</span>
              {r.confidential && <Lock className="h-3 w-3 text-destructive" />}
            </div>
            {r.description && <p className="whitespace-pre-wrap text-muted-foreground mt-1">{r.description}</p>}
            {r.resolution_notes && <p className="whitespace-pre-wrap mt-1"><b>Resolution:</b> {r.resolution_notes}</p>}
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              <span>{r.care_type}</span>
              {r.created_at && <span>• {format(new Date(r.created_at), "d MMM yyyy")}</span>}
              {lifeEvent?.event_date && <span>• Event on {format(new Date(lifeEvent.event_date), "d MMM yyyy")}</span>}
            </div>
            {lifeEvent && (
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <LifeEventStageBadge stage={lifeEvent.stage} />
                <Link className="text-xs font-medium text-primary underline" to={`${tenantSlug ? `/t/${tenantSlug}` : ""}/pastoral-care?tab=events&event=${lifeEvent.id}`}>
                  Open life event
                </Link>
              </div>
            )}
          </div>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${statusColors[r.status] || ""}`}>
            {r.status}
          </span>
        </div>
        );
      })}
    </div>
  );
}
