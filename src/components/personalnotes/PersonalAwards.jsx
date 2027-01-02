import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Award, BookOpen, Lock, Medal, Trophy, Users } from "lucide-react";
import ShareLinkDialog from "@/components/shared/ShareLinkDialog";
import { useConfirm } from "@/components/shared/ConfirmProvider";
import { milestoneShare } from "@/lib/growth-share";
import { READING_POINTS_PER_DAY, nicknameProblem, readingError, streakBadges, topBadge } from "@/lib/reading-plans";

function BadgeRow({ kind, title, icon: Icon, longest }) {
  const badges = streakBadges(longest);
  const top = topBadge(longest);
  return (
    <div className="space-y-2" data-testid={`badges-${kind}`}>
      <p className="flex items-center gap-1.5 text-sm font-medium"><Icon className="h-4 w-4 text-primary" /> {title}</p>
      <ul className="grid grid-cols-3 gap-2">
        {badges.map((b) => (
          <li
            key={b.days}
            className={`flex flex-col items-center rounded-xl border px-2 py-5 text-center ${b.earned ? "border-accent/60 bg-accent/10" : "border-border/70 bg-secondary/40 text-muted-foreground"}`}
            aria-label={`${b.days}-day ${title} badge, ${b.earned ? "earned" : "not earned yet"}`}
          >
            <span className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full ${b.earned ? "bg-accent/20 text-primary" : "bg-muted text-muted-foreground"}`}>
              {b.earned ? <Award className="h-6 w-6" aria-hidden="true" /> : <Medal className="h-6 w-6 opacity-50" aria-hidden="true" />}
            </span>
            <span className="mt-1 text-lg font-bold leading-none">{b.days}</span>
            <span className="text-xs">days</span>
            <span className="mt-2 text-xs font-medium">{b.earned ? "Earned" : "Keep growing"}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Best run so far: {longest || 0} {longest === 1 ? "day" : "days"} in a row.</p>
        {top > 0 && <ShareLinkDialog label={`Share ${top}-day badge`} size="sm" payload={milestoneShare(kind, top)} />}
      </div>
    </div>
  );
}

export default function PersonalAwards({ readOnly = false }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [period, setPeriod] = useState("week");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);

  const reading = useQuery({
    queryKey: ["personal-reading-summary", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("personal_reading_summary");
      if (error) throw error;
      return data || {};
    },
  });
  const trivia = useQuery({
    queryKey: ["personal-trivia-streak", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("personal_trivia_streaks")
        .select("current_streak, longest_streak, total_points, quizzes_completed, last_played_date")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const nickname = useQuery({
    queryKey: ["personal-scoreboard-name", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_scoreboard_nickname");
      if (error) throw error;
      return data || null;
    },
  });
  const joined = !!nickname.data;
  // A platform admin can take an unsuitable nickname off the scoreboard; tell the person why they are no longer on it.
  const removed = useQuery({
    queryKey: ["personal-scoreboard-removed", user?.id],
    enabled: !!user?.id && nickname.isSuccess && !joined,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_removed_scoreboard_nickname");
      if (error) throw error;
      return data || null;
    },
  });
  const board = useQuery({
    queryKey: ["personal-scoreboard", user?.id, period],
    enabled: !!user?.id && joined,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("personal_scoreboard", { _period: period });
      if (error) throw error;
      return data || [];
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["personal-scoreboard-name"] });
    queryClient.invalidateQueries({ queryKey: ["personal-scoreboard"] });
    queryClient.invalidateQueries({ queryKey: ["personal-scoreboard-removed"] });
  };
  const join = useMutation({
    mutationFn: async (value) => {
      const { data, error } = await supabase.rpc("join_personal_scoreboard", { _nickname: value });
      if (error) throw error;
      return data;
    },
    onSuccess: (saved) => {
      toast.success(`You're on the scoreboard as ${saved}.`);
      setEditing(false);
      setName("");
      refresh();
    },
    onError: (error) => toast.error(readingError(error)),
  });
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("leave_personal_scoreboard");
      if (error) throw error;
    },
    onSuccess: () => { toast.success("You've left the scoreboard."); refresh(); },
    onError: (error) => toast.error(readingError(error)),
  });

  const problem = name ? nicknameProblem(name) : "";
  const submit = (e) => {
    e.preventDefault();
    const issue = nicknameProblem(name);
    if (issue) { toast.error(issue); return; }
    join.mutate(name);
  };
  const handleLeave = async () => {
    const ok = await confirm({
      title: "Leave the scoreboard?",
      description: "Your nickname is removed and others stop seeing your points. Your streaks, badges and points stay saved, and you can join again later.",
      confirmLabel: "Leave scoreboard",
    });
    if (ok) leave.mutate();
  };

  const nameForm = (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor="scoreboard-nickname">Nickname</Label>
      <div className="flex flex-wrap gap-2">
        <Input id="scoreboard-nickname" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="For example Grace77" className="w-full sm:w-64" autoComplete="off" aria-describedby="scoreboard-nickname-help" />
        <Button type="submit" disabled={join.isPending || !name.trim()}>{joined ? "Save nickname" : "Join scoreboard"}</Button>
        {editing && <Button type="button" variant="ghost" onClick={() => { setEditing(false); setName(""); }}>Cancel</Button>}
      </div>
      <p id="scoreboard-nickname-help" className="text-xs text-muted-foreground" role={problem ? "alert" : undefined}>
        {problem || "3 to 20 letters, numbers, spaces, hyphens or underscores. Do not use your real name or email."}
      </p>
    </form>
  );

  return (
    <div className="pn-tab-content space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-primary sm:text-3xl">Badges & Scoreboard</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">Badges mark your longest runs of days in a row. The scoreboard is optional and shows nicknames only.</p>
      </div>

      <Card className="pn-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 font-display text-xl text-primary"><Medal className="h-4 w-4 text-primary" /> Streak badges</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <BadgeRow kind="reading" title="Bible reading" icon={BookOpen} longest={reading.data?.longest_streak || 0} />
          <BadgeRow kind="trivia" title="Bible Trivia" icon={Trophy} longest={trivia.data?.longest_streak || 0} />
        </CardContent>
      </Card>

      <Card className="pn-card pn-scoreboard">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 font-display text-xl text-primary"><Users className="h-4 w-4 text-primary" /> Scoreboard</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {nickname.isLoading ? (
            <p className="text-sm leading-relaxed text-muted-foreground">Loading the scoreboard...</p>
          ) : nickname.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm leading-relaxed text-muted-foreground">The scoreboard could not be loaded. It needs an internet connection.</p>
              <Button size="sm" variant="outline" onClick={() => nickname.refetch()}>Try again</Button>
            </div>
          ) : !joined ? (
            <>
              {removed.data && (
                <p role="status" className="rounded-lg border border-border bg-muted p-3 text-sm">
                  Your nickname <span className="font-semibold">{removed.data}</span> was removed by an administrator, so you are no longer on the scoreboard. Your streaks, badges and points are still saved. You can join again with a different nickname.
                </p>
              )}
              <p className="font-display text-lg text-primary">A little encouragement, together</p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                You are not on the scoreboard. If you join, other people on it see only the nickname you choose and your points - never your name, email, notes or what you read. You can leave at any time.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Points come from your daily Bible Trivia quiz, plus {READING_POINTS_PER_DAY} for each day you tick off a reading.
              </p>
              {readOnly ? (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Lock className="h-4 w-4 shrink-0" /> Subscribe above to join the scoreboard.</p>
              ) : nameForm}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="Scoreboard period">
                  {[["week", "This week"], ["all", "All time"]].map(([value, label]) => (
                    <Button key={value} size="sm" variant={period === value ? "default" : "ghost"} aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</Button>
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">You appear as <span className="font-semibold text-foreground">{nickname.data}</span></p>
              </div>
              {board.isLoading ? (
                <p className="text-sm leading-relaxed text-muted-foreground">Loading scores...</p>
              ) : board.isError ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm leading-relaxed text-muted-foreground">Scores could not be loaded.</p>
                  <Button size="sm" variant="outline" onClick={() => board.refetch()}>Try again</Button>
                </div>
              ) : (
                <ol className="divide-y divide-border rounded-lg border border-border" aria-label="Scoreboard">
                  {board.data.map((row) => (
                    <li key={`${row.place}-${row.nickname}`} className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${row.is_me ? "bg-accent/10" : ""}`}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-7 shrink-0 text-right font-semibold tabular-nums">{row.place}</span>
                        <span className="truncate font-medium">{row.nickname}</span>
                        {row.is_me && <Badge variant="secondary">You</Badge>}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{row.points} pts</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-xs text-muted-foreground">
                The week starts on Monday. Points come from your daily Bible Trivia quiz, plus {READING_POINTS_PER_DAY} for each day you tick off a reading.
              </p>
              {editing ? nameForm : (
                <div className="flex flex-wrap gap-2">
                  {!readOnly && <Button size="sm" variant="outline" onClick={() => { setName(nickname.data); setEditing(true); }}>Change nickname</Button>}
                  <Button size="sm" variant="ghost" onClick={handleLeave} disabled={leave.isPending}>Leave scoreboard</Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
