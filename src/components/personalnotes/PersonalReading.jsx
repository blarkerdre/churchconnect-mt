import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BookOpen, BookOpenCheck, CalendarCheck, CheckCircle2, Circle, Flame, ListChecks, Lock, Undo2 } from "lucide-react";
import ReadPassageDialog from "./ReadPassageDialog";
import ReadingCheckDialog from "./ReadingCheckDialog";
import { utcDateKey } from "@/lib/personal-trivia";
import { DEFAULT_PLAN_ID, READING_PLANS, getPlan, nextUnreadDay, planDays, readingError } from "@/lib/reading-plans";

export default function PersonalReading({ readOnly = false }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [reading, setReading] = useState(null);
  const [checking, setChecking] = useState(null);
  const todayKey = utcDateKey();

  const choice = useQuery({
    queryKey: ["personal-reading-choice", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("personal_reading_choices").select("plan_id").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return data?.plan_id || null;
    },
  });
  const planId = picked || (getPlan(choice.data) ? choice.data : DEFAULT_PLAN_ID);
  const plan = getPlan(planId);
  const days = useMemo(() => planDays(planId), [planId]);

  const progress = useQuery({
    queryKey: ["personal-reading-days", user?.id, planId],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("personal_reading_days")
        .select("day_number, completed_on")
        .eq("user_id", user.id)
        .eq("plan_id", planId)
        .order("day_number");
      if (error) throw error;
      return data || [];
    },
  });
  const summary = useQuery({
    queryKey: ["personal-reading-summary", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("personal_reading_summary");
      if (error) throw error;
      return data || {};
    },
  });

  const doneOn = useMemo(() => new Map((progress.data || []).map((d) => [d.day_number, String(d.completed_on).slice(0, 10)])), [progress.data]);
  const next = nextUnreadDay(planId, new Set(doneOn.keys()));
  const doneCount = doneOn.size;
  const finished = !progress.isLoading && !progress.isError && !next;
  const readToday = [...doneOn.values()].some((d) => d === todayKey);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["personal-reading-days"] });
    queryClient.invalidateQueries({ queryKey: ["personal-reading-summary"] });
    queryClient.invalidateQueries({ queryKey: ["personal-reading-choice"] });
    queryClient.invalidateQueries({ queryKey: ["personal-scoreboard"] });
  };
  const tick = useMutation({
    mutationFn: async ({ day }) => {
      const { error } = await supabase.rpc("unmark_personal_reading_day", { _plan: planId, _day: day });
      if (error) throw error;
      return { day };
    },
    onSuccess: ({ day }) => {
      toast.success(`Day ${day} unticked.`);
      refresh();
    },
    onError: (error) => toast.error(readingError(error)),
  });
  const choose = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.rpc("choose_personal_reading_plan", { _plan: id });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["personal-reading-choice"] }),
    onError: (error) => toast.error(readingError(error)),
  });
  // A day is ticked only by passing the quick check, which the server marks.
  const startCheck = (day) => { setReading(null); setChecking(day); };
  const passed = (day) => {
    toast.success(`Day ${day.day} marked as read.`);
    setChecking(null);
    refresh();
  };
  const pickPlan = (id) => {
    setPicked(id);
    setShowAll(false);
    if (!readOnly) choose.mutate(id);
  };
  useEffect(() => { setPicked(null); }, [user?.id]);

  const loadFailed = choice.isError || progress.isError;
  const s = summary.data || {};

  return (
    <div className="pn-tab-content space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-primary sm:text-3xl">Reading Plan</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Pick a plan and read a little each day. Two quick questions about the passage tick the day off. Reading on days in a row builds your streak and earns badges.
        </p>
      </div>

      <div className="pn-stats grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="pn-card">
          <CardContent className="px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Flame className="h-3.5 w-3.5" /> Reading streak</div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-primary" data-testid="reading-streak">{s.current_streak || 0}</p>
            <p className="text-xs text-muted-foreground">Best {s.longest_streak || 0}</p>
          </CardContent>
        </Card>
        <Card className="pn-card">
          <CardContent className="px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarCheck className="h-3.5 w-3.5" /> Days read</div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">{s.days_read || 0}</p>
            <p className="text-xs text-muted-foreground">{readToday ? "Read today" : "Not read yet today"}</p>
          </CardContent>
        </Card>
        <Card className="pn-card col-span-2 sm:col-span-1">
          <CardContent className="px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><ListChecks className="h-3.5 w-3.5" /> This plan</div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-primary" data-testid="reading-progress">{doneCount}/{plan.days}</p>
            <Progress value={(doneCount / plan.days) * 100} className="mt-1.5" aria-label={`${doneCount} of ${plan.days} days read`} />
          </CardContent>
        </Card>
      </div>

      <Card className="pn-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 font-display text-xl text-primary"><BookOpen className="h-4 w-4 text-primary" /> Your plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reading-plan">Reading plan</Label>
            <Select value={planId} onValueChange={pickPlan}>
              <SelectTrigger id="reading-plan" className="w-full sm:w-80"><SelectValue /></SelectTrigger>
              <SelectContent>
                {READING_PLANS.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-sm leading-relaxed text-muted-foreground">{plan.description} Your ticks are kept for each plan, so you can switch and come back.</p>
          </div>

          {loadFailed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
              <p className="text-sm leading-relaxed text-muted-foreground">Your reading plan could not be loaded. It needs an internet connection.</p>
              <Button size="sm" variant="outline" onClick={() => { choice.refetch(); progress.refetch(); summary.refetch(); }}>Try again</Button>
            </div>
          ) : progress.isLoading ? (
            <p className="text-sm leading-relaxed text-muted-foreground">Loading your reading...</p>
          ) : finished ? (
            <div className="rounded-lg border border-border bg-muted p-4">
              <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4 text-primary" /> Plan complete</p>
              <p className="text-sm leading-relaxed text-muted-foreground">You have read all {plan.days} days of this plan. Choose another plan above to keep your streak going.</p>
            </div>
          ) : (
            <div className="pn-next-reading rounded-xl border border-primary/15 bg-secondary/60 p-5 sm:p-6" data-testid="next-reading">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next reading - day {next.day} of {plan.days}</p>
              <p className="mt-2 font-display text-2xl font-semibold text-primary sm:text-3xl">{next.label}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Read at your own pace, then answer two quick questions to complete this day.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button className="w-full sm:w-auto" onClick={() => setReading(next)}><BookOpen className="mr-1 h-4 w-4" /> Read passage</Button>
                {readOnly ? (
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Lock className="h-4 w-4 shrink-0" /> Subscribe above to tick off readings. Your progress stays saved.</p>
                ) : (
                  <Button variant="outline" className="w-full sm:w-auto" onClick={() => startCheck(next)}>
                    <BookOpenCheck className="mr-1 h-4 w-4" /> Mark as read
                  </Button>
                )}
              </div>
            </div>
          )}

          {!loadFailed && !progress.isLoading && (
            <div>
              <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
                {showAll ? "Hide all days" : `Show all ${plan.days} days`}
              </Button>
              {showAll && (
                <ul className="mt-2 divide-y divide-border rounded-lg border border-border" aria-label="All days in this plan">
                  {days.map((d) => {
                    const on = doneOn.get(d.day);
                    return (
                      <li key={d.day} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline" onClick={() => setReading(d)}>
                          {on ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                          <span className="min-w-0"><span className="font-medium">Day {d.day}</span> <span className="text-muted-foreground">{d.label}</span></span>
                        </button>
                        {on ? (
                          <span className="flex items-center gap-2">
                            <Badge variant="secondary">Read {format(new Date(`${on}T12:00:00Z`), "d MMM")}</Badge>
                            {on === todayKey && !readOnly && (
                              <Button size="sm" variant="ghost" onClick={() => tick.mutate({ day: d.day, undo: true })} disabled={tick.isPending} aria-label={`Untick day ${d.day}`}>
                                <Undo2 className="h-4 w-4" />
                              </Button>
                            )}
                          </span>
                        ) : !readOnly ? (
                          <Button size="sm" variant="outline" onClick={() => startCheck(d)} aria-label={`Mark day ${d.day} as read`}>
                            Mark as read
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <ReadPassageDialog
        day={reading}
        open={!!reading}
        onOpenChange={(open) => !open && setReading(null)}
        footer={reading && !readOnly && !doneOn.has(reading.day) ? (
          <Button onClick={() => startCheck(reading)}>
            <BookOpenCheck className="mr-1 h-4 w-4" /> Mark as read
          </Button>
        ) : null}
      />
      <ReadingCheckDialog
        planId={planId}
        day={checking}
        open={!!checking}
        onOpenChange={(open) => !open && setChecking(null)}
        onPassed={passed}
        onReadPassage={(day) => { setChecking(null); setReading(day); }}
      />
    </div>
  );
}
