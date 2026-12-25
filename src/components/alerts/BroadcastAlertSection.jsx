import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import TenantDialogHeader from "@/components/ui/TenantDialogHeader";
import { Loader2, Megaphone, Trash2, Eye, Pencil } from "lucide-react";
import { toast } from "sonner";
import AlertCard from "./AlertCard";

const EXPIRY_OPTIONS = [
  { value: "0", label: "No expiry" },
  { value: "5", label: "5 minutes" },
  { value: "15", label: "15 minutes" },
  { value: "60", label: "1 hour" },
  { value: "1440", label: "24 hours" },
];

export default function BroadcastAlertSection() {
  const { user, roles } = useAuth();
  const confirmDelete = useConfirmDelete();
  const queryClient = useQueryClient();
  const isSuperAdmin = roles?.includes("super_admin");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState("all");
  const [expiry, setExpiry] = useState("60");
  const [editing, setEditing] = useState(null);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);

  const { data: tenants = [], error: tenantsError } = useQuery({
    queryKey: ["all-tenants-for-alerts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tenants").select("id, name").eq("is_archived", false).order("name");
      if (error) throw error;
      return data || [];
    }, enabled: isSuperAdmin,
  });
  const { data: recent = [], isLoading, error: recentError } = useQuery({
    queryKey: ["platform-alerts-recent"],
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_alerts").select("*, tenants(name)").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(15);
      if (error) throw error;
      return data || [];
    }, enabled: isSuperAdmin,
  });
  if (!isSuperAdmin) return null;

  const reset = () => { setEditing(null); setTitle(""); setMessage(""); setTarget("all"); setExpiry("60"); setActive(true); };
  const scoped = (query, alert) => alert.tenant_id ? query.eq("tenant_id", alert.tenant_id) : query.is("tenant_id", null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform-alerts-recent"] });
  const beginEdit = (alert) => {
    setEditing(alert); setTitle(alert.title || ""); setMessage(alert.message); setTarget(alert.tenant_id || "all"); setExpiry("keep"); setActive(alert.active);
  };
  const expiresAt = () => expiry === "keep" ? editing?.expires_at || null : Number(expiry) > 0 ? new Date(Date.now() + Number(expiry) * 60000).toISOString() : null;
  const handleSave = async () => {
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      const values = { title: title.trim() || null, message: message.trim(), tenant_id: target === "all" ? null : target, expires_at: expiresAt(), active };
      const query = editing ? scoped(supabase.from("platform_alerts").update(values).eq("id", editing.id), editing) : supabase.from("platform_alerts").insert({ ...values, created_by: user.id });
      const { data, error } = await query.select("id").single();
      if (error) throw error;
      if (!data) throw new Error("Alert was not saved");
      toast.success(editing ? "Alert updated" : "Alert broadcast sent"); reset(); await refresh();
    } catch (error) { toast.error("Failed to save alert: " + error.message); }
    finally { setBusy(false); }
  };
  const toggleActive = async (alert) => {
    if (busy) return;
    if (!alert.active && alert.expires_at && new Date(alert.expires_at) <= new Date()) { beginEdit(alert); toast.info("Choose a new expiry before activating this alert"); return; }
    setBusy(true);
    try {
      const { error } = await scoped(supabase.from("platform_alerts").update({ active: !alert.active }).eq("id", alert.id), alert).select("id").single();
      if (error) throw error;
      toast.success(alert.active ? "Alert deactivated" : "Alert activated"); await refresh();
      if (editing?.id === alert.id) setActive(!alert.active);
    } catch (error) { toast.error("Failed to change alert: " + error.message); }
    finally { setBusy(false); }
  };
  const handleDelete = async (alert) => {
    if (busy) return;
    const ok = await confirmDelete({ title: "Delete on-screen alert", description: "Permanently remove this alert for everyone. This cannot be undone." });
    if (!ok) return;
    setBusy(true);
    try {
      const { error } = await scoped(supabase.from("platform_alerts").delete().eq("id", alert.id), alert).select("id").single();
      if (error) throw error;
      if (editing?.id === alert.id) reset();
      toast.success("Alert deleted"); await refresh();
    } catch (error) { toast.error("Failed to delete alert: " + error.message); }
    finally { setBusy(false); }
  };
  const targetName = target === "all" ? "All tenants" : tenants.find(t => t.id === target)?.name || editing?.tenants?.name || "Church";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Megaphone className="h-5 w-5" /> Broadcast On-Screen Alert</CardTitle>
        <CardDescription>Send a live on-screen alert to all logged-in users, or target a single church. Previewing never broadcasts.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {editing && <div className="rounded-lg border bg-muted/30 p-3 text-sm">Editing: <span className="font-semibold break-words">{editing.title || "On-screen alert"}</span>. Saving updates this alert rather than sending a new one.</div>}
        {tenantsError && <p role="alert" className="text-sm text-destructive">Unable to load churches. Please reload.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="alert-target">Target</Label>
            <Select value={target} onValueChange={setTarget}><SelectTrigger id="alert-target"><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="all">All tenants (global broadcast)</SelectItem>
              {editing?.tenant_id && !tenants.some(t => t.id === editing.tenant_id) && <SelectItem value={editing.tenant_id}>{editing.tenants?.name || "Current church"}</SelectItem>}
              {tenants.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent></Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="alert-expiry">Auto-expire</Label>
            <Select value={expiry} onValueChange={setExpiry}><SelectTrigger id="alert-expiry"><SelectValue /></SelectTrigger><SelectContent>
              {editing && <SelectItem value="keep">Keep current expiry</SelectItem>}
              {EXPIRY_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent></Select>
            {editing && <p className="text-xs text-muted-foreground">Current expiry: {editing.expires_at ? new Date(editing.expires_at).toLocaleString() : "None"}. New durations start when saved.</p>}
          </div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="alert-title">Title (optional)</Label><Input id="alert-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Scheduled maintenance" /></div>
        <div className="space-y-1.5"><Label htmlFor="alert-message">Message *</Label><Textarea id="alert-message" value={message} onChange={e => setMessage(e.target.value)} rows={4} placeholder="Write the alert users will see on screen..." /></div>
        {editing && <div className="space-y-1.5"><Label htmlFor="alert-active">Status</Label><Select value={active ? "active" : "inactive"} onValueChange={v => setActive(v === "active")}><SelectTrigger id="alert-active"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select></div>}
        <div className="flex flex-wrap justify-end gap-2">
          {editing && <Button variant="ghost" disabled={busy} onClick={reset}>Cancel editing</Button>}
          <Button variant="outline" disabled={busy || !message.trim()} onClick={() => setPreview({ title: title.trim(), message: message.trim(), audience: targetName, draft: true })}><Eye className="h-4 w-4 mr-2" />Preview Alert</Button>
          <Button onClick={handleSave} disabled={busy || !message.trim()}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}{editing ? "Save changes" : "Send Alert"}</Button>
        </div>
        <div className="pt-4 border-t border-border">
          <p className="text-sm font-semibold mb-2">Recent alerts</p>
          {isLoading && <p className="text-sm">Loading alerts…</p>}
          {recentError && <p role="alert" className="text-sm text-destructive">Unable to load alerts. Please reload.</p>}
          {!isLoading && !recentError && !recent.length && <p className="text-sm text-muted-foreground">No alerts yet.</p>}
          <div className="space-y-2">{recent.map(a => {
            const expired = a.expires_at && new Date(a.expires_at) <= new Date();
            return <div key={a.id} className="flex flex-col gap-3 p-3 rounded-lg border border-border bg-muted/30">
              <div className="min-w-0"><div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-sm break-words">{a.title || a.message.slice(0, 60)}</span>
                <Badge variant={a.active && !expired ? "default" : "secondary"}>{expired ? "Expired" : a.active ? "Active" : "Inactive"}</Badge>
                <Badge variant="outline">{a.tenant_id ? a.tenants?.name || "Church" : "All tenants"}</Badge>
                {a.expires_at && <span className="text-xs text-muted-foreground">expires {new Date(a.expires_at).toLocaleString()}</span>}
              </div><p className="text-xs text-muted-foreground mt-1 line-clamp-2 break-words">{a.message}</p></div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setPreview({ ...a, audience: a.tenant_id ? a.tenants?.name || "Church" : "All tenants" })}><Eye className="h-4 w-4 mr-1" />Preview</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => beginEdit(a)}><Pencil className="h-4 w-4 mr-1" />Edit</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => toggleActive(a)}>{a.active ? "Deactivate" : "Activate"}</Button>
                <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => handleDelete(a)}><Trash2 className="h-4 w-4 mr-1" />Delete</Button>
              </div>
            </div>;
          })}</div>
        </div>
        <Dialog open={Boolean(preview)} onOpenChange={open => !open && setPreview(null)}>
          <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
            <TenantDialogHeader>On-Screen Alert Preview</TenantDialogHeader>
            <DialogDescription>{preview?.draft ? "Local preview only. Nothing has been sent or saved." : "Preview only. This does not reactivate or broadcast the alert."}</DialogDescription>
            <p className="text-sm break-words">To: {preview?.audience}</p>
            {preview && <AlertCard alert={preview} onDismiss={() => setPreview(null)} />}
            <DialogFooter><Button variant="outline" onClick={() => setPreview(null)}>{preview?.draft ? "Back to editing" : "Close preview"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
