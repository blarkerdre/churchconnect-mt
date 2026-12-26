import { useTenantFeatureEnabled } from "@/hooks/useSubFeature";
import { useConfirm } from "@/components/shared/ConfirmProvider";
import { functionErrorMessage } from "@/lib/function-error";
import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import TenantDialogHeader from "@/components/ui/TenantDialogHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, Info, Shield, ShieldCheck, UserCog, Globe, User, Link2, Unlink2, FileText } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { suggestClosestWSFCentre } from "@/lib/wsf-suggest";
import WelcomeQuestions from "@/components/members/WelcomeQuestions";
import NationalitySelect from "@/components/shared/NationalitySelect";
import { useTenant } from "@/contexts/TenantContext";
import { normalizePhone } from "@/lib/phone-utils";
import { useChurchUnits } from "@/hooks/useChurchUnits";
import { useAuth } from "@/hooks/useAuth";
import { logAudit } from "@/lib/audit";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { useConsentText, renderConsentText } from "@/hooks/useConsentText";
import MemberJourneyTimeline from "@/components/members/MemberJourneyTimeline";
import MemberPhotoUploader from "@/components/members/MemberPhotoUploader";
import DangerConfirmDialog from "@/components/exams/DangerConfirmDialog";
import { diffUnitMembership, submitJoinRequests } from "@/hooks/usePendingJoinRequests";
import { Info as InfoIcon } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { escapeLike } from "@/lib/like-escape";

const STATUSES = ["Active", "New Convert", "First Timer", "Visitor", "Bible School"];
const GENDERS = ["Male", "Female"];
const HIDE_SPIRITUAL_STATUSES = ["First Timer", "New Convert", "Visitor"];
const SHOW_BAPTISM_STATUSES = ["First Timer", "New Convert"];

const emptyMember = {
  first_name: "", last_name: "", email: "", phone: "", address: "",
  date_of_birth: "", gender: "", membership_status: "Active",
  church_unit: "", notes: "",
  emergency_contact_name: "", emergency_contact_phone: "",
  city: "Cardiff", postcode: "",
  occupation: "", nationality: "",
  water_baptism: false, holy_spirit_baptism: false,
  winners_satellite: false, wsf_centre_id: "",
  bfc_completed: false, bcc_completed: false, lcc_completed: false, ldc_completed: false,
  gdpr_consent: false,
  // Welcome questions
  worshipped_before: false, worshipped_when_where: "", worshipped_at_other_wci: false, would_like_to_join: false,
  live_work_in_city: false, how_did_you_hear: "", attended_foundation_school: false,
  wofbi_highest_level: "None", baptized_by_immersion: false, preferred_contact_modes: "",
};

export default function MemberFormDialog({ open, onOpenChange, member, onSaved, linkUserId = null, prefill = null }) {
  const confirm = useConfirm();
  const { isAdmin, roles: currentUserRoles, user: currentUser, isTenantOwner } = useAuth();
  const { data: churchUnits = [] } = useChurchUnits(!isAdmin);
  const CHURCH_UNITS = churchUnits.map(u => u.name);
  const unitActiveMap = React.useMemo(
    () => Object.fromEntries(churchUnits.map(u => [u.name.toLowerCase(), u.is_active !== false])),
    [churchUnits]
  );
  const { tenantId, withTenant, scopeQuery } = useTenantQuery();
  const { currentTenant } = useTenant();
  const homeCellOn = useTenantFeatureEnabled("/wsf");
  const isSuperAdmin = currentUserRoles.includes("super_admin");
  const canAssignAdminRole = isSuperAdmin || isTenantOwner;
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyMember);
  const [saving, setSaving] = useState(false);
  const [linkSearch, setLinkSearch] = useState("");
  const [showLinkSearch, setShowLinkSearch] = useState(false);
  const [createAccount, setCreateAccount] = useState(false);
  const [password, setPassword] = useState("");
  const [accountRole, setAccountRole] = useState("member");
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);
  const [pendingRoles, setPendingRoles] = useState([]);

  const showChurchUnits = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
  const showSpiritualDev = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
  const showBaptism = SHOW_BAPTISM_STATUSES.includes(form.membership_status);
  const isFirstTimerOrNewConvert = ["First Timer", "New Convert"].includes(form.membership_status);

  const memberUserId = member?.user_id;

  // Units the current user leads (in this tenant) - used to allow direct assignment
  // without requiring admin approval.
  const { data: myLedUnits = [] } = useQuery({
    queryKey: ["my-led-units", currentUser?.id, tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        supabase
          .from("unit_leader_assignments")
          .select("unit_name")
          .eq("user_id", currentUser.id)
      );
      if (error) throw error;
      return (data || []).map((r) => r.unit_name);
    },
    enabled: !!currentUser?.id && !!tenantId && !isAdmin,
  });

  // Home Cell centres the current user leads (in this tenant)
  const { data: myLedCentreIds = [] } = useQuery({
    queryKey: ["my-led-centres", currentUser?.id, tenantId],
    queryFn: async () => {
      // First find my member id in this tenant
      const { data: meMember } = await scopeQuery(
        supabase.from("members").select("id").eq("user_id", currentUser.id).maybeSingle()
      );
      if (!meMember?.id) return [];
      const { data, error } = await scopeQuery(
        supabase.from("wsf_centres").select("id").eq("leader_id", meMember.id)
      );
      if (error) throw error;
      return (data || []).map((r) => r.id);
    },
    enabled: !!currentUser?.id && !!tenantId && !isAdmin,
  });

  const { data: memberRoles = [] } = useQuery({
    queryKey: ["member-roles", memberUserId, tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(supabase.from("user_roles").select("*").eq("user_id", memberUserId));
      if (error) throw error;
      return data;
    },
    enabled: !!memberUserId && isAdmin,
  });

  const toggleRoleMutation = useMutation({
    mutationFn: async ({ userId, role, add }) => {
      if (add) {
        const { error } = await supabase.from("user_roles").insert(withTenant({ user_id: userId, role }));
        if (error) throw error;
        await logAudit("role_add", "user_roles", userId, { role, target_name: `${member?.first_name} ${member?.last_name}` }, tenantId);
      } else {
        const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role).eq("tenant_id", tenantId);
        if (error) throw error;
        await logAudit("role_remove", "user_roles", userId, { role, target_name: `${member?.first_name} ${member?.last_name}` }, tenantId);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member-roles", memberUserId] });
      queryClient.invalidateQueries({ queryKey: ["all-user-roles"] });
      toast({ title: "Role updated" });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const [linkingByEmail, setLinkingByEmail] = useState(false);

  const handleLinkByEmail = async () => {
    const email = linkSearch.trim().toLowerCase();
    if (!email) {
      toast({ title: "Please enter an email address", variant: "destructive" });
      return;
    }
    setLinkingByEmail(true);
    try {
      const { data, error } = await scopeQuery(
        supabase.from("profiles").select("user_id, full_name, email").eq("email", email)
      );
      if (error) throw error;
      if (!data || data.length === 0) {
        toast({ title: "No user account found with this email", description: "The user must sign up first before you can link their account.", variant: "destructive" });
        return;
      }
      linkAccountMutation.mutate({ memberId: member.id, userId: data[0].user_id });
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLinkingByEmail(false);
    }
  };

  const linkAccountMutation = useMutation({
    mutationFn: async ({ memberId, userId }) => {
      const { error } = await supabase.from("members").update({ user_id: userId }).eq("id", memberId).eq("tenant_id", tenantId);
      if (error) throw error;
      await logAudit("member_link_account", "members", memberId, {
        member_name: `${member?.first_name} ${member?.last_name}`,
        linked_user_id: userId,
      }, tenantId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "Account linked successfully" });
      setShowLinkSearch(false);
      setLinkSearch("");
      onSaved();
    },
    onError: (err) => {
      const msg = err.message?.includes("members_user_id_fkey")
        ? "The selected user account no longer exists. It may have been deleted."
        : err.message;
      toast({ title: "Error linking account", description: msg, variant: "destructive" });
    },
  });

  const unlinkAccountMutation = useMutation({
    mutationFn: async ({ memberId }) => {
      const { error } = await supabase.from("members").update({ user_id: null }).eq("id", memberId).eq("tenant_id", tenantId);
      if (error) throw error;
      await logAudit("member_unlink_account", "members", memberId, {
        member_name: `${member?.first_name} ${member?.last_name}`,
        unlinked_user_id: member?.user_id,
      }, tenantId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast({ title: "Account unlinked" });
      onSaved();
    },
    onError: (err) => toast({ title: "Error unlinking account", description: err.message, variant: "destructive" }),
  });

  const { data: wsfCentres = [] } = useQuery({
    queryKey: ["wsf-centres", tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(supabase.from("wsf_centres").select("*").eq("is_active", true).order("name"));
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (open) {
      setForm(member ? { ...emptyMember, ...member } : { ...emptyMember, ...(prefill || {}) });
      setShowLinkSearch(false);
      setLinkSearch("");
      setCreateAccount(false);
      setPassword("");
      setAccountRole("member");
    }
  }, [member, prefill, open]);


  // Sync staged role edits with saved roles whenever the dialog opens or saved roles refresh
  useEffect(() => {
    if (open) {
      setPendingRoles(memberRoles.map((r) => r.role));
    }
  }, [open, memberRoles]);

  const validateForm = () => {
    if (!form.first_name || !form.last_name) {
      toast({ title: "First name and last name are required", variant: "destructive" });
      return false;
    }
    if (!form.gdpr_consent) {
      toast({ title: "Data processing consent is required", variant: "destructive" });
      return false;
    }
    if (createAccount && !member) {
      if (!form.email) {
        toast({ title: "Email is required when creating a user account", variant: "destructive" });
        return false;
      }
      if (!password || password.length < 6) {
        toast({ title: "Password must be at least 6 characters", variant: "destructive" });
        return false;
      }
    }
    return true;
  };

  const handleSubmit = () => {
    if (!validateForm()) return;
    // Gate edits of EXISTING member behind password re-auth (skip for self-edits)
    const isSelfEdit = member && member.user_id && member.user_id === currentUser?.id;
    if (member && !isSelfEdit) {
      setConfirmUpdateOpen(true);
      return;
    }
    handleSave();
  };

  const handleSave = async () => {

    setSaving(true);
    try {
      const payload = {
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email || null,
        phone: form.phone || null,
        address: form.address || null,
        city: form.city || null,
        postcode: form.postcode || null,
        occupation: form.occupation || null,
        nationality: form.nationality || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        membership_status: form.membership_status,
        church_unit: showChurchUnits ? (form.church_unit || null) : null,
        notes: form.notes || null,
        emergency_contact_name: isFirstTimerOrNewConvert ? null : (form.emergency_contact_name || null),
        emergency_contact_phone: isFirstTimerOrNewConvert ? null : (form.emergency_contact_phone || null),
        water_baptism: form.water_baptism,
        holy_spirit_baptism: form.holy_spirit_baptism,
        winners_satellite: form.winners_satellite,
        wsf_centre_id: form.wsf_centre_id || null,
        bfc_completed: form.bfc_completed,
        bcc_completed: form.bcc_completed,
        lcc_completed: form.lcc_completed,
        ldc_completed: form.ldc_completed,
        gdpr_consent: form.gdpr_consent,
        gdpr_consent_date: form.gdpr_consent ? (member?.gdpr_consent_date || new Date().toISOString()) : null,
        // Welcome question fields
        worshipped_before: isFirstTimerOrNewConvert ? form.worshipped_before : null,
        worshipped_when_where: isFirstTimerOrNewConvert ? (form.worshipped_when_where || null) : null,
        would_like_to_join: isFirstTimerOrNewConvert ? form.would_like_to_join : null,
        live_work_in_city: isFirstTimerOrNewConvert ? form.live_work_in_city : null,
        how_did_you_hear: isFirstTimerOrNewConvert ? (form.how_did_you_hear || null) : null,
        attended_foundation_school: isFirstTimerOrNewConvert ? form.attended_foundation_school : null,
        wofbi_highest_level: isFirstTimerOrNewConvert ? (form.wofbi_highest_level || null) : null,
        baptized_by_immersion: isFirstTimerOrNewConvert ? form.baptized_by_immersion : null,
        preferred_contact_modes: isFirstTimerOrNewConvert ? (form.preferred_contact_modes || null) : null,
        workers_in_training: form.workers_in_training ?? false,
        worshipped_at_other_wci: isFirstTimerOrNewConvert ? form.worshipped_at_other_wci : null,
      };

      if (member) {
        // Approval gate: non-admin edits queue unit/centre additions as pending requests.
        // Admins keep direct override behaviour.
        const isSelfEdit = member.user_id && member.user_id === currentUser?.id;
        const requiresApproval = !isAdmin || isSelfEdit;
        let queuedRequests = [];
        if (requiresApproval && showChurchUnits) {
          const diff = diffUnitMembership({
            existingUnits: member.church_unit || "",
            selectedUnits: payload.church_unit || "",
            existingCentreId: member.wsf_centre_id || null,
            selectedCentreId: payload.wsf_centre_id || null,
          });

          // Split unit additions into auto-approved (units I lead) vs pending
          const ledUnitsLc = new Set((myLedUnits || []).map((u) => (u || "").toLowerCase()));
          const autoApprovedUnits = diff.unitsToRequest.filter((u) =>
            ledUnitsLc.has(u.toLowerCase())
          );
          const pendingUnits = diff.unitsToRequest.filter(
            (u) => !ledUnitsLc.has(u.toLowerCase())
          );

          // Centre addition: auto-approve if I lead the requested centre
          const centreAutoApproved =
            diff.centreToRequest && (myLedCentreIds || []).includes(diff.centreToRequest)
              ? diff.centreToRequest
              : null;
          const centrePending =
            diff.centreToRequest && !centreAutoApproved ? diff.centreToRequest : null;

          // Build the final approved unit list = (existing minus removed) + auto-approved adds
          const remainingExisting = (member.church_unit || "")
            .split(",").map(s => s.trim()).filter(Boolean)
            .filter(u => !diff.removedUnits.some(r => r.toLowerCase() === u.toLowerCase()));
          const finalUnits = [...remainingExisting];
          for (const u of autoApprovedUnits) {
            if (!finalUnits.some((x) => x.toLowerCase() === u.toLowerCase())) finalUnits.push(u);
          }
          payload.church_unit = finalUnits.join(", ") || null;

          if (centreAutoApproved) {
            payload.wsf_centre_id = centreAutoApproved;
          } else if (centrePending) {
            // Don't change centre yet; keep existing
            payload.wsf_centre_id = member.wsf_centre_id || null;
            if (!member.winners_satellite) payload.winners_satellite = false;
          }

          const { error } = await supabase.from("members").update(payload).eq("id", member.id).eq("tenant_id", tenantId);
          if (error) throw error;

          // Submit pending requests for non-auto-approved additions
          if (pendingUnits.length > 0 || centrePending) {
            const { inserted } = await submitJoinRequests({
              tenantId,
              memberId: member.id,
              requestedBy: currentUser?.id,
              unitsToRequest: pendingUnits,
              centreToRequest: centrePending,
            });
            queuedRequests = inserted;
          }

          const directCount = autoApprovedUnits.length + (centreAutoApproved ? 1 : 0);
          if (queuedRequests.length > 0 && directCount > 0) {
            toast({
              title: "Member updated",
              description: `${directCount} assigned directly · ${queuedRequests.length} pending approval.`,
            });
          } else if (queuedRequests.length > 0) {
            toast({
              title: "Member updated · approval pending",
              description: `${queuedRequests.length} join request${queuedRequests.length === 1 ? "" : "s"} sent for leader approval.`,
            });
          } else {
            toast({ title: "Member updated" });
          }

        } else {
          const { error } = await supabase.from("members").update(payload).eq("id", member.id).eq("tenant_id", tenantId);
          if (error) throw error;
          toast({ title: "Member updated" });
        }
      } else if (createAccount) {
        const { data, error } = await supabase.functions.invoke("admin-create-user", {
          body: {
            email: form.email,
            password,
            full_name: `${form.first_name} ${form.last_name}`,
            role: accountRole,
            member_data: payload,
            tenant_id: tenantId,
          },
        });
        if (error) throw new Error(await functionErrorMessage(error));
        if (data?.error) throw new Error(data.error);
        toast({ title: "Member registered with user account", description: `Account created for ${form.email}` });
      } else {
        // Pre-check: a member with this email already exists in this tenant?
        if (payload.email) {
          const { data: existing } = await supabase
            .from("members")
            .select("id, first_name, last_name")
            .eq("tenant_id", tenantId)
            .ilike("email", escapeLike(payload.email))
            .limit(1)
            .maybeSingle();
          if (existing) {
            toast({
              title: "Member already exists",
              description: `${existing.first_name} ${existing.last_name} is already registered with this email. Open their profile to update instead.`,
              variant: "destructive",
            });
            setLoading(false);
            return;
          }
        }
        const { error } = await supabase.from("members").insert(withTenant(linkUserId ? { ...payload, user_id: linkUserId } : payload)).select().single();
        if (error) {
          if (error.code === "23505" && /members_tenant_email_uidx/.test(error.message || "")) {
            toast({
              title: "Duplicate email",
              description: "A member with this email is already registered in this church.",
              variant: "destructive",
            });
            setLoading(false);
            return;
          }
          throw error;
        }
        toast({ title: "Member registered" });
      }

      // Apply staged role changes (admin-only, linked accounts only)
      if (member && memberUserId && isAdmin) {
        const savedRoles = memberRoles.map((r) => r.role);
        const toAdd = pendingRoles.filter((r) => !savedRoles.includes(r));
        const toRemove = savedRoles.filter((r) => !pendingRoles.includes(r) && r !== "super_admin");
        for (const role of toAdd) {
          const { error } = await supabase.from("user_roles").insert(withTenant({ user_id: memberUserId, role }));
          if (error) throw error;
          await logAudit("role_add", "user_roles", memberUserId, { role, target_name: `${member.first_name} ${member.last_name}` }, tenantId);
        }
        for (const role of toRemove) {
          const { error } = await supabase.from("user_roles").delete().eq("user_id", memberUserId).eq("role", role).eq("tenant_id", tenantId);
          if (error) throw error;
          await logAudit("role_remove", "user_roles", memberUserId, { role, target_name: `${member.first_name} ${member.last_name}` }, tenantId);
        }
        if (toAdd.length || toRemove.length) {
          queryClient.invalidateQueries({ queryKey: ["member-roles", memberUserId] });
          queryClient.invalidateQueries({ queryKey: ["all-user-roles"] });
        }
      }
      onSaved();
      setConfirmUpdateOpen(false);
    } catch (err) {
      const isLimit = /MEMBER_LIMIT_REACHED/i.test(err.message || "");
      toast({
        title: isLimit ? "Member limit reached" : "Error",
        description: isLimit
          ? "This church has reached its member limit. Please upgrade the plan or raise the limit in Tenant Admin."
          : err.message,
        variant: "destructive",
      });
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const set = (key, val) => setForm((p) => ({ ...p, [key]: val }));

  const autoSuggestWSF = (updatedForm) => {
    if (updatedForm.winners_satellite && (updatedForm.postcode || updatedForm.address || updatedForm.city)) {
      const best = suggestClosestWSFCentre(wsfCentres, updatedForm);
      if (best) {
        setForm(f => ({ ...f, wsf_centre_id: best.id }));
      }
    }
  };

  const SwitchRow = ({ id, label, description, checked, onChange }) => (
    <div className="flex items-center justify-between p-3 rounded-xl bg-muted/50 border border-border">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={!!checked} onCheckedChange={onChange} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <TenantDialogHeader>{member ? "Edit Member" : "Register New Member"}</TenantDialogHeader>

        {member && (
          <p className="text-xs text-muted-foreground pt-2">
            Added on {formatDateTime(member.created_at)}
            {member.updated_at ? ` · Last updated ${formatDateTime(member.updated_at)}` : ""}
          </p>
        )}

        <div className="space-y-6 py-4">
          {member && isAdmin && (
            <MemberPhotoUploader
              member={member}
              tenantId={tenantId}
              photoUrl={form.photo_url}
              onChange={(path) => set("photo_url", path)}
            />
          )}

          {/* Personal Details */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Personal Details</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5"><Label>First Name *</Label><Input value={form.first_name} onChange={(e) => set("first_name", e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Last Name *</Label><Input value={form.last_name} onChange={(e) => set("last_name", e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  disabled={!!member && !isAdmin && member.user_id !== currentUser?.id}
                />
                {!!member && !isAdmin && member.user_id !== currentUser?.id && (
                  <p className="text-xs text-muted-foreground">Only a church admin or the member can change this email.</p>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label>Phone</Label>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-[220px] text-xs">
                        <p>Use international format with country code, e.g. <strong>+44 XXXXXXXX</strong></p>
                        <p className="mt-1 text-muted-foreground">UK numbers starting with 0 are auto-converted (07xxx → +447xxx)</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <Input
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  placeholder="+44 XXXXXXXX"
                  disabled={!!member && !isAdmin && member.user_id !== currentUser?.id}
                />
                {!!member && !isAdmin && member.user_id !== currentUser?.id && (
                  <p className="text-xs text-muted-foreground">Only a church admin or the member can change this phone number.</p>
                )}
                {form.phone && !normalizePhone(form.phone) && (
                  <p className="text-[11px] text-destructive">Invalid format. Use +country code then number, e.g. +44 XXXXXXXX</p>
                )}
              </div>
              <div className="space-y-1.5 md:col-span-2"><Label>Street Address</Label><Input value={form.address} onChange={(e) => { set("address", e.target.value); autoSuggestWSF({ ...form, address: e.target.value }); }} /></div>
              <div className="space-y-1.5"><Label>City</Label><Input value={form.city} onChange={(e) => { set("city", e.target.value); autoSuggestWSF({ ...form, city: e.target.value }); }} /></div>
              <div className="space-y-1.5"><Label>Post Code</Label><Input value={form.postcode} onChange={(e) => { set("postcode", e.target.value); autoSuggestWSF({ ...form, postcode: e.target.value }); }} /></div>
              <div className="space-y-1.5"><Label>Occupation</Label><Input value={form.occupation} onChange={(e) => set("occupation", e.target.value)} maxLength={100} /></div>
              <div className="space-y-1.5"><Label>Nationality</Label><NationalitySelect value={form.nationality} onChange={(v) => set("nationality", v)} /></div>
              <div className="space-y-1.5"><Label>Date of Birth</Label><Input type="date" value={form.date_of_birth || ""} onChange={(e) => set("date_of_birth", e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label>Gender</Label>
                <Select value={form.gender || ""} onValueChange={(v) => set("gender", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{GENDERS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Membership Status</Label>
                <Select value={form.membership_status} onValueChange={(v) => set("membership_status", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s === "Active" ? "Active Member" : s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Approval-required banner - when editing existing member as non-admin OR self-edit */}
          {member && (!isAdmin || (member.user_id && member.user_id === currentUser?.id)) && (showChurchUnits) && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex gap-2.5 items-start">
              <InfoIcon className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-xs text-amber-900 dark:text-amber-100">
                <p className="font-medium mb-0.5">Leader approval required</p>
                <p className="text-amber-800/80 dark:text-amber-100/80">
                  Adding new units or a Home Cell centre will be sent to the leader for approval before taking effect. You can leave a unit or centre at any time.
                </p>
              </div>
            </div>
          )}

          {/* Church Units - only for Active/Inactive */}
          {showChurchUnits && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Church Units</h3>
              <div className="flex flex-wrap gap-2 p-3 rounded-lg border border-border bg-background min-h-[40px]">
                {CHURCH_UNITS.filter(u => u !== "None").map(unit => {
                  const selected = (form.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
                  const isSelected = selected.some(s => s.toLowerCase() === unit.toLowerCase());
                  const isHidden = unitActiveMap[unit.toLowerCase()] === false;
                  return (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => {
                        const current = (form.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
                        let updated = isSelected
                          ? current.filter(u => u.toLowerCase() !== unit.toLowerCase())
                          : [...current, unit];
                        // Deduplicate case-insensitively, keeping the first occurrence
                        const seen = new Set();
                        updated = updated.filter(u => {
                          const key = u.toLowerCase();
                          if (seen.has(key)) return false;
                          seen.add(key);
                          return true;
                        });
                        set("church_unit", updated.join(", "));
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors inline-flex items-center gap-1 ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                      }`}
                    >
                      {unit}
                      {isHidden && (
                        <span className={`text-[9px] uppercase tracking-wide px-1 rounded ${isSelected ? "bg-primary-foreground/20" : "bg-background/60 text-muted-foreground"}`}>
                          Hidden
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Create User Account - admin only, new members only */}
          {!member && isAdmin && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">User Account</h3>
              <SwitchRow
                id="create_account"
                label="Also create user account"
                description="Creates a login account linked to this member"
                checked={createAccount}
                onChange={(v) => setCreateAccount(v)}
              />
              {createAccount && (
                <div className="mt-3 space-y-4 p-3 rounded-xl border border-border bg-muted/30">
                  <div className="space-y-1.5">
                    <Label>Password *</Label>
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                    />
                    {password && password.length < 6 && (
                      <p className="text-[11px] text-destructive">Password must be at least 6 characters</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Role *</Label>
                    <Select value={accountRole} onValueChange={setAccountRole}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="member">Member</SelectItem>
                        <SelectItem value="unit_leader">Unit Leader</SelectItem>
                        <SelectItem value="wsf_leader">Home Cell Leader</SelectItem>
                        {canAssignAdminRole && <SelectItem value="admin">Admin</SelectItem>}
                      </SelectContent>
                    </Select>
                  </div>
                  {!form.email && (
                    <p className="text-[11px] text-destructive">Email is required above to create a user account</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Baptism - only for First Timer / New Convert */}
          {showBaptism && !showSpiritualDev && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Baptism</h3>
              <div className="space-y-3">
                <SwitchRow id="water_baptism" label="Water Baptism" checked={form.water_baptism} onChange={(v) => set("water_baptism", v)} />
                <SwitchRow id="holy_spirit_baptism" label="Holy Spirit Baptism" checked={form.holy_spirit_baptism} onChange={(v) => set("holy_spirit_baptism", v)} />
              </div>
            </div>
          )}

          {/* Spiritual Development - only for Active/Inactive */}
          {showSpiritualDev && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Spiritual Development</h3>
              <div className="space-y-3">
                <SwitchRow id="water_baptism" label="Water Baptism" checked={form.water_baptism} onChange={(v) => set("water_baptism", v)} />
                <SwitchRow id="holy_spirit_baptism" label="Holy Spirit Baptism" checked={form.holy_spirit_baptism} onChange={(v) => set("holy_spirit_baptism", v)} />
                {homeCellOn && <SwitchRow id="winners_satellite" label="Home Cell Fellowship" checked={form.winners_satellite} onChange={(v) => {
                  set("winners_satellite", v);
                  if (v && !form.wsf_centre_id) {
                    const best = suggestClosestWSFCentre(wsfCentres, form);
                    if (best) set("wsf_centre_id", best.id);
                  }
                }} />}
                {homeCellOn && form.winners_satellite && (
                  <div className="space-y-1.5 pl-4">
                    <Label>Home Cell Centre {form.wsf_centre_id && wsfCentres.find(c => c.id === form.wsf_centre_id) ? <span className="text-xs text-muted-foreground font-normal ml-1">(auto-suggested by location)</span> : null}</Label>
                    <Select value={form.wsf_centre_id || ""} onValueChange={(v) => set("wsf_centre_id", v)}>
                      <SelectTrigger><SelectValue placeholder="Select Home Cell Centre" /></SelectTrigger>
                      <SelectContent>{wsfCentres.map(c => <SelectItem key={c.id} value={c.id}>{c.name}{c.location ? ` - ${c.location}` : ""}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
                <SwitchRow id="bfc_completed" label="Believers Foundation Class (BFC)" checked={form.bfc_completed} onChange={(v) => set("bfc_completed", v)} />

                {/* Bible School */}
                <div className="mt-2">
                  <p className="text-xs font-semibold text-muted-foreground mb-2">Bible School</p>
                  <div className="space-y-3">
                    <SwitchRow id="bcc_completed" label="Basic Certificate Course (BCC)" checked={form.bcc_completed} onChange={(v) => set("bcc_completed", v)} />
                    <SwitchRow id="lcc_completed" label="Leadership Certificate Course (LCC)" checked={form.lcc_completed} onChange={(v) => set("lcc_completed", v)} />
                    <SwitchRow id="ldc_completed" label="Leadership Diploma Course (LDC)" checked={form.ldc_completed} onChange={(v) => set("ldc_completed", v)} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Visitor BFC prompt */}
          {form.membership_status === "Visitor" && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Foundation Class</h3>
              <SwitchRow id="bfc_completed" label="Have you completed Believers Foundation Class (BFC)?" checked={form.bfc_completed} onChange={(v) => set("bfc_completed", v)} />
            </div>
          )}

          {/* Member Journey Timeline */}
          {member && <MemberJourneyTimeline memberId={member.id} />}

          {/* Account Linking - admin only */}
          {member && isAdmin && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">User Account</h3>
              {memberUserId ? (
                <div className="flex items-center justify-between p-3 rounded-xl bg-chart-3/5 border border-chart-3/20">
                  <div className="flex items-center gap-2">
                    <Link2 className="h-4 w-4 text-chart-3" />
                    <div>
                      <p className="text-sm font-medium text-foreground">Account linked</p>
                      <p className="text-xs text-muted-foreground">User ID: {memberUserId.slice(0, 8)}…</p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={async () => {
                      if (await confirm({ title: "Unlink this member from their user account?", description: "They will lose access to their profile.", confirmLabel: "Unlink" })) {
                        unlinkAccountMutation.mutate({ memberId: member.id });
                      }
                    }}
                    disabled={unlinkAccountMutation.isPending}
                  >
                    <Unlink2 className="h-3.5 w-3.5 mr-1" /> Unlink
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                    <div className="flex items-center gap-2">
                      <Unlink2 className="h-4 w-4 text-amber-500" />
                      <p className="text-sm text-muted-foreground">No linked user account</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setShowLinkSearch(true)} className="gap-1">
                      <Link2 className="h-3.5 w-3.5" /> Link Account
                    </Button>
                  </div>
                  {showLinkSearch && (
                    <div className="space-y-2 p-3 rounded-xl border border-border bg-muted/30">
                      <p className="text-xs text-muted-foreground">Enter the email address of the user account to link:</p>
                      <div className="flex gap-2">
                        <Input
                          type="email"
                          placeholder="user@example.com"
                          value={linkSearch}
                          onChange={(e) => setLinkSearch(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => e.key === "Enter" && handleLinkByEmail()}
                        />
                        <Button
                          size="sm"
                          onClick={handleLinkByEmail}
                          disabled={linkingByEmail || linkAccountMutation.isPending}
                          className="shrink-0"
                        >
                          {linkingByEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4 mr-1" />}
                          Link
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* User Role Assignment - only for linked members, visible to admins */}
          {member && memberUserId && isAdmin && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">User Roles</h3>
              {(() => {
                const ROLES = ["admin", "unit_leader", "wsf_leader", "reports_officer"];
                const roleIcons = { super_admin: ShieldCheck, admin: Shield, unit_leader: UserCog, wsf_leader: Globe, reports_officer: FileText, member: User };
                const roleColors = { super_admin: "bg-destructive/10 text-destructive", admin: "bg-primary/10 text-primary", unit_leader: "bg-accent/10 text-accent", wsf_leader: "bg-chart-3/10 text-chart-3", reports_officer: "bg-chart-2/10 text-chart-2", member: "bg-muted text-muted-foreground" };
                const roleLabel = (r) => r === "wsf_leader" ? "Home Cell Leader" : r === "reports_officer" ? "Reports Officer" : r.replace("_", " ");
                const userRoles = memberRoles.map(r => r.role);
                const isOwnAccount = memberUserId === currentUser?.id;
                const hasAdminRole = userRoles.some(r => ["admin", "super_admin"].includes(r));
                const canChange = !isOwnAccount && (canAssignAdminRole || (!hasAdminRole && isAdmin));
                const availableRoles = canAssignAdminRole ? ROLES : ROLES.filter(r => r !== "admin");

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {userRoles.length === 0 ? (
                        <Badge className="bg-muted text-muted-foreground border-0 gap-1"><User className="h-3 w-3" /> member (default)</Badge>
                      ) : userRoles.map(r => {
                        const RoleIcon = roleIcons[r] || User;
                        const label = roleLabel(r);
                        return <Badge key={r} className={`${roleColors[r]} border-0 gap-1`}><RoleIcon className="h-3 w-3" />{label}</Badge>;
                      })}
                    </div>
                    {canChange ? (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          {availableRoles.map(r => {
                            const hasRole = pendingRoles.includes(r);
                            return (
                              <label key={r} className="flex items-center gap-2 cursor-pointer text-sm p-2 rounded-lg hover:bg-muted/50">
                                <Checkbox
                                  checked={hasRole}
                                  onCheckedChange={(checked) => {
                                    setPendingRoles((prev) =>
                                      checked ? [...prev.filter((x) => x !== r), r] : prev.filter((x) => x !== r)
                                    );
                                  }}
                                />
                                <span className="capitalize">{roleLabel(r)}</span>
                              </label>
                            );
                          })}
                        </div>
                        {(() => {
                          const dirty =
                            pendingRoles.length !== userRoles.length ||
                            pendingRoles.some((r) => !userRoles.includes(r));
                          return dirty ? (
                            <p className="text-xs text-amber-600 italic">
                              Unsaved role changes - click Update to apply.
                            </p>
                          ) : null;
                        })()}
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        {isOwnAccount ? "Cannot change your own roles" : "Insufficient permissions to change roles"}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Welcome Questions - First Timer / New Convert only */}
          {isFirstTimerOrNewConvert && (
            <WelcomeQuestions form={form} set={set} tenantName={currentTenant?.name} />
          )}

          {/* Emergency Contact - hidden for First Timer / New Convert */}
          {!isFirstTimerOrNewConvert && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Emergency Contact</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5"><Label>Contact Name (Optional)</Label><Input value={form.emergency_contact_name} onChange={(e) => set("emergency_contact_name", e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Contact Phone (Optional)</Label><Input value={form.emergency_contact_phone} onChange={(e) => set("emergency_contact_phone", e.target.value)} disabled={!!member && !isAdmin && member.user_id !== currentUser?.id} /></div>
              </div>
            </div>
          )}

          {/* GDPR Consent - new registrations only */}
          {!member && (
            <MemberConsentBlock form={form} set={set} />
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !form.first_name || !form.last_name || !form.gdpr_consent || (createAccount && !member && (!form.email || password.length < 6))}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {member ? "Update" : createAccount ? "Register & Create Account" : "Register"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <DangerConfirmDialog
        open={confirmUpdateOpen}
        onOpenChange={setConfirmUpdateOpen}
        title="Confirm Member Update"
        entityName={member ? `${member.first_name} ${member.last_name}` : ""}
        confirmText="UPDATE"
        confirmLabel="Update Member"
        impacts={[
          "You are about to modify this member's record.",
          "Changes to status, church unit, or spiritual development fields may affect reports and analytics.",
          "This action will be recorded in the audit log.",
        ]}
        isPending={saving}
        onConfirm={handleSave}
      />
    </Dialog>
  );
}

function MemberConsentBlock({ form, set }) {
  const { tenantId } = useTenantQuery();
  const { consentText, privacyUrl } = useConsentText(tenantId);
  return (
    <div className={`rounded-xl border p-4 space-y-2 transition-colors ${form.gdpr_consent ? "border-chart-3/30 bg-chart-3/5" : "border-accent/30 bg-accent/5"}`}>
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={form.gdpr_consent} onChange={e => set("gdpr_consent", e.target.checked)} className="mt-0.5 rounded h-4 w-4 shrink-0" />
        <span className="text-sm text-foreground leading-relaxed">
          {renderConsentText(consentText, privacyUrl)}
        </span>
      </label>
      {!form.gdpr_consent && <p className="text-xs text-accent pl-7">⚠️ Consent is required to complete registration.</p>}
    </div>
  );
}
