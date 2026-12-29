import { useState } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/audit";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { MoreVertical, RefreshCw, Search, ShieldCheck, Trash2, XCircle, Undo2 } from "lucide-react";

const PAGE_SIZE = 25;

const STATES = [
  { value: "all", label: "Everyone" },
  { value: "trial", label: "Free trial" },
  { value: "active", label: "Active" },
  { value: "payment_problem", label: "Payment problem" },
  { value: "ended", label: "Ended" },
  { value: "none", label: "No plan yet" },
  { value: "granted", label: "Access granted by admin" },
  { value: "blocked", label: "Blocked by admin" },
];

const STATE_BADGE = {
  trial: { label: "Free trial", variant: "secondary" },
  active: { label: "Active", variant: "default" },
  payment_problem: { label: "Payment problem", variant: "destructive" },
  ended: { label: "Ended", variant: "outline" },
  none: { label: "No plan yet", variant: "outline" },
};

const OVERRIDE_BADGE = {
  grant: { label: "Access granted by admin", variant: "secondary" },
  block: { label: "Blocked by admin", variant: "destructive" },
};

async function manage(action, userId, extra = {}) {
  const { data, error } = await supabase.functions.invoke("admin-personal-notes", { body: { action, user_id: userId, ...extra } });
  if (error) {
    let message = "Something went wrong. Please try again.";
    try {
      const body = await error.context.json();
      if (body?.error) message = body.error;
    } catch { /* keep the general message */ }
    throw new Error(message);
  }
  return data;
}

// Platform admins see and manage everyone using Personal Sermon Notes.
export default function PersonalNotesUsersCard() {
  const confirmDelete = useConfirmDelete();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("all");
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState(null);
  // The person whose access is being overridden, and the form for it.
  const [overrideFor, setOverrideFor] = useState(null);
  const [overrideForm, setOverrideForm] = useState({ mode: "grant", expiresOn: "", reason: "" });
  const [savingOverride, setSavingOverride] = useState(false);

  const { data: rows = [], isLoading, isError, isFetching } = useQuery({
    queryKey: ["personal-notes-users", search, state, page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_personal_notes_users", {
        _search: search || null, _state: state, _limit: PAGE_SIZE, _offset: page * PAGE_SIZE,
      });
      if (error) throw error;
      return data || [];
    },
    placeholderData: keepPreviousData,
  });

  const total = Number(rows[0]?.total_count || 0);
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  const reload = () => queryClient.invalidateQueries({ queryKey: ["personal-notes-users"] });

  const submitSearch = (e) => {
    e.preventDefault();
    setPage(0);
    setSearch(draft.trim());
  };

  const run = async (action, u, done) => {
    setBusyId(u.user_id);
    try {
      await manage(action, u.user_id);
      await logAudit(`personal_notes_${action}`, "personal_note_subscriptions", u.user_id, { target_email: u.email });
      toast.success(done);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const openOverride = (u) => {
    setOverrideForm({
      mode: u.override_mode || "grant",
      expiresOn: u.override_until ? u.override_until.slice(0, 10) : "",
      reason: u.override_reason || "",
    });
    setOverrideFor(u);
  };

  const saveOverride = async (mode) => {
    const u = overrideFor;
    setSavingOverride(true);
    try {
      await manage("override", u.user_id, mode === "clear"
        ? { mode }
        : { mode, expires_on: overrideForm.expiresOn || null, reason: overrideForm.reason.trim() || null });
      await logAudit(`personal_notes_override_${mode}`, "personal_note_overrides", u.user_id, {
        target_email: u.email,
        ...(mode === "clear" ? {} : { until: overrideForm.expiresOn || "no end date", reason: overrideForm.reason.trim() || null }),
      });
      toast.success(mode === "grant" ? "Access granted." : mode === "block" ? "Access blocked." : "Override removed. Their normal plan applies again.");
      setOverrideFor(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingOverride(false);
    }
  };

  const endPlan = async (u) => {
    const ok = await confirmDelete({
      title: "End personal plan",
      description: `${u.email} keeps their plan until the date already paid for, then it stops. They will not be charged again.`,
      confirmLabel: "End plan",
    });
    if (ok) run("cancel", u, "The plan will end on the paid-up date.");
  };

  const removeAccount = async (u) => {
    const ok = await confirmDelete({
      title: "Delete account",
      itemName: u.email,
      highImpact: true,
      impacts: [
        "Any running personal plan is stopped straight away.",
        `Their ${u.note_count} sermon note${Number(u.note_count) === 1 ? "" : "s"} and folders are permanently deleted.`,
        "They will no longer be able to sign in.",
      ],
      confirmLabel: "Delete account",
    });
    if (ok) run("delete", u, "Account deleted.");
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Personal Sermon Notes users</CardTitle>
        <CardDescription>
          People using Sermon Notes without a church, and anyone who has had a personal plan. You can see their plan, but not their notes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <form onSubmit={submitSearch} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search by name or email"
                placeholder="Search by name or email"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="pl-8"
                maxLength={100}
              />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <Select value={state} onValueChange={(v) => { setState(v); setPage(0); }}>
            <SelectTrigger className="w-full sm:w-[190px]" aria-label="Filter by plan"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Renews / ends</TableHead>
                <TableHead>Church</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Manage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={7} className="py-6 text-center text-muted-foreground">Loading...</TableCell></TableRow>
              )}
              {isError && (
                <TableRow><TableCell colSpan={7} className="py-6 text-center text-destructive">Could not load Personal Sermon Notes users.</TableCell></TableRow>
              )}
              {!isLoading && !isError && rows.length === 0 && (
                <TableRow><TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                  {search || state !== "all" ? "Nobody matches your search." : "Nobody has signed up for Personal Sermon Notes yet."}
                </TableCell></TableRow>
              )}
              {!isError && rows.map((u) => {
                const badge = STATE_BADGE[u.plan_state] || STATE_BADGE.none;
                const running = ["trial", "active", "payment_problem"].includes(u.plan_state);
                const inChurch = (u.church_names || []).length > 0;
                return (
                  <TableRow key={u.user_id}>
                    <TableCell>
                      <p className="font-medium">{u.full_name || "-"}</p>
                      <p className="text-sm text-muted-foreground">{u.email}</p>
                      {!u.email_confirmed && <Badge variant="outline" className="mt-1 text-xs">Email not confirmed</Badge>}
                    </TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      {u.cancel_at_period_end && running && <p className="mt-1 text-xs text-muted-foreground">Set to end</p>}
                      {OVERRIDE_BADGE[u.override_mode] && (
                        <div className="mt-1">
                          <Badge variant={OVERRIDE_BADGE[u.override_mode].variant}>{OVERRIDE_BADGE[u.override_mode].label}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {u.override_until ? `Until ${format(new Date(u.override_until), "PP")}` : "No end date"}
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {u.current_period_end ? format(new Date(u.current_period_end), "PP") : "-"}
                    </TableCell>
                    <TableCell className="text-sm">{inChurch ? u.church_names.join(", ") : "None"}</TableCell>
                    <TableCell className="text-sm">{u.note_count}</TableCell>
                    <TableCell className="text-sm">{format(new Date(u.signed_up_at), "PP")}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Manage ${u.email}`} disabled={busyId === u.user_id}>
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem disabled={!u.has_billing_account} onClick={() => run("refresh", u, "Plan checked and up to date.")}>
                            <RefreshCw className="mr-2 h-3.5 w-3.5" /> Check plan again
                          </DropdownMenuItem>
                          {running && u.has_billing_account && !u.cancel_at_period_end && (
                            <DropdownMenuItem onClick={() => endPlan(u)}>
                              <XCircle className="mr-2 h-3.5 w-3.5" /> End plan
                            </DropdownMenuItem>
                          )}
                          {running && u.has_billing_account && u.cancel_at_period_end && (
                            <DropdownMenuItem onClick={() => run("resume", u, "The plan will keep renewing.")}>
                              <Undo2 className="mr-2 h-3.5 w-3.5" /> Keep plan going
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => openOverride(u)}>
                            <ShieldCheck className="mr-2 h-3.5 w-3.5" /> {u.override_mode ? "Change override" : "Override access"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive" disabled={inChurch} onClick={() => removeAccount(u)}>
                            <Trash2 className="mr-2 h-3.5 w-3.5" /> {inChurch ? "In a church - can't delete here" : "Delete account"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{total} {total === 1 ? "person" : "people"}{isFetching && !isLoading ? " - updating..." : ""}</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span>Page {page + 1} of {lastPage + 1}</span>
            <Button size="sm" variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </CardContent>

      <Dialog open={!!overrideFor} onOpenChange={(open) => { if (!open && !savingOverride) setOverrideFor(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Override access</DialogTitle>
            <DialogDescription>
              {overrideFor?.email}. This sits on top of their paid plan and does not change what they are charged.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <RadioGroup
              value={overrideForm.mode}
              onValueChange={(mode) => setOverrideForm((f) => ({ ...f, mode }))}
              aria-label="Override"
              className="space-y-2"
            >
              <div className="flex items-start gap-2">
                <RadioGroupItem value="grant" id="override-grant" className="mt-1" />
                <Label htmlFor="override-grant" className="font-normal">
                  <span className="font-medium">Grant access</span>
                  <span className="block text-sm text-muted-foreground">They can add and edit notes without a paid plan.</span>
                </Label>
              </div>
              <div className="flex items-start gap-2">
                <RadioGroupItem value="block" id="override-block" className="mt-1" />
                <Label htmlFor="override-block" className="font-normal">
                  <span className="font-medium">Block access</span>
                  <span className="block text-sm text-muted-foreground">
                    They can only read and delete their notes, even with a paid plan. A running plan keeps charging until it is ended.
                  </span>
                </Label>
              </div>
            </RadioGroup>
            <div className="space-y-1">
              <Label htmlFor="override-until">Last day (optional)</Label>
              <Input
                id="override-until"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={overrideForm.expiresOn}
                onChange={(e) => setOverrideForm((f) => ({ ...f, expiresOn: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Leave empty to keep it until you remove it.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="override-reason">Note for admins (optional)</Label>
              <Textarea
                id="override-reason"
                rows={2}
                maxLength={300}
                value={overrideForm.reason}
                onChange={(e) => setOverrideForm((f) => ({ ...f, reason: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Only platform admins see this.</p>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {overrideFor?.override_mode ? (
              <Button type="button" variant="outline" disabled={savingOverride} onClick={() => saveOverride("clear")}>
                Remove override
              </Button>
            ) : <span />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="ghost" disabled={savingOverride} onClick={() => setOverrideFor(null)}>Cancel</Button>
              <Button type="button" disabled={savingOverride} onClick={() => saveOverride(overrideForm.mode)}>
                {savingOverride ? "Saving..." : overrideForm.mode === "block" ? "Block access" : "Grant access"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
