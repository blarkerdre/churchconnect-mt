import { useTenantFeatureEnabled } from "@/hooks/useSubFeature";
import { useConfirm } from "@/components/shared/ConfirmProvider";
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { X, Clock, User, Calendar, Flag, Send, CheckCircle2, AlertCircle, TimerReset, Loader2, Phone, Mail, Lightbulb, UserCheck, RefreshCw, MessageSquare, PhoneCall, Sparkles, Users, Home } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import TenantDialogHeader from "@/components/ui/TenantDialogHeader";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import SignPostDialog from "./SignPostDialog";
import ReferralTimeline from "./ReferralTimeline";
import PasswordConfirmDialog from "@/components/shared/PasswordConfirmDialog";
import { formatDateTime } from "@/lib/utils";

const NEXT_STEPS = {
  "First Timer": [
    "Send a welcome message within 24 hours",
    "Invite to next Sunday service",
    "Schedule a brief welcome call",
    "Connect with a care group or unit",
  ],
  "New Convert": [
    "Enrol in Believers Foundation Class (BFC)",
    "Assign a spiritual mentor",
    "Follow up on water baptism",
    "Introduce to Home Cell Fellowship",
  ],
  "Pastoral": ["Arrange pastoral visit", "Offer prayer support"],
  "Absentee": ["Check on welfare", "Invite back to service"],
  "General": ["Follow up as scheduled"],
};

const statusColors = {
  Pending: "bg-accent/10 text-accent border-accent/20",
  "In Progress": "bg-primary/10 text-primary border-primary/20",
  Completed: "bg-chart-3/10 text-chart-3 border-chart-3/20",
  Overdue: "bg-destructive/10 text-destructive border-destructive/20",
};

const priorityColors = {
  Low: "bg-muted text-muted-foreground",
  Medium: "bg-primary/10 text-primary",
  High: "bg-chart-5/10 text-chart-5",
  Urgent: "bg-destructive/10 text-destructive",
};

export default function FollowupDetailPanel({ followup, onClose, onUpdate, currentUser, onConverted, isAdmin, isUnitLeader, canManage = false, profileMap = {}, followupUnitMembers = [], onOpenMessageDialog }) {
  const confirm = useConfirm();
  const smsOn = useTenantFeatureEnabled("/sms");
  const callOn = useTenantFeatureEnabled("/phone-call");
  const waOn = useTenantFeatureEnabled("/whatsapp");
  const [progressNote, setProgressNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [reassigning, setReassigning] = useState(false);
  const [showReassign, setShowReassign] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [callingPhone, setCallingPhone] = useState(false);
  const [signPostOpen, setSignPostOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const { tenantId, scopeQuery } = useTenantQuery();
  const queryClient = useQueryClient();

  // Fetch member record for sign-post (need postcode/address)
  const { data: memberRecord } = useQuery({
    queryKey: ["member-for-signpost", followup.member_id, tenantId],
    enabled: !!followup.member_id && !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("members")
        .select("id, first_name, last_name, postcode, address, city")
        .eq("id", followup.member_id)
        .eq("tenant_id", tenantId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Fetch scheduled messages for this followup
  const { data: scheduledMessages = [] } = useQuery({
    queryKey: ["followup-messages", followup.id, tenantId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        supabase.from("followup_scheduled_messages")
          .select("*")
          .eq("followup_id", followup.id)
          .order("created_at", { ascending: false })
      );
      if (error) throw error;
      return data;
    },
    enabled: !!followup.id,
  });

  // Fetch call history for this followup
  const { data: callHistory = [] } = useQuery({
    queryKey: ["followup-calls", followup.id, tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("call_log")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("reference_type", "followup")
        .eq("reference_id", followup.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!followup.id && !!tenantId,
  });

  const handleMakeCall = async () => {
    if (!followup.person_phone) return;
    if (!(await confirm({ title: `Call ${followup.person_name}?`, description: `We will call ${followup.person_phone}. Your own phone will ring first, then we connect you.`, confirmLabel: "Call" }))) return;
    setCallingPhone(true);
    try {
      const { data, error } = await supabase.functions.invoke("make-call", {
        body: {
          recipient_phone: followup.person_phone,
          member_id: followup.member_id || null,
          reference_type: "followup",
          reference_id: followup.id,
          tenant_id: tenantId,
          notes: `Follow-up call for ${followup.person_name}`,
        },
      });
      if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        throw new Error(detail?.error || error.message);
      }
      toast(data?.bridged
        ? { title: "Your phone will ring now", description: `Answer it and we'll connect you to ${followup.person_name}.` }
        : { title: "Call started" });
      queryClient.invalidateQueries({ queryKey: ["followup-calls", followup.id] });
    } catch (err) {
      toast({ title: "Call failed", description: err.message, variant: "destructive" });
    } finally {
      setCallingPhone(false);
    }
  };

  const isConvertible = ["First Timer", "New Convert"].includes(followup.category) &&
    followup.member_id &&
    followup.status !== "Completed";

  const handleConvertToActive = async () => {
    if (!followup.member_id) return;
    if (!(await confirm({ title: "Mark as Active Member?", description: `${followup.person_name} will become an Active Member.`, confirmLabel: "Mark active" }))) return;
    setConverting(true);
    try {
      const { error: memberErr } = await supabase
        .from("members")
        .update({ membership_status: "Active" })
        .eq("id", followup.member_id)
        .eq("tenant_id", tenantId);
      if (memberErr) throw memberErr;

      await onUpdate(followup.id, {
        status: "Completed",
        completed_date: new Date().toISOString().split("T")[0],
      });
      toast({ title: `${followup.person_name} converted to Active Member` });
      if (onConverted) onConverted();
    } catch (err) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setConverting(false);
    }
  };

  const handleAddNote = async () => {
    if (!progressNote.trim()) return;
    setSaving(true);
    const existingNotes = followup.notes || "";
    const timestamp = format(new Date(), "dd MMM yyyy, HH:mm");
    const by = currentUser?.full_name || currentUser?.email || "Unknown";
    const newNote = `\n[${timestamp} - ${by}] ${progressNote.trim()}`;
    await onUpdate(followup.id, { notes: existingNotes + newNote });
    setProgressNote("");
    setSaving(false);
  };

  const handleQuickStatus = async (status) => {
    const patch = { status };
    if (status === "Completed") patch.completed_date = new Date().toISOString().split("T")[0];
    await onUpdate(followup.id, patch);
  };

  const handleReopen = async () => {
    await onUpdate(followup.id, { status: "In Progress", completed_date: null });
    toast({ title: "Follow-up reopened", description: "Status set to In Progress." });
  };

  const isOverdue = followup.due_date && followup.status !== "Completed" &&
    new Date(followup.due_date) < new Date();

  return (
    <div className="fixed inset-0 z-[55] flex justify-end">
      <div className="fixed inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-md bg-card shadow-2xl flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-border bg-muted/50">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold text-foreground truncate">{followup.person_name}</h2>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <Badge className={`text-xs border ${statusColors[followup.status] || ""}`}>{followup.status}</Badge>
                <Badge className={`text-xs ${priorityColors[followup.priority] || ""}`}>{followup.priority}</Badge>
                {followup.category && (
                  <Badge variant="secondary" className="text-xs">{followup.category}</Badge>
                )}
                {isOverdue && (
                  <Badge className="text-xs bg-destructive/10 text-destructive border border-destructive/20 flex items-center gap-1">
                    <AlertCircle className="h-2.5 w-2.5" /> Overdue
                  </Badge>
                )}
              </div>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Contact Details */}
          {(followup.person_phone || followup.person_email) && (
            <div className="bg-primary/5 rounded-xl p-3 space-y-1.5">
              <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" /> Contact Details
              </p>
              {followup.person_phone && (
                <a href={`tel:${followup.person_phone}`} className="flex items-center gap-2 text-sm text-primary hover:underline">
                  <Phone className="h-3.5 w-3.5" /> {followup.person_phone}
                </a>
              )}
              {followup.person_email && (
                <a href={`mailto:${followup.person_email}`} className="flex items-center gap-2 text-sm text-primary hover:underline">
                  <Mail className="h-3.5 w-3.5" /> {followup.person_email}
                </a>
              )}
              {followup.person_preferred_contact && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Preferred: <span className="font-medium text-foreground">{followup.person_preferred_contact}</span></span>
                </div>
              )}
            </div>
          )}

          {/* Recommended Next Steps */}
          {followup.status !== "Completed" && (() => {
            const steps = NEXT_STEPS[followup.category] || NEXT_STEPS["General"];
            return (
              <div className="bg-accent/10 rounded-xl p-3 space-y-2">
                <p className="text-xs font-semibold text-accent-foreground flex items-center gap-1.5">
                  <Lightbulb className="h-3.5 w-3.5" /> Recommended Next Steps
                </p>
                <ul className="space-y-1.5">
                  {steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-foreground/80">
                      <span className="mt-0.5 h-4 w-4 rounded-full bg-accent/20 text-accent-foreground flex items-center justify-center text-[10px] font-bold shrink-0">{i + 1}</span>
                      {step}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

          {/* Details */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Type</p>
              <p className="font-medium text-foreground">{followup.category}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><User className="h-3 w-3" /> Contact Type</p>
              <p className="font-medium text-foreground">{followup.type || "General"}</p>
            </div>
            {followup.due_date && (
              <div className="space-y-0.5">
                <p className={`text-xs flex items-center gap-1 ${isOverdue ? "text-destructive" : "text-muted-foreground"}`}>
                  <Flag className="h-3 w-3" /> Due Date
                </p>
                <p className={`font-medium ${isOverdue ? "text-destructive" : "text-foreground"}`}>
                  {format(new Date(followup.due_date), "dd MMM yyyy")}
                </p>
              </div>
            )}
            {followup.completed_date && (
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Completed</p>
                <p className="font-medium text-chart-3">{format(new Date(followup.completed_date), "dd MMM yyyy")}</p>
              </div>
            )}
            {followup.created_at && (
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Created</p>
                <p className="font-medium text-foreground">{formatDateTime(followup.created_at)}</p>
              </div>
            )}
            {followup.updated_at && (
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Last Updated</p>
                <p className="font-medium text-foreground">{formatDateTime(followup.updated_at)}</p>
              </div>
            )}
          </div>

          {/* Assigned To */}
          <div className="bg-muted/50 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                <User className="h-3 w-3" /> Assigned To
              </p>
              {canManage && followup.status !== "Completed" && (
                <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={() => setShowReassign(!showReassign)}>
                  <RefreshCw className="h-3 w-3 mr-1" /> Reassign
                </Button>
              )}
            </div>
            <p className="text-sm font-medium text-foreground">
              {followup.assigned_to_name || (followup.assigned_to && profileMap[followup.assigned_to]) || "Unassigned"}
            </p>
            {showReassign && (() => {
              const candidates = (followupUnitMembers || []).filter(
                uid => uid && uid !== followup.assigned_to
              );
              return (
                <div className="space-y-2 pt-1">
                  {candidates.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic px-1">
                      No other team members available. Add users to the Follow-up unit in User Management.
                    </p>
                  ) : (
                    <Select
                      onValueChange={async (userId) => {
                        setReassigning(true);
                        await onUpdate(followup.id, { assigned_to: userId });
                        toast({ title: `Reassigned to ${profileMap[userId] || "member"}` });
                        setShowReassign(false);
                        setReassigning(false);
                      }}
                      disabled={reassigning}
                    >
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder={reassigning ? "Reassigning..." : "Select a team member"} />
                      </SelectTrigger>
                      <SelectContent className="z-[60] max-h-64">
                        {candidates.map(uid => (
                          <SelectItem key={uid} value={uid}>
                            {profileMap[uid] || "Team member"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Sign-Post (refer to leader) */}
          {followup.member_id && ["First Timer", "New Convert", "Visitor"].includes(followup.category) && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-accent" /> Sign-Post
              </p>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs w-full"
                onClick={() => setSignPostOpen(true)}
              >
                <Users className="h-3.5 w-3.5" /> Refer to Leader
              </Button>
              <ReferralTimeline followupId={followup.id} profileMap={profileMap} />
            </div>
          )}

          {/* Notes */}
          {followup.notes && (
            <div className="bg-muted/50 rounded-xl p-3">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Notes</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{followup.notes}</p>
            </div>
          )}

          {/* Quick Actions */}
          {followup.status !== "Completed" && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Quick Actions</p>
              <div className="flex gap-2 flex-wrap">
                {followup.status === "Pending" && (
                  <Button size="sm" variant="outline" className="text-primary border-primary/20 hover:bg-primary/10"
                    onClick={() => handleQuickStatus("In Progress")}>
                    <TimerReset className="h-3.5 w-3.5 mr-1" /> Mark In Progress
                  </Button>
                )}
                <Button size="sm" variant="outline" className="text-chart-3 border-chart-3/20 hover:bg-chart-3/10"
                  onClick={() => handleQuickStatus("Completed")}>
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Completed
                </Button>
                {isConvertible && (
                  <Button size="sm" variant="outline"
                    className="text-primary border-primary/20 hover:bg-primary/10"
                    onClick={handleConvertToActive}
                    disabled={converting}
                  >
                    {converting ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <UserCheck className="h-3.5 w-3.5 mr-1" />}
                    Convert to Active Member
                  </Button>
                )}
              </div>
              {/* Send Message & Call buttons */}
              <div className="flex gap-2 flex-wrap mt-2">
                {followup.person_email && (
                  <Button size="sm" variant="outline" className="text-primary border-primary/20 hover:bg-primary/10"
                    onClick={() => onOpenMessageDialog?.("email")}>
                    <Mail className="h-3.5 w-3.5 mr-1" /> Send Email
                  </Button>
                )}
                {followup.person_phone && (
                  <>
                    {smsOn && <Button size="sm" variant="outline" className="text-primary border-primary/20 hover:bg-primary/10"
                      onClick={() => onOpenMessageDialog?.("sms")}>
                      <MessageSquare className="h-3.5 w-3.5 mr-1" /> Send SMS
                    </Button>}
                    {callOn && <Button size="sm" variant="outline" className="text-accent border-accent/20 hover:bg-accent/10"
                      onClick={handleMakeCall}
                      disabled={callingPhone}>
                      {callingPhone ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <PhoneCall className="h-3.5 w-3.5 mr-1" />}
                      Make Call
                    </Button>}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Reopen (admins & follow-up unit) */}
          {followup.status === "Completed" && canManage && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Quick Actions</p>
              <Button size="sm" variant="outline" className="text-primary border-primary/20 hover:bg-primary/10"
                onClick={() => setReopenOpen(true)}>
                <RefreshCw className="h-3.5 w-3.5 mr-1" /> Reopen (Mark In Progress)
              </Button>
            </div>
          )}

          {/* Send Message / Call (when completed too) */}
          {followup.status === "Completed" && (followup.person_email || followup.person_phone) && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Contact</p>
              <div className="flex gap-2 flex-wrap">
                {followup.person_email && (
                  <Button size="sm" variant="outline" className="text-primary border-primary/20 hover:bg-primary/10"
                    onClick={() => onOpenMessageDialog?.("email")}>
                    <Mail className="h-3.5 w-3.5 mr-1" /> Send Email
                  </Button>
                )}
                {followup.person_phone && (
                  <>
                    {smsOn && <Button size="sm" variant="outline" className="text-primary border-primary/20 hover:bg-primary/10"
                      onClick={() => onOpenMessageDialog?.("sms")}>
                      <MessageSquare className="h-3.5 w-3.5 mr-1" /> Send SMS
                    </Button>}
                    {callOn && <Button size="sm" variant="outline" className="text-accent border-accent/20 hover:bg-accent/10"
                      onClick={handleMakeCall}
                      disabled={callingPhone}>
                      {callingPhone ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <PhoneCall className="h-3.5 w-3.5 mr-1" />}
                      Make Call
                    </Button>}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Scheduled Messages */}
          {scheduledMessages.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Messages</p>
              <div className="space-y-2">
                {scheduledMessages.map(sm => (
                  <div key={sm.id} className="bg-muted/50 rounded-lg p-2.5 space-y-1 cursor-pointer hover:bg-muted/80 transition-colors" onClick={() => setSelectedMessage(sm)}>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {sm.channel === "email" ? <Mail className="h-3 w-3 text-muted-foreground" /> : <MessageSquare className="h-3 w-3 text-muted-foreground" />}
                      <Badge variant="secondary" className="text-[10px]">{sm.channel.toUpperCase()}</Badge>
                      <Badge className={`text-[10px] ${
                        sm.status === "sent" ? "bg-chart-3/10 text-chart-3" :
                        sm.status === "failed" ? "bg-destructive/10 text-destructive" :
                        sm.status === "cancelled" ? "bg-muted text-muted-foreground" :
                        "bg-primary/10 text-primary"
                      }`}>{sm.status}</Badge>
                      {sm.scheduled_at && (
                        <span className="text-[10px] text-muted-foreground ml-auto">
                          {format(new Date(sm.scheduled_at), "dd MMM, HH:mm")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-foreground/80 line-clamp-2">{sm.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Call History */}
          {callHistory.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Call History</p>
              <div className="space-y-2">
                {callHistory.map(call => (
                  <div key={call.id} className="bg-muted/50 rounded-lg p-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <PhoneCall className="h-3 w-3 text-muted-foreground" />
                      <Badge variant="secondary" className="text-[10px]">{(call.provider || "twilio").toUpperCase()}</Badge>
                      <Badge className={`text-[10px] ${
                        call.status === "completed" ? "bg-chart-3/10 text-chart-3" :
                        call.status === "failed" ? "bg-destructive/10 text-destructive" :
                        "bg-primary/10 text-primary"
                      }`}>{call.status}</Badge>
                      <span className="text-[10px] text-muted-foreground ml-auto">
                        {format(new Date(call.created_at), "dd MMM, HH:mm")}
                      </span>
                    </div>
                    <p className="text-xs text-foreground/80">{call.recipient_phone}</p>
                    {call.notes && <p className="text-xs text-muted-foreground">{call.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Add progress note */}
        <div className="p-4 border-t border-border bg-card space-y-2">
          <Textarea
            value={progressNote}
            onChange={e => setProgressNote(e.target.value)}
            placeholder="Add a progress note..."
            rows={2}
            className="text-sm resize-none"
          />
          <Button
            size="sm"
            onClick={handleAddNote}
            disabled={saving || !progressNote.trim()}
            className="w-full"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1" />}
            Add Note
          </Button>
        </div>
      </div>

      {/* Message Detail Dialog */}
      <Dialog open={!!selectedMessage} onOpenChange={(v) => !v && setSelectedMessage(null)}>
        <DialogContent className="max-w-lg z-[60]">
          <TenantDialogHeader>
              {selectedMessage?.channel === "email" ? <Mail className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
              {selectedMessage?.channel === "email" ? "Email" : "SMS"} Message
            </TenantDialogHeader>
          {selectedMessage && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="secondary" className="text-xs">{selectedMessage.channel.toUpperCase()}</Badge>
                <Badge className={`text-xs ${
                  selectedMessage.status === "sent" ? "bg-chart-3/10 text-chart-3" :
                  selectedMessage.status === "failed" ? "bg-destructive/10 text-destructive" :
                  selectedMessage.status === "cancelled" ? "bg-muted text-muted-foreground" :
                  "bg-primary/10 text-primary"
                }`}>{selectedMessage.status}</Badge>
              </div>

              {selectedMessage.recipient_email && (
                <div className="text-sm">
                  <span className="text-muted-foreground">To: </span>
                  <span className="text-foreground">{selectedMessage.recipient_name ? `${selectedMessage.recipient_name} <${selectedMessage.recipient_email}>` : selectedMessage.recipient_email}</span>
                </div>
              )}
              {selectedMessage.recipient_phone && (
                <div className="text-sm">
                  <span className="text-muted-foreground">To: </span>
                  <span className="text-foreground">{selectedMessage.recipient_phone}</span>
                </div>
              )}
              {selectedMessage.subject && (
                <div className="text-sm">
                  <span className="text-muted-foreground">Subject: </span>
                  <span className="font-medium text-foreground">{selectedMessage.subject}</span>
                </div>
              )}

              <div className="bg-muted/50 rounded-lg p-3">
                <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{selectedMessage.message}</p>
              </div>

              {selectedMessage.error_message && (
                <div className="bg-destructive/10 rounded-lg p-3">
                  <p className="text-xs font-semibold text-destructive mb-1">Error</p>
                  <p className="text-sm text-destructive whitespace-pre-wrap">{selectedMessage.error_message}</p>
                </div>
              )}

              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                {selectedMessage.scheduled_at && (
                  <span>Scheduled: {format(new Date(selectedMessage.scheduled_at), "dd MMM yyyy, HH:mm")}</span>
                )}
                {selectedMessage.sent_at && (
                  <span>Sent: {format(new Date(selectedMessage.sent_at), "dd MMM yyyy, HH:mm")}</span>
                )}
              </div>

              {selectedMessage.status === "scheduled" && (
                <Button
                  size="sm"
                  variant="destructive"
                  className="w-full"
                  onClick={async () => {
                    await supabase.from("followup_scheduled_messages").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", selectedMessage.id).eq("tenant_id", tenantId);
                    queryClient.invalidateQueries({ queryKey: ["followup-messages", followup.id] });
                    toast({ title: "Message cancelled" });
                    setSelectedMessage(null);
                  }}
                >
                  Cancel Message
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sign-Post Dialog */}
      <SignPostDialog
        open={signPostOpen}
        onOpenChange={setSignPostOpen}
        followup={followup}
        member={memberRecord}
        onCreated={() => {
          queryClient.invalidateQueries({ queryKey: ["followup-referrals", followup.id] });
        }}
      />

      <PasswordConfirmDialog
        open={reopenOpen}
        onOpenChange={setReopenOpen}
        title="Reopen follow-up"
        description="Reopening will move this follow-up back to In Progress and clear its completion date."
        confirmLabel="Reopen"
        onConfirm={handleReopen}
      />
    </div>
  );
}
