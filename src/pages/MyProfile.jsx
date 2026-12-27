import { useTenantFeatureEnabled } from "@/hooks/useSubFeature";
import React, { useState, useRef } from "react";
import { useParams } from "react-router-dom";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, User, Mail, Phone, MapPin, Calendar, CheckCircle2, XCircle, Church, Edit, Save, X, Shield, BookOpen, Camera, Briefcase } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/components/ui/use-toast";
import { suggestClosestWSFCentre } from "@/lib/wsf-suggest";
import { uploadProfilePhoto, removeOldProfilePhoto, friendlyUploadError, ACCEPTED_PHOTO_TYPES } from "@/lib/image-upload";
import { useChurchUnits } from "@/hooks/useChurchUnits";
import MyCertificates from "@/components/certificates/MyCertificates";
import { MemberAvatar } from "@/components/members/MemberAvatar";
import MemberJourneyTimeline from "@/components/members/MemberJourneyTimeline";


import { useTenantQuery } from "@/hooks/useTenantQuery";
import WelcomeQuestions from "@/components/members/WelcomeQuestions";
import NationalitySelect from "@/components/shared/NationalitySelect";
import { useTenant, DEFAULT_TENANT_ID } from "@/contexts/TenantContext";
import { useConsentText, renderConsentText } from "@/hooks/useConsentText";
import { diffUnitMembership, submitJoinRequests } from "@/hooks/usePendingJoinRequests";
import { Info as InfoIcon } from "lucide-react";
import ModuleTour from "@/components/tour/ModuleTour";
import TwoFactorSection from "@/components/security/TwoFactorSection";


const GENDERS = ["Male", "Female"];
const MEMBERSHIP_STATUSES = ["Active", "First Timer", "New Convert", "Visitor", "Bible School"];
const HIDE_SPIRITUAL_STATUSES = ["First Timer", "New Convert", "Visitor"];
const SHOW_BAPTISM_STATUSES = ["First Timer", "New Convert"];

const statusColors = {
  "Active": "bg-chart-3/10 text-chart-3",
  "Inactive": "bg-muted text-muted-foreground",
  "New Convert": "bg-accent/10 text-accent",
  "First Timer": "bg-chart-4/10 text-chart-4",
  "Bible School": "bg-chart-2/10 text-chart-2",
  "Visitor": "bg-primary/10 text-primary",
};

const buildOwnMemberProfilePayload = (memberId, updates = {}) => ({
  _member_id: memberId,
  _first_name: updates.first_name ?? null,
  _last_name: updates.last_name ?? null,
  _email: updates.email ?? null,
  _phone: updates.phone ?? null,
  _address: updates.address ?? null,
  _city: updates.city ?? null,
  _postcode: updates.postcode ?? null,
  _occupation: updates.occupation ?? null,
  _nationality: updates.nationality ?? null,
  _date_of_birth: updates.date_of_birth ?? null,
  _gender: updates.gender ?? null,
  _emergency_contact_name: updates.emergency_contact_name ?? null,
  _emergency_contact_phone: updates.emergency_contact_phone ?? null,
  _notes: updates.notes ?? null,
  _photo_url: updates.photo_url ?? null,
  _membership_status: updates.membership_status ?? null,
  _church_unit: updates.church_unit ?? null,
  _water_baptism: updates.water_baptism ?? null,
  _holy_spirit_baptism: updates.holy_spirit_baptism ?? null,
  _winners_satellite: updates.winners_satellite ?? null,
  _wsf_centre_id: updates.wsf_centre_id ?? null,
  _workers_in_training: updates.workers_in_training ?? null,
  _bfc_completed: updates.bfc_completed ?? null,
  _bcc_completed: updates.bcc_completed ?? null,
  _lcc_completed: updates.lcc_completed ?? null,
  _ldc_completed: updates.ldc_completed ?? null,
  _worshipped_before: updates.worshipped_before ?? null,
  _worshipped_when_where: updates.worshipped_when_where ?? null,
  _would_like_to_join: updates.would_like_to_join ?? null,
  _live_work_in_city: updates.live_work_in_city ?? null,
  _how_did_you_hear: updates.how_did_you_hear ?? null,
  _attended_foundation_school: updates.attended_foundation_school ?? null,
  _wofbi_highest_level: updates.wofbi_highest_level ?? null,
  _baptized_by_immersion: updates.baptized_by_immersion ?? null,
  _preferred_contact_modes: updates.preferred_contact_modes ?? null,
  _worshipped_at_other_wci: updates.worshipped_at_other_wci ?? null,
});

function ProfilePhotoUpload({ member, user, onUpdated }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const previousPath = member?.photo_url || null;
      const path = await uploadProfilePhoto({
        file,
        folder: user.id,
        previousPath,
        tenantId: member?.tenant_id,
      });
      // Store the storage PATH (not a URL). The bucket is private and reads use signed URLs.
      const { error: rpcError } = await supabase.rpc(
        "update_own_member_profile",
        buildOwnMemberProfilePayload(member.id, {
          photo_url: path,
          workers_in_training: member.workers_in_training,
        })
      );
      if (rpcError) throw rpcError;
      await removeOldProfilePhoto(previousPath, path);
      onUpdated();
      toast({ title: "Profile photo updated" });
    } catch (err) {
      console.error("Photo upload error:", err);
      toast({ title: "Upload failed", description: friendlyUploadError(err), variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };


  return (
    <div className="relative shrink-0 cursor-pointer group" onClick={() => fileRef.current?.click()}>
      <MemberAvatar
        enlargeOnClick={false}
        member={member}
        alt=""
        className="h-12 w-12 sm:h-16 sm:w-16 rounded-full object-cover"
        fallback={
          <div className="h-12 w-12 sm:h-16 sm:w-16 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg sm:text-xl">
            {member.first_name[0]}{member.last_name[0]}
          </div>
        }
      />
      <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
        {uploading ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Camera className="h-4 w-4 text-white" />}
      </div>
      <input ref={fileRef} type="file" accept={ACCEPTED_PHOTO_TYPES} className="hidden" onChange={handleUpload} />
    </div>
  );
}

export default function MyProfile() {
  const { user, roles, isAdmin, isUnitLeader, isWSFLeader } = useAuth();
  const { tenantId } = useTenantQuery();
  const { currentTenant } = useTenant();
  const homeCellOn = useTenantFeatureEnabled("/wsf");
  const certificatesOn = useTenantFeatureEnabled("/certificates");
  const { data: churchUnitsData = [] } = useChurchUnits();
  const CHURCH_UNITS = churchUnitsData.map(u => u.name);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  

  const isSuperAdmin = roles.includes("super_admin");
  const getRoleTitle = () => {
    if (isSuperAdmin) return "Super Admin";
    if (isAdmin) return "Admin";
    if (isUnitLeader && isWSFLeader) return "Unit & Home Cell Leader";
    if (isUnitLeader) return "Unit Leader";
    if (isWSFLeader) return "Home Cell Leader";
    return "Member";
  };

  const { data: member, isLoading } = useQuery({
    queryKey: ["my-member-profile", user?.id, tenantId],
    queryFn: async () => {
      let query = supabase
        .from("members")
        .select("*, wsf_centres!fk_members_wsf_centre(name)")
        .eq("user_id", user.id);

      query = query.eq("tenant_id", tenantId || "00000000-0000-0000-0000-000000000000");

      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: wsfCentres = [] } = useQuery({
    queryKey: ["wsf-centres-active", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase.from("wsf_centres").select("*").eq("is_active", true).eq("tenant_id", tenantId).order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!tenantId,
  });

  const { data: examTitles = [] } = useQuery({
    queryKey: ["exam-titles-cert-flags", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase.from("exam_titles").select("name, send_certificate_email, send_result_email").eq("tenant_id", tenantId);
      if (error) throw error;
      return data;
    },
    enabled: !!tenantId,
  });

  const hiddenCourseNames = examTitles.filter(c => !c.send_certificate_email).map(c => c.name);
  const hiddenStatementCourseNames = examTitles.filter(c => !c.send_result_email).map(c => c.name);

  const { data: attendanceRecords = [] } = useQuery({
    queryKey: ["my-attendance", member?.id, tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance_records")
        .select("*, attendance_sessions(title, session_date, session_type)")
        .eq("member_id", member.id)
        .eq("tenant_id", tenantId)
        .order("checked_in_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
    enabled: !!member?.id && !!tenantId,
  });

  const updateMutation = useMutation({
    mutationFn: async (updates) => {
      const { error } = await supabase.rpc(
        "update_own_member_profile",
        buildOwnMemberProfilePayload(member.id, {
          ...updates,
          workers_in_training: member.workers_in_training,
        })
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-member-profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile-completion"] });
      toast({ title: "Profile updated successfully" });
      setEditing(false);
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const startEditing = () => {
    setForm({
      first_name: member.first_name || "",
      last_name: member.last_name || "",
      email: member.email || "",
      phone: member.phone || "",
      address: member.address || "",
      city: member.city || "",
      postcode: member.postcode || "",
      occupation: member.occupation || "",
      nationality: member.nationality || "",
      date_of_birth: member.date_of_birth || "",
      gender: member.gender || "",
      membership_status: member.membership_status || "Active",
      emergency_contact_name: member.emergency_contact_name || "",
      emergency_contact_phone: member.emergency_contact_phone || "",
      notes: member.notes || "",
      church_unit: member.church_unit || "",
      water_baptism: member.water_baptism || false,
      holy_spirit_baptism: member.holy_spirit_baptism || false,
      winners_satellite: member.winners_satellite || false,
      wsf_centre_id: member.wsf_centre_id || "",
      bfc_completed: member.bfc_completed || false,
      bcc_completed: member.bcc_completed || false,
      lcc_completed: member.lcc_completed || false,
      ldc_completed: member.ldc_completed || false,
      worshipped_before: member.worshipped_before || false,
      worshipped_when_where: member.worshipped_when_where || "",
      worshipped_at_other_wci: member.worshipped_at_other_wci || false,
      would_like_to_join: member.would_like_to_join || false,
      live_work_in_city: member.live_work_in_city || false,
      how_did_you_hear: member.how_did_you_hear || "",
      attended_foundation_school: member.attended_foundation_school || false,
      wofbi_highest_level: member.wofbi_highest_level || "None",
      baptized_by_immersion: member.baptized_by_immersion || false,
      preferred_contact_modes: member.preferred_contact_modes || "",
    });
    setEditing(true);
  };

  const handleSave = async () => {
    if (!form.first_name || !form.last_name) {
      toast({ title: "First and last name are required", variant: "destructive" });
      return;
    }
    const showUnits = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
    const isFTNC = ["First Timer", "New Convert"].includes(form.membership_status);

    // ------ APPROVAL FLOW ------
    // Members editing their own profile cannot directly add a unit/centre.
    // Compute the diff against the member's currently-approved values.
    let approvedUnits = form.church_unit || "";
    let approvedCentreId = form.wsf_centre_id || null;
    let approvedWinnersSatellite = form.winners_satellite;
    let queuedAdditions = { unitsToRequest: [], centreToRequest: null };

    if (showUnits) {
      const diff = diffUnitMembership({
        existingUnits: member.church_unit || "",
        selectedUnits: form.church_unit || "",
        existingCentreId: member.wsf_centre_id || null,
        selectedCentreId: form.wsf_centre_id || null,
      });
      // Apply removals immediately; strip additions (queue them)
      const existing = (member.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
      approvedUnits = existing
        .filter(u => !diff.removedUnits.some(r => r.toLowerCase() === u.toLowerCase()))
        .join(", ");
      // Centre: keep existing while a new request is pending; allow removal
      if (diff.centreToRequest) {
        approvedCentreId = member.wsf_centre_id || null;
        approvedWinnersSatellite = !!member.winners_satellite;
      }
      queuedAdditions = {
        unitsToRequest: diff.unitsToRequest,
        centreToRequest: diff.centreToRequest,
      };
    }

    updateMutation.mutate({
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
      membership_status: form.membership_status || null,
      emergency_contact_name: isFTNC ? null : (form.emergency_contact_name || null),
      emergency_contact_phone: isFTNC ? null : (form.emergency_contact_phone || null),
      notes: form.notes || null,
      photo_url: member.photo_url || null,
      church_unit: showUnits ? (approvedUnits || null) : null,
      water_baptism: form.water_baptism,
      holy_spirit_baptism: form.holy_spirit_baptism,
      winners_satellite: approvedWinnersSatellite,
      wsf_centre_id: approvedCentreId,
      bfc_completed: form.bfc_completed,
      bcc_completed: form.bcc_completed,
      lcc_completed: form.lcc_completed,
      ldc_completed: form.ldc_completed,
      worshipped_before: isFTNC ? form.worshipped_before : null,
      worshipped_when_where: isFTNC ? (form.worshipped_when_where || null) : null,
      worshipped_at_other_wci: isFTNC ? form.worshipped_at_other_wci : null,
      would_like_to_join: isFTNC ? form.would_like_to_join : null,
      live_work_in_city: isFTNC ? form.live_work_in_city : null,
      how_did_you_hear: isFTNC ? (form.how_did_you_hear || null) : null,
      attended_foundation_school: isFTNC ? form.attended_foundation_school : null,
      wofbi_highest_level: isFTNC ? (form.wofbi_highest_level || null) : null,
      baptized_by_immersion: isFTNC ? form.baptized_by_immersion : null,
      preferred_contact_modes: isFTNC ? (form.preferred_contact_modes || null) : null,
    }, {
      onSuccess: async () => {
        if (queuedAdditions.unitsToRequest.length > 0 || queuedAdditions.centreToRequest) {
          try {
            const { inserted } = await submitJoinRequests({
              tenantId,
              memberId: member.id,
              requestedBy: user?.id,
              unitsToRequest: queuedAdditions.unitsToRequest,
              centreToRequest: queuedAdditions.centreToRequest,
            });
            if (inserted.length > 0) {
              toast({
                title: "Approval pending",
                description: `${inserted.length} request${inserted.length === 1 ? "" : "s"} sent for leader approval.`,
              });
            }
          } catch (e) {
            console.error("submitJoinRequests failed:", e);
          }
        }
      },
    });
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleAddressChange = (key, value) => {
    const updated = { ...form, [key]: value };
    set(key, value);
    if (form.winners_satellite) {
      const best = suggestClosestWSFCentre(wsfCentres, updated);
      if (best) set("wsf_centre_id", best.id);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!member) {
    return <CreateMemberProfile user={user} onCreated={() => queryClient.invalidateQueries({ queryKey: ["my-member-profile"] })} wsfCentres={wsfCentres} churchUnits={CHURCH_UNITS} />;
  }

  const units = member.church_unit ? member.church_unit.split(",").map(u => u.trim()).filter(Boolean) : [];

  const showChurchUnits = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
  const showSpiritualDev = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
  const showBaptism = SHOW_BAPTISM_STATUSES.includes(form.membership_status);
  const isFirstTimerOrNewConvert = ["First Timer", "New Convert"].includes(form.membership_status);

  const BoolBadge = ({ value, label }) => (
    <div className="flex items-center gap-2 text-sm">
      {value ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-muted-foreground/40" />}
      <span className={value ? "text-foreground" : "text-muted-foreground"}>{label}</span>
    </div>
  );

  const SwitchRow = ({ id, label, checked, onChange }) => (
    <div className="flex items-center justify-between p-3 rounded-xl bg-muted/50 border border-border">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <Switch id={id} checked={!!checked} onCheckedChange={onChange} />
    </div>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <ModuleTour tourId="my-profile-v1" />
      {/* Role Badge */}
      <div className="flex items-center gap-2">
        <Shield className="h-4 w-4 text-primary" />
        <Badge variant="outline" className="text-xs font-medium">{getRoleTitle()}</Badge>
        <Badge className={`${statusColors[member.membership_status] || "bg-muted text-muted-foreground"} border-0 text-xs`}>
          {member.membership_status}
        </Badge>
      </div>

      {/* Profile Header */}
      <Card data-tour="profile-details" className="border-0 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-start justify-between">
            <div className="flex flex-col sm:flex-row items-start gap-4 flex-1 min-w-0">
              <ProfilePhotoUpload member={member} user={user} onUpdated={() => queryClient.invalidateQueries({ queryKey: ["my-member-profile"] })} />
              <div className="flex-1 min-w-0">
                {editing ? (
                  <div className="space-y-5">
                    {/* Personal Details */}
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Personal Details</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1"><Label>First Name *</Label><Input value={form.first_name} onChange={e => set("first_name", e.target.value)} /></div>
                        <div className="space-y-1"><Label>Last Name *</Label><Input value={form.last_name} onChange={e => set("last_name", e.target.value)} /></div>
                        <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={e => set("email", e.target.value)} /></div>
                        <div className="space-y-1"><Label>Phone</Label><Input value={form.phone} onChange={e => set("phone", e.target.value)} /></div>
                        <div className="space-y-1 sm:col-span-2"><Label>Street Address</Label><Input value={form.address} onChange={e => handleAddressChange("address", e.target.value)} /></div>
                        <div className="space-y-1"><Label>City</Label><Input value={form.city} onChange={e => handleAddressChange("city", e.target.value)} /></div>
                        <div className="space-y-1"><Label>Postcode</Label><Input value={form.postcode} onChange={e => handleAddressChange("postcode", e.target.value)} /></div>
                        <div className="space-y-1"><Label>Occupation</Label><Input value={form.occupation} onChange={e => set("occupation", e.target.value)} maxLength={100} /></div>
                        <div className="space-y-1"><Label>Nationality</Label><NationalitySelect value={form.nationality} onChange={v => set("nationality", v)} /></div>
                        <div className="space-y-1"><Label>Date of Birth</Label><Input type="date" value={form.date_of_birth} onChange={e => set("date_of_birth", e.target.value)} /></div>
                        <div className="space-y-1">
                          <Label>Gender</Label>
                          <Select value={form.gender || ""} onValueChange={v => set("gender", v)}>
                            <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                            <SelectContent>{GENDERS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label>Membership Status</Label>
                          <Select value={form.membership_status || ""} onValueChange={v => set("membership_status", v)}>
                            <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                            <SelectContent>{MEMBERSHIP_STATUSES.map(s => <SelectItem key={s} value={s}>{s === "Active" ? "Active Member" : s}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    {/* Church Units - only for Active/Inactive */}
                    {showChurchUnits && (
                      <div>
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex gap-2.5 items-start mb-3">
                          <InfoIcon className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                          <div className="text-xs text-amber-900 dark:text-amber-100">
                            <p className="font-medium mb-0.5">Leader approval required</p>
                            <p className="text-amber-800/80 dark:text-amber-100/80">Adding a unit or Home Cell centre is sent to the leader for approval. You can leave at any time without approval.</p>
                          </div>
                        </div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Church Units</h3>
                        <div className="flex flex-wrap gap-2 p-3 rounded-lg border border-border bg-background min-h-[40px]">
                          {CHURCH_UNITS.filter(u => u !== "None").map(unit => {
                            const selected = (form.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
                            const isSelected = selected.includes(unit);
                            return (
                              <button
                                key={unit}
                                type="button"
                                onClick={() => {
                                  const current = (form.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
                                  const updated = isSelected ? current.filter(u => u !== unit) : [...current, unit];
                                  set("church_unit", updated.join(", "));
                                }}
                                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                                  isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"
                                }`}
                              >
                                {unit}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Baptism - only for First Timer / New Convert */}
                    {showBaptism && !showSpiritualDev && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Baptism</h3>
                        <div className="space-y-3">
                          <SwitchRow id="water_baptism" label="Water Baptism" checked={form.water_baptism} onChange={v => set("water_baptism", v)} />
                          <SwitchRow id="holy_spirit_baptism" label="Holy Spirit Baptism" checked={form.holy_spirit_baptism} onChange={v => set("holy_spirit_baptism", v)} />
                        </div>
                      </div>
                    )}

                    {/* Spiritual Development - only for Active/Inactive */}
                    {showSpiritualDev && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Spiritual Development</h3>
                        <div className="space-y-3">
                          <SwitchRow id="water_baptism" label="Water Baptism" checked={form.water_baptism} onChange={v => set("water_baptism", v)} />
                          <SwitchRow id="holy_spirit_baptism" label="Holy Spirit Baptism" checked={form.holy_spirit_baptism} onChange={v => set("holy_spirit_baptism", v)} />
                          {homeCellOn && <SwitchRow id="winners_satellite" label="Home Cell Fellowship" checked={form.winners_satellite} onChange={v => {
                            set("winners_satellite", v);
                            if (v && !form.wsf_centre_id) {
                              const best = suggestClosestWSFCentre(wsfCentres, form);
                              if (best) set("wsf_centre_id", best.id);
                            }
                          }} />}
                          {homeCellOn && form.winners_satellite && (
                            <div className="space-y-1.5 pl-4">
                               <Label>Home Cell Centre</Label>
                               <Select value={form.wsf_centre_id || ""} onValueChange={v => set("wsf_centre_id", v)}>
                                 <SelectTrigger><SelectValue placeholder="Select Home Cell Centre" /></SelectTrigger>
                                <SelectContent>{wsfCentres.map(c => <SelectItem key={c.id} value={c.id}>{c.name}{c.location ? ` - ${c.location}` : ""}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                          )}
                          <SwitchRow id="bfc_completed" label="Believers Foundation Class (BFC)" checked={form.bfc_completed} onChange={v => set("bfc_completed", v)} />

                          {/* Bible School */}
                          <div className="mt-2">
                            <p className="text-xs font-semibold text-muted-foreground mb-2">Bible School</p>
                            <div className="space-y-3">
                              <SwitchRow id="bcc_completed" label="Basic Certificate Course (BCC)" checked={form.bcc_completed} onChange={v => set("bcc_completed", v)} />
                              <SwitchRow id="lcc_completed" label="Leadership Certificate Course (LCC)" checked={form.lcc_completed} onChange={v => set("lcc_completed", v)} />
                              <SwitchRow id="ldc_completed" label="Leadership Diploma Course (LDC)" checked={form.ldc_completed} onChange={v => set("ldc_completed", v)} />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Visitor BFC prompt */}
                    {form.membership_status === "Visitor" && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Foundation Class</h3>
                        <SwitchRow id="bfc_completed" label="Have you completed Believers Foundation Class (BFC)?" checked={form.bfc_completed} onChange={v => set("bfc_completed", v)} />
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                           <div className="space-y-1"><Label>Contact Name (Optional)</Label><Input value={form.emergency_contact_name} onChange={e => set("emergency_contact_name", e.target.value)} /></div>
                          <div className="space-y-1"><Label>Contact Phone (Optional)</Label><Input value={form.emergency_contact_phone} onChange={e => set("emergency_contact_phone", e.target.value)} /></div>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      <Button onClick={handleSave} disabled={updateMutation.isPending} size="sm">
                        {updateMutation.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Save
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setEditing(false)}><X className="h-4 w-4 mr-1" /> Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-bold text-foreground">{member.first_name} {member.last_name}</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4 text-sm text-muted-foreground">
                      {member.email && <div className="flex items-center gap-2"><Mail className="h-4 w-4" />{member.email}</div>}
                      {member.phone && <div className="flex items-center gap-2"><Phone className="h-4 w-4" />{member.phone}</div>}
                      {(member.address || member.city) && (
                        <div className="flex items-center gap-2"><MapPin className="h-4 w-4" />{[member.address, member.city, member.postcode].filter(Boolean).join(", ")}</div>
                      )}
                      {(member.occupation || member.nationality) && (
                        <div className="flex items-center gap-2"><Briefcase className="h-4 w-4" />{[member.occupation, member.nationality].filter(Boolean).join(" · ")}</div>
                      )}
                      {member.date_of_birth && (
                        <div className="flex items-center gap-2"><Calendar className="h-4 w-4" />DOB: {format(new Date(member.date_of_birth), "dd MMM yyyy")}</div>
                      )}
                      {member.gender && (
                        <div className="flex items-center gap-2"><User className="h-4 w-4" />{member.gender}</div>
                      )}
                      {member.membership_date && (
                        <div className="flex items-center gap-2"><Calendar className="h-4 w-4" />Member since {format(new Date(member.membership_date), "MMM yyyy")}</div>
                      )}
                      {units.length > 0 && (
                        <div className="flex items-center gap-2 sm:col-span-2 flex-wrap">
                          <Church className="h-4 w-4 shrink-0" />
                          {units.map(u => <Badge key={u} variant="secondary" className="text-xs">{u}</Badge>)}
                        </div>
                      )}
                      {member.emergency_contact_name && (
                        <div className="flex items-center gap-2 sm:col-span-2 text-xs">
                          <span className="font-medium text-foreground">Emergency:</span> {member.emergency_contact_name} {member.emergency_contact_phone && `· ${member.emergency_contact_phone}`}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
            {!editing && (
              <Button variant="outline" size="sm" onClick={startEditing} className="shrink-0">
                <Edit className="h-4 w-4 mr-1" /> Edit
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Profile Note / Prayer Request */}
      {!editing && member.notes && (
        <Card className="border-0 shadow-sm border-l-4 border-l-primary/30">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Prayer Request</p>
            <p className="text-sm text-foreground whitespace-pre-wrap">{member.notes}</p>
          </CardContent>
        </Card>
      )}

      {!editing && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-base">Growth Milestones</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <BoolBadge value={member.water_baptism} label="Water Baptism" />
              <BoolBadge value={member.holy_spirit_baptism} label="HS Baptism" />
              <BoolBadge value={member.bfc_completed} label="BFC Completed" />
              <BoolBadge value={member.bcc_completed} label="BCC Completed" />
              <BoolBadge value={member.lcc_completed} label="LCC Completed" />
              <BoolBadge value={member.ldc_completed} label="LDC Completed" />
              {homeCellOn && <BoolBadge value={member.winners_satellite} label="Home Cell" />}
            </div>
            {homeCellOn && member.wsf_centres?.name && (
              <p className="text-sm text-muted-foreground mt-3">Home Cell Centre: <span className="text-foreground font-medium">{member.wsf_centres.name}</span></p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Member Journey */}
      {!editing && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-base">Member Journey</CardTitle></CardHeader>
          <CardContent>
            <MemberJourneyTimeline memberId={member.id} />
          </CardContent>
        </Card>
      )}

      {/* Certificates */}
      {!editing && certificatesOn && <div data-tour="my-certificates"><MyCertificates memberId={member.id} hiddenCourseNames={hiddenCourseNames} /></div>}

      {/* Security */}
      {!editing && <div data-tour="profile-security"><TwoFactorSection /></div>}




      {/* Attendance History */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-2"><CardTitle className="text-base">Recent Attendance ({attendanceRecords.length})</CardTitle></CardHeader>
        <CardContent>
          {attendanceRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No attendance records found.</p>
          ) : (
            <div className="space-y-2">
              {attendanceRecords.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/30">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {r.attendance_sessions?.title || r.attendance_sessions?.session_type || "Service"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.attendance_sessions?.session_date && format(new Date(r.attendance_sessions.session_date), "dd MMM yyyy")}
                      {r.attendance_sessions?.session_type && ` · ${r.attendance_sessions.session_type}`}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-emerald-600 border-emerald-200 bg-emerald-50">Present</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function CreateMemberProfile({ user, onCreated, wsfCentres, churchUnits }) {
  const { tenantId } = useTenantQuery();
  const { currentTenant } = useTenant();
  const { tenantSlug: urlSlug } = useParams();
  const nameParts = (user?.user_metadata?.full_name || "").trim().split(/\s+/);
  const defaultFirst = nameParts[0] || "";
  const defaultLast = nameParts.slice(1).join(" ") || "";

  const [form, setForm] = useState({
    first_name: defaultFirst, last_name: defaultLast, email: user?.email || "", phone: "", address: "",
    city: "Cardiff", postcode: "", occupation: "", nationality: "", date_of_birth: "", gender: "",
    membership_status: "First Timer",
    emergency_contact_name: "", emergency_contact_phone: "",
    church_unit: "", notes: "",
    water_baptism: false, holy_spirit_baptism: false, winners_satellite: false,
    wsf_centre_id: "", bfc_completed: false, bcc_completed: false, lcc_completed: false, ldc_completed: false,
    gdpr_consent: false,
    // Welcome questions
    worshipped_before: false, worshipped_when_where: "", worshipped_at_other_wci: false, would_like_to_join: false,
    live_work_in_city: false, how_did_you_hear: "", attended_foundation_school: false,
    wofbi_highest_level: "None", baptized_by_immersion: false, preferred_contact_modes: "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const showChurchUnits = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
  const showSpiritualDev = !HIDE_SPIRITUAL_STATUSES.includes(form.membership_status);
  const showBaptism = SHOW_BAPTISM_STATUSES.includes(form.membership_status);
  const isFirstTimerOrNewConvert = ["First Timer", "New Convert"].includes(form.membership_status);

  const handleCreate = async () => {
    if (!form.first_name || !form.last_name) {
      toast({ title: "First name and last name are required", variant: "destructive" });
      return;
    }
    if (!form.gdpr_consent) {
      toast({ title: "GDPR consent is required", variant: "destructive" });
      return;
    }
    const effectiveTenantId = tenantId || DEFAULT_TENANT_ID;
    if (!effectiveTenantId) {
      toast({ title: "Error", description: "No church context found. Please access this page through your church portal.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc("upsert_own_member_profile", {
        p_tenant_id: effectiveTenantId,
        p_first_name: form.first_name,
        p_last_name: form.last_name,
        p_email: form.email || null,
        p_phone: form.phone || null,
        p_address: form.address || null,
        p_city: form.city || null,
        p_postcode: form.postcode || null,
        p_occupation: form.occupation || null,
        p_nationality: form.nationality || null,
        p_date_of_birth: form.date_of_birth || null,
        p_gender: form.gender || null,
        p_membership_status: form.membership_status || "First Timer",
        p_church_unit: showChurchUnits ? (form.church_unit || null) : null,
        p_emergency_contact_name: isFirstTimerOrNewConvert ? null : (form.emergency_contact_name || null),
        p_emergency_contact_phone: isFirstTimerOrNewConvert ? null : (form.emergency_contact_phone || null),
        p_notes: form.notes || null,
        p_water_baptism: form.water_baptism,
        p_holy_spirit_baptism: form.holy_spirit_baptism,
        p_winners_satellite: form.winners_satellite,
        p_wsf_centre_id: form.wsf_centre_id || null,
        p_bfc_completed: form.bfc_completed,
        p_bcc_completed: form.bcc_completed,
        p_lcc_completed: form.lcc_completed,
        p_ldc_completed: form.ldc_completed,
        p_gdpr_consent: form.gdpr_consent,
        p_worshipped_before: isFirstTimerOrNewConvert ? form.worshipped_before : null,
        p_worshipped_when_where: isFirstTimerOrNewConvert ? (form.worshipped_when_where || null) : null,
        p_worshipped_at_other_wci: isFirstTimerOrNewConvert ? form.worshipped_at_other_wci : null,
        p_would_like_to_join: isFirstTimerOrNewConvert ? form.would_like_to_join : null,
        p_live_work_in_city: isFirstTimerOrNewConvert ? form.live_work_in_city : null,
        p_how_did_you_hear: isFirstTimerOrNewConvert ? (form.how_did_you_hear || null) : null,
        p_attended_foundation_school: isFirstTimerOrNewConvert ? form.attended_foundation_school : null,
        p_wofbi_highest_level: isFirstTimerOrNewConvert ? (form.wofbi_highest_level || null) : null,
        p_baptized_by_immersion: isFirstTimerOrNewConvert ? form.baptized_by_immersion : null,
        p_preferred_contact_modes: isFirstTimerOrNewConvert ? (form.preferred_contact_modes || null) : null,
      });
      if (error) throw error;
      toast({ title: "Profile updated successfully!" });
      onCreated();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const MEMBERSHIP_STATUSES = ["Active", "Inactive", "First Timer", "New Convert", "Visitor", "Bible School"];

  const SwitchRow = ({ id, label, checked, onChange }) => (
    <div className="flex items-center justify-between p-3 rounded-xl bg-muted/50 border border-border">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <Switch id={id} checked={!!checked} onCheckedChange={onChange} />
    </div>
  );

  return (
    <Card className="border-0 shadow-sm max-w-2xl">
      <CardHeader>
        <CardTitle className="font-display">Update My Profile</CardTitle>
        <p className="text-sm text-muted-foreground">Review and update your details below.</p>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Personal Details */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Personal Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1"><Label>First Name *</Label><Input value={form.first_name} onChange={e => set("first_name", e.target.value)} /></div>
            <div className="space-y-1"><Label>Last Name *</Label><Input value={form.last_name} onChange={e => set("last_name", e.target.value)} /></div>
            <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={e => set("email", e.target.value)} /></div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="+44 XXXXXXXX" />
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <InfoIcon className="h-3 w-3" /> Include your country code (e.g. +44 for UK).
              </p>
            </div>
            <div className="space-y-1 sm:col-span-2"><Label>Street Address</Label><Input value={form.address} onChange={e => set("address", e.target.value)} /></div>
            <div className="space-y-1"><Label>City</Label><Input value={form.city} onChange={e => set("city", e.target.value)} /></div>
            <div className="space-y-1"><Label>Postcode</Label><Input value={form.postcode} onChange={e => set("postcode", e.target.value)} /></div>
            <div className="space-y-1"><Label>Occupation</Label><Input value={form.occupation} onChange={e => set("occupation", e.target.value)} maxLength={100} /></div>
            <div className="space-y-1"><Label>Nationality</Label><NationalitySelect value={form.nationality} onChange={v => set("nationality", v)} /></div>
            <div className="space-y-1"><Label>Date of Birth</Label><Input type="date" value={form.date_of_birth} onChange={e => set("date_of_birth", e.target.value)} /></div>
             <div className="space-y-1">
              <Label>Gender</Label>
              <Select value={form.gender || ""} onValueChange={v => set("gender", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{["Male", "Female"].map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Membership Status</Label>
              <Select value={form.membership_status} onValueChange={v => set("membership_status", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{MEMBERSHIP_STATUSES.map(s => <SelectItem key={s} value={s}>{s === "Active" ? "Active Member" : s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Church Units - only for Active/Inactive */}
        {showChurchUnits && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Church Units</h3>
            <div className="flex flex-wrap gap-2 p-3 rounded-lg border border-border bg-background min-h-[40px]">
              {churchUnits.filter(u => u !== "None").map(unit => {
                const selected = (form.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
                const isSelected = selected.includes(unit);
                return (
                  <button key={unit} type="button" onClick={() => {
                    const current = (form.church_unit || "").split(",").map(s => s.trim()).filter(Boolean);
                    const updated = isSelected ? current.filter(u => u !== unit) : [...current, unit];
                    set("church_unit", updated.join(", "));
                  }} className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}>
                    {unit}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Baptism - only for First Timer / New Convert */}
        {showBaptism && !showSpiritualDev && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Baptism</h3>
            <div className="space-y-3">
              <SwitchRow id="water_baptism" label="Water Baptism" checked={form.water_baptism} onChange={v => set("water_baptism", v)} />
              <SwitchRow id="holy_spirit_baptism" label="Holy Spirit Baptism" checked={form.holy_spirit_baptism} onChange={v => set("holy_spirit_baptism", v)} />
            </div>
          </div>
        )}

        {/* Spiritual Development - only for Active/Inactive */}
        {showSpiritualDev && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Spiritual Development</h3>
            <div className="space-y-3">
              <SwitchRow id="water_baptism" label="Water Baptism" checked={form.water_baptism} onChange={v => set("water_baptism", v)} />
              <SwitchRow id="holy_spirit_baptism" label="Holy Spirit Baptism" checked={form.holy_spirit_baptism} onChange={v => set("holy_spirit_baptism", v)} />
              <SwitchRow id="winners_satellite" label="Home Cell Fellowship" checked={form.winners_satellite} onChange={v => set("winners_satellite", v)} />
              {form.winners_satellite && (
                <div className="space-y-1.5 pl-4">
                   <Label>Home Cell Centre</Label>
                   <Select value={form.wsf_centre_id || ""} onValueChange={v => set("wsf_centre_id", v)}>
                     <SelectTrigger><SelectValue placeholder="Select Home Cell Centre" /></SelectTrigger>
                    <SelectContent>{wsfCentres.map(c => <SelectItem key={c.id} value={c.id}>{c.name}{c.location ? ` - ${c.location}` : ""}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <SwitchRow id="bfc_completed" label="Believers Foundation Class (BFC)" checked={form.bfc_completed} onChange={v => set("bfc_completed", v)} />

              {/* Bible School */}
              <div className="mt-2">
                <p className="text-xs font-semibold text-muted-foreground mb-2">Bible School</p>
                <div className="space-y-3">
                  <SwitchRow id="bcc_completed" label="Basic Certificate Course (BCC)" checked={form.bcc_completed} onChange={v => set("bcc_completed", v)} />
                  <SwitchRow id="lcc_completed" label="Leadership Certificate Course (LCC)" checked={form.lcc_completed} onChange={v => set("lcc_completed", v)} />
                  <SwitchRow id="ldc_completed" label="Leadership Diploma Course (LDC)" checked={form.ldc_completed} onChange={v => set("ldc_completed", v)} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Visitor BFC prompt */}
        {form.membership_status === "Visitor" && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Foundation Class</h3>
            <SwitchRow id="bfc_completed" label="Have you completed Believers Foundation Class (BFC)?" checked={form.bfc_completed} onChange={v => set("bfc_completed", v)} />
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Contact Name (Optional)</Label><Input value={form.emergency_contact_name} onChange={e => set("emergency_contact_name", e.target.value)} /></div>
              <div className="space-y-1"><Label>Contact Phone (Optional)</Label><Input value={form.emergency_contact_phone} onChange={e => set("emergency_contact_phone", e.target.value)} /></div>
            </div>
          </div>
        )}

        {/* GDPR */}
        <ProfileConsentBlock form={form} set={set} />

        <Button onClick={handleCreate} disabled={saving || !form.first_name || !form.last_name || !form.gdpr_consent} className="w-full">
          {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          Update My Profile
        </Button>
      </CardContent>
    </Card>
  );
}


function ProfileConsentBlock({ form, set }) {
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

