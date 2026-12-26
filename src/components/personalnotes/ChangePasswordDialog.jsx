import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const EMPTY = { current: "", next: "", again: "" };

export default function ChangePasswordDialog({ open, onOpenChange }) {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!open) { setForm(EMPTY); setShow(false); setSaving(false); setProblem(""); }
  }, [open]);

  const update = (key, value) => setForm((p) => ({ ...p, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setProblem("");
    if (form.next.length < 8) return setProblem("Your new password needs at least 8 characters.");
    if (form.next !== form.again) return setProblem("The two new passwords don't match.");
    if (form.next === form.current) return setProblem("Choose a password different from your current one.");
    if (!user?.email) return setProblem("Please sign in again.");
    setSaving(true);
    try {
      const { error: wrong } = await supabase.auth.signInWithPassword({ email: user.email, password: form.current });
      if (wrong) { setProblem("Your current password is not correct."); return; }
      const { error } = await supabase.auth.updateUser({ password: form.next });
      if (error) { setProblem(error.message || "We couldn't change your password. Please try again."); return; }
      toast.success("Your password has been changed.");
      onOpenChange(false);
    } catch (err) {
      setProblem(err.message || "We couldn't change your password. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const type = show ? "text" : "password";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">Change password</DialogTitle>
          <DialogDescription>Enter your current password, then choose a new one.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cp-current">Current password</Label>
            <Input id="cp-current" type={type} value={form.current} onChange={(e) => update("current", e.target.value)} required autoComplete="current-password" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cp-next">New password</Label>
            <Input id="cp-next" type={type} value={form.next} onChange={(e) => update("next", e.target.value)} required minLength={8} autoComplete="new-password" />
            <p className="text-xs text-muted-foreground">At least 8 characters.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cp-again">Repeat new password</Label>
            <Input id="cp-again" type={type} value={form.again} onChange={(e) => update("again", e.target.value)} required minLength={8} autoComplete="new-password" />
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4 rounded border-input" />
            Show passwords
          </label>
          {problem && <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Change password"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
