import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MemberPastoralHistory from "@/components/pastoralcare/MemberPastoralHistory";
import { useUnitMembership } from "@/hooks/useUnitMembership";
import { csvSafeCell } from "@/lib/csv-safe";
import React, { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import AudienceFilter from "@/components/comms/AudienceFilter";
import { Plus, Search, Download, Upload, Mail, Phone, MoreVertical, Edit, Trash2, Loader2, QrCode, Link2, Unlink2, Award } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import MemberFormDialog from "@/components/members/MemberFormDialog";
import MemberAvatar from "@/components/members/MemberAvatar";
import RegistrationQRCode from "@/components/members/RegistrationQRCode";
import BulkImportDialog from "@/components/members/BulkImportDialog";
import IssueCertificateDialog from "@/components/certificates/IssueCertificateDialog";
import DangerConfirmDialog from "@/components/exams/DangerConfirmDialog";
import { logAudit } from "@/lib/audit";
import { useAuth } from "@/hooks/useAuth";
import { useSubFeature, useTenantFeatureEnabled } from "@/hooks/useSubFeature";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import ModuleTour from "@/components/tour/ModuleTour";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import UserChurchBadges, { useUserChurches } from "@/components/tenants/UserChurchBadges";
import { filterMembers, getMemberSummary } from "@/lib/member-filters";

const statusColors = {
  "Active": "bg-chart-3/10 text-chart-3",
  "Inactive": "bg-muted text-muted-foreground",
  "New Convert": "bg-accent/10 text-accent",
  "First Timer": "bg-chart-4/10 text-chart-4",
  "Bible School": "bg-chart-2/10 text-chart-2",
};

export default function Members() {
  const { isAdmin, isUnitLeader, isWSFLeader, isReportsOfficer, user, loading: authLoading, myMember, leaderUnits, myUnits, roles } = useAuth();
  const { isMemberOfUnit: isPastoralMember } = useUnitMembership("Pastoral Care");
  const pastoralOn = useTenantFeatureEnabled("/pastoral-care");
  const canViewPastoralHistory = pastoralOn && (isAdmin || isPastoralMember || (leaderUnits || []).some(u => u.toLowerCase() === "pastoral care"));
  const [historyMember, setHistoryMember] = useState(null);
  const isSuperAdmin = (roles || []).includes("super_admin");
  const { tenantId, scopeQuery } = useTenantQuery();
  const isLeader = isUnitLeader || isWSFLeader;
  const unitMemberOnly = !isAdmin && !isUnitLeader && !isWSFLeader && !isReportsOfficer && (myUnits?.length || 0) > 0;
  const viewOnly = (isLeader || isReportsOfficer || unitMemberOnly) && !isAdmin;
  const unitLeaderReadOnly = (isUnitLeader || unitMemberOnly) && !isAdmin;

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ status: "all", unit: "all", dateFrom: null, dateTo: null, account: "all", gender: "all", wsfCentreId: "all" });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [certMember, setCertMember] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [linkUserId, setLinkUserId] = useState(null);
  const [prefill, setPrefill] = useState(null);
  const queryClient = useQueryClient();
  const confirmAction = useConfirmDelete();

  // Accounts that belong to this church but have no directory record linked
  // to them. Split into likely duplicates (a matching member record already
  // exists) and genuinely missing records.
  const { data: unlinkedAccounts = [] } = useQuery({
    queryKey: ["memberships-without-directory", tenantId],
    enabled: !!tenantId && !!isAdmin,
    queryFn: async () => {
      const [{ data: memberships, error: mErr }, { data: rows, error: rErr }] = await Promise.all([
        supabase.from("tenant_memberships").select("user_id").eq("tenant_id", tenantId),
        supabase.from("members").select("id, first_name, last_name, email, user_id").eq("tenant_id", tenantId),
      ]);
      if (mErr) throw mErr;
      if (rErr) throw rErr;
      const linked = new Set((rows || []).filter(r => r.user_id).map(r => r.user_id));
      const missing = (memberships || []).map(m => m.user_id).filter(id => id && !linked.has(id));
      if (missing.length === 0) return [];
      const { data: profs, error } = await supabase
        .from("profiles")
        .select("user_id, full_name, email")
        .in("user_id", missing);
      if (error) throw error;

      const normEmail = (e) => {
        const raw = (e || "").trim().toLowerCase();
        const [local, domain = ""] = raw.split("@");
        if (!local) return "";
        return `${local.split("+")[0].replace(/\./g, "")}@${domain.replace(/^gmaill\./, "gmail.")}`;
      };
      const normName = (n) => (n || "").trim().toLowerCase().replace(/\s+/g, " ");

      return (profs || []).map(p => {
        const pe = normEmail(p.email);
        const pn = normName(p.full_name);
        const suggested =
          (pe && (rows || []).find(m => normEmail(m.email) === pe)) ||
          (pn && (rows || []).find(m => {
            const full = normName(`${m.first_name} ${m.last_name}`);
            const reversed = normName(`${m.last_name} ${m.first_name}`);
            return full === pn || reversed === pn;
          })) ||
          null;
        return { ...p, suggestedMember: suggested || null };
      });
    },
  });



  const { enabled: canAddMember } = useSubFeature("members.add_member");
  const { enabled: canBulkImport } = useSubFeature("members.bulk_import");
  const { enabled: canQrCode } = useSubFeature("members.qr_code");
  const { enabled: canCertificateSub } = useSubFeature("members.certificate");
  const certModuleOn = useTenantFeatureEnabled("/certificates");
  const canCertificate = canCertificateSub && certModuleOn;
  const { enabled: canCsvExport } = useSubFeature("members.csv_export");

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["members", user?.id, isAdmin, viewOnly, myMember?.id, tenantId],
    queryFn: async () => {
      if (isAdmin || viewOnly) {
        const { data, error } = await scopeQuery(
          supabase.from("members").select("*").order("created_at", { ascending: false })
        );
        if (error) throw error;
        return data;
      } else {
        const { data, error } = await scopeQuery(
          supabase.from("members").select("*").eq("user_id", user?.id).order("created_at", { ascending: false })
        );
        if (error) throw error;
        return data;
      }
    },
    enabled: !!user?.id && !authLoading && !!tenantId,
    refetchOnWindowFocus: true,
    refetchInterval: isAdmin || viewOnly ? 5000 : false,
  });

  const deleteMutation = useMutation({
    mutationFn: async (member) => {
      // Unlink from any WSF centre leadership before deleting
      await supabase.from("wsf_centres").update({ leader_id: null }).eq("leader_id", member.id).eq("tenant_id", tenantId);
      const { error } = await supabase.from("members").delete().eq("id", member.id).eq("tenant_id", tenantId);
      if (error) throw error;

      // If member had a linked auth account, try to delete that too - but
      // only when they have no memberships in other tenants (so we never
      // strand a user who still belongs to another church).
      let authOutcome = "no_account"; // no_account | deleted | retained_other_tenants | retained_error
      if (member.user_id) {
        // Also drop this tenant's membership row so a stale row doesn't
        // keep the auth account alive for a user we just deleted here.
        await supabase.from("tenant_memberships")
          .delete()
          .eq("user_id", member.user_id)
          .eq("tenant_id", tenantId);

        const { count } = await supabase
          .from("tenant_memberships")
          .select("id", { count: "exact", head: true })
          .eq("user_id", member.user_id);

        if ((count ?? 0) > 0) {
          authOutcome = "retained_other_tenants";
        } else {
          const { data, error: fnError } = await supabase.functions.invoke("admin-delete-user", {
            body: { user_id: member.user_id },
          });
          if (fnError || data?.error) {
            console.warn("Could not delete auth account:", fnError?.message || data?.error);
            authOutcome = "retained_error";
          } else {
            authOutcome = "deleted";
          }
        }
      }
      return { authOutcome };
    },
    onSuccess: ({ authOutcome }) => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      const messages = {
        no_account: "Member deleted",
        deleted: "Member and login account deleted",
        retained_other_tenants: "Member deleted. Login retained - user still belongs to another church.",
        retained_error: "Member deleted, but the login account could not be removed. Only a super-admin can delete login accounts.",
      };
      toast({
        title: messages[authOutcome] || "Member deleted",
        variant: authOutcome === "retained_error" ? "destructive" : "default",
      });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  // For unit leaders and plain unit members (non-admin), filter to only members in their units
  const scopingUnits = unitMemberOnly ? (myUnits || []) : (leaderUnits || []);
  const unitFilteredMembers = unitLeaderReadOnly
    ? members.filter(m => {
        if (!m.church_unit) return false;
        const memberUnits = m.church_unit.split(",").map(u => u.trim().toLowerCase());
        return scopingUnits.some(lu => memberUnits.includes(lu.toLowerCase()));
      })
    : members;


  const filtered = filterMembers(unitFilteredMembers, { search, filters });
  const PAGE_SIZE = 50;
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  React.useEffect(() => { setPage(0); }, [search, filters]);
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const memberSummary = getMemberSummary(filtered);

  // Super admins can see every church a linked member belongs to
  const { data: churchesByUser = {} } = useUserChurches(
    filtered.map((m) => m.user_id),
    isSuperAdmin
  );

  const openNew = () => {
    setEditingMember(null);
    setLinkUserId(null);
    setPrefill(null);
    setDialogOpen(true);
  };

  const openEdit = (m) => {
    setEditingMember(m);
    setLinkUserId(null);
    setPrefill(null);
    setDialogOpen(true);
  };

  const addAccountToDirectory = (acct) => {
    const parts = (acct.full_name || "").trim().split(/\s+/);
    setEditingMember(null);
    setLinkUserId(acct.user_id);
    setPrefill({
      first_name: parts[0] || "",
      last_name: parts.slice(1).join(" ") || "",
      email: acct.email || "",
    });
    setDialogOpen(true);
  };

  const linkAccountToMember = async (acct) => {
    const target = acct.suggestedMember;
    if (!target) return;
    const ok = await confirmAction({
      title: "Link this account",
      description: `Connect ${acct.email || acct.full_name} to the directory record for ${target.first_name} ${target.last_name}.${target.user_id ? " This replaces the account currently linked to that record." : ""}`,
    });
    if (!ok) return;
    const clash = members.find(m => m.user_id === acct.user_id && m.id !== target.id);
    if (clash) {
      toast({ title: "Already linked", description: `This account is already linked to ${clash.first_name} ${clash.last_name}.`, variant: "destructive" });
      return;
    }
    const { error } = await supabase
      .from("members")
      .update({ user_id: acct.user_id })
      .eq("id", target.id)
      .eq("tenant_id", tenantId);
    if (error) {
      toast({ title: "Could not link account", description: error.message, variant: "destructive" });
      return;
    }
    logAudit("member_link_account", "members", target.id, { user_id: acct.user_id, email: acct.email }, tenantId);
    queryClient.invalidateQueries({ queryKey: ["members"] });
    queryClient.invalidateQueries({ queryKey: ["memberships-without-directory"] });
    toast({ title: "Account linked", description: `${target.first_name} ${target.last_name} is now linked to this login.` });
  };




  const handleDelete = (member) => {
    setDeleteTarget(member);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const hasAccount = !!deleteTarget.user_id;
    await new Promise((resolve, reject) => {
      deleteMutation.mutate(deleteTarget, {
        onSuccess: () => resolve(),
        onError: (err) => reject(err),
      });
    });
    logAudit("member_delete", "members", deleteTarget.id, {
      member_name: `${deleteTarget.first_name} ${deleteTarget.last_name}`,
      auth_account_deleted: hasAccount,
    }, tenantId);
    setDeleteTarget(null);
  };

  const handleDownloadCSV = () => {
    const headers = ["First Name", "Last Name", "Email", "Phone", "Status", "Gender", "Occupation", "Nationality", "Church Unit", "Membership Date"];
    const rows = filtered.map(m => [m.first_name, m.last_name, m.email, m.phone, m.membership_status, m.gender, m.occupation, m.nationality, m.church_unit, m.membership_date]);
    const csv = [headers, ...rows].map(r => r.map(csvSafeCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "members.csv";
    a.click();
  };

  // Check if current member can edit (own profile or admin; unit leaders are view-only)
  const canEditMember = (m) => !unitLeaderReadOnly && (isAdmin || m.user_id === user?.id);

  return (
    <div className="space-y-6">
    <ModuleTour tourId="members-v1" />
      {/* Controls */}
      {!(isReportsOfficer && !isAdmin) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-1">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search members..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(isAdmin || (isUnitLeader && !unitLeaderReadOnly)) && (
              <>
                {canQrCode && (
                  <Button variant="outline" size="sm" onClick={() => setQrOpen(true)} className="gap-1.5 shrink-0">
                    <QrCode className="h-4 w-4" /><span className="hidden sm:inline">QR Code</span>
                  </Button>
                )}
                {canCsvExport && (
                  <Button variant="outline" size="sm" onClick={handleDownloadCSV} className="gap-1.5 shrink-0">
                    <Download className="h-4 w-4" /><span className="hidden sm:inline">CSV</span>
                  </Button>
                )}
                {canBulkImport && (
                  <Button data-tour="members-import" variant="outline" size="sm" onClick={() => setImportOpen(true)} className="gap-1.5 shrink-0">
                    <Upload className="h-4 w-4" /><span className="hidden sm:inline">Import CSV</span>
                  </Button>
                )}
                {canAddMember && (
                  <Button data-tour="members-add" onClick={openNew} className="bg-primary hover:bg-primary/90 w-full sm:w-auto">
                    <Plus className="h-4 w-4 mr-2" /> Register Member
                  </Button>
                )}
              </>
            )}
          </div>

        </div>
      )}

      {/* Accounts with church access but no directory record linked */}
      {isAdmin && unlinkedAccounts.length > 0 && (() => {
        const dupes = unlinkedAccounts.filter(a => a.suggestedMember);
        const missing = unlinkedAccounts.filter(a => !a.suggestedMember);
        return (
        <Card className="border-0 shadow-sm bg-accent/5">
          <CardContent className="p-4 space-y-4">
            <div>
              <p className="text-sm font-medium text-foreground">
                {unlinkedAccounts.length} login account{unlinkedAccounts.length > 1 ? "s" : ""} with access to this church {unlinkedAccounts.length > 1 ? "aren't" : "isn't"} connected to a directory record
              </p>
              <p className="text-xs text-muted-foreground">
                Some are duplicate sign-ups of people already in the directory - link those instead of adding them again. The rest have never been added.
              </p>
            </div>

            {dupes.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Possible duplicate accounts</p>
                {dupes.map(a => (
                  <div key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background p-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{a.full_name || "-"}</p>
                      <p className="text-xs text-muted-foreground truncate">{a.email || ""}</p>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        Matches directory record: {a.suggestedMember.first_name} {a.suggestedMember.last_name}
                        {a.suggestedMember.email ? ` <${a.suggestedMember.email}>` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={() => linkAccountToMember(a)} className="gap-1.5">
                        <Link2 className="h-4 w-4" /> Link this account
                      </Button>
                      {canAddMember && (
                        <Button size="sm" variant="outline" onClick={() => addAccountToDirectory(a)}>
                          Add as new
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {missing.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Not in the directory</p>
                {missing.map(a => (
                  <div key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background p-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{a.full_name || "-"}</p>
                      <p className="text-xs text-muted-foreground truncate">{a.email || ""}</p>
                    </div>
                    {canAddMember && (
                      <Button size="sm" variant="outline" onClick={() => addAccountToDirectory(a)} className="gap-1.5">
                        <Plus className="h-4 w-4" /> Add to directory
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

          </CardContent>
        </Card>
        );
      })()}




      {/* Filters */}
      {(isAdmin || viewOnly) && (
        <div data-tour="members-filters">
          <AudienceFilter filters={filters} onChange={setFilters} />
        </div>
      )}


      {/* Stats row - admins and leaders */}
      {(isAdmin || viewOnly) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-xl sm:text-2xl font-display font-bold text-foreground">{memberSummary.total}</p><p className="text-xs text-muted-foreground">Total</p></CardContent></Card>
          <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-xl sm:text-2xl font-display font-bold text-chart-3">{memberSummary.active}</p><p className="text-xs text-muted-foreground">Active</p></CardContent></Card>
          <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-xl sm:text-2xl font-display font-bold text-accent">{memberSummary.newConverts}</p><p className="text-xs text-muted-foreground">New Converts</p></CardContent></Card>
          <Card className="border-0 shadow-sm"><CardContent className="p-4 text-center"><p className="text-xl sm:text-2xl font-display font-bold text-chart-4">{memberSummary.firstTimers}</p><p className="text-xs text-muted-foreground">First Timers</p></CardContent></Card>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
      ) : (
        <Card data-tour="members-table" className="border-0 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left p-3 sm:p-4 font-medium text-muted-foreground">Name</th>
                  <th className="text-left p-3 sm:p-4 font-medium text-muted-foreground hidden sm:table-cell">Contact</th>
                  {(isAdmin || viewOnly) && <th className="text-left p-3 sm:p-4 font-medium text-muted-foreground hidden md:table-cell">Church Unit</th>}
                  <th className="text-left p-3 sm:p-4 font-medium text-muted-foreground">Status</th>
                   {isAdmin && <th className="text-center p-3 sm:p-4 font-medium text-muted-foreground hidden sm:table-cell">Account</th>}
                  {!(isReportsOfficer && !isAdmin) && <th className="text-right p-3 sm:p-4 font-medium text-muted-foreground">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((m) => (
                  <tr key={m.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                    <td className="p-3 sm:p-4">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <MemberAvatar
                          member={m}
                          alt={`${m.first_name} ${m.last_name} profile photo`}
                          className="h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover shrink-0"
                          fallbackClassName="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs sm:text-sm shrink-0"
                        />
                        <div>
                          <p className="font-medium text-foreground">{m.first_name} {m.last_name}</p>
                          <p className="text-xs text-muted-foreground sm:hidden">{m.email}</p>
                          {isSuperAdmin && m.user_id && (
                            <UserChurchBadges
                              churches={churchesByUser[m.user_id] || []}
                              currentTenantId={tenantId}
                            />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-3 sm:p-4 hidden sm:table-cell">
                      <div className="flex flex-col gap-0.5">
                        {m.email && <span className="flex items-center gap-1 text-muted-foreground"><Mail className="h-3 w-3" /> {m.email}</span>}
                        {m.phone && <span className="flex items-center gap-1 text-muted-foreground"><Phone className="h-3 w-3" /> {m.phone}</span>}
                      </div>
                    </td>
                    {(isAdmin || viewOnly) && (
                      <td className="p-3 sm:p-4 hidden md:table-cell">
                        {m.church_unit ? (
                          <div className="flex flex-wrap gap-1">
                            {m.church_unit.split(",").map(u => u.trim()).filter(Boolean).map(u => (
                              <Badge key={u} variant="secondary" className="text-xs">{u}</Badge>
                            ))}
                          </div>
                        ) : <span className="text-xs text-muted-foreground">-</span>}
                      </td>
                    )}
                    <td className="p-3 sm:p-4">
                      <Badge className={`${statusColors[m.membership_status] || "bg-muted text-muted-foreground"} border-0 text-xs whitespace-nowrap`}>
                        {m.membership_status}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="p-3 sm:p-4 text-center hidden sm:table-cell">
                        {m.user_id ? (
                          <span className="inline-flex items-center gap-1 text-xs text-chart-3" title="Linked to user account">
                            <Link2 className="h-3.5 w-3.5" /> Linked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-500" title="No linked user account">
                            <Unlink2 className="h-3.5 w-3.5" /> Unlinked
                          </span>
                        )}
                      </td>
                    )}
                    {!(isReportsOfficer && !isAdmin) && (
                      <td className="p-3 sm:p-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canViewPastoralHistory && <DropdownMenuItem onClick={() => setHistoryMember(m)}>Pastoral history</DropdownMenuItem>}
                            {canEditMember(m) && (
                              <DropdownMenuItem onClick={() => openEdit(m)}><Edit className="h-4 w-4 mr-2" /> Edit</DropdownMenuItem>
                            )}
                            {((isAdmin) || (isUnitLeader && (leaderUnits || []).some(u => String(u).toLowerCase() === "training rep"))) && canCertificate && (
                              <DropdownMenuItem onClick={() => setCertMember(m)}><Award className="h-4 w-4 mr-2" /> Issue Certificate</DropdownMenuItem>
                            )}
                            {isAdmin && (
                              <DropdownMenuItem onClick={() => handleDelete(m)} className="text-destructive"><Trash2 className="h-4 w-4 mr-2" /> Delete</DropdownMenuItem>
                            )}
                            {!canEditMember(m) && !isAdmin && (
                              <DropdownMenuItem disabled className="text-muted-foreground">View only</DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={isAdmin ? 6 : ((isReportsOfficer && !isAdmin) ? 4 : (viewOnly ? 5 : 4))} className="p-8 text-center text-muted-foreground">No members found</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-2 p-3 border-t border-border text-sm">
              <span className="text-muted-foreground">{safePage * PAGE_SIZE + 1}-{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Previous</Button>
                <span>{safePage + 1} / {totalPages}</span>
                <Button size="sm" variant="outline" disabled={safePage >= totalPages - 1} onClick={() => setPage(safePage + 1)}>Next</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <Dialog open={!!historyMember && canViewPastoralHistory} onOpenChange={v => !v && setHistoryMember(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Pastoral history — {historyMember?.first_name} {historyMember?.last_name}</DialogTitle></DialogHeader>
          {historyMember && canViewPastoralHistory && <MemberPastoralHistory memberId={historyMember.id} />}
        </DialogContent>
      </Dialog>

      {/* Form Dialog */}
      <MemberFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        member={editingMember}
        linkUserId={linkUserId}
        prefill={prefill}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ["members"] });
          queryClient.invalidateQueries({ queryKey: ["memberships-without-directory"] });
          setDialogOpen(false);
        }}
      />

      <RegistrationQRCode open={qrOpen} onOpenChange={setQrOpen} />
      <BulkImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onComplete={() => queryClient.invalidateQueries({ queryKey: ["members"] })}
      />
      <IssueCertificateDialog
        open={!!certMember}
        onOpenChange={(open) => !open && setCertMember(null)}
        member={certMember}
      />
      <DangerConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Member"
        entityName={deleteTarget ? `${deleteTarget.first_name} ${deleteTarget.last_name}` : ""}
        confirmLabel="Delete Member"
        impacts={[
          "This member's record will be permanently deleted.",
          "Attendance history, follow-ups, sign-posts, pastoral cases and registrations linked to this member will be affected.",
          ...(deleteTarget?.user_id ? ["The linked login account will also be permanently deleted - they will no longer be able to sign in."] : []),
        ]}
        isPending={deleteMutation.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
