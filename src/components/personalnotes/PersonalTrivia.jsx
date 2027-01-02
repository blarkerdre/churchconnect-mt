import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookOpen, CheckCircle2, Flame, History, Lock, Sparkles, Trophy } from "lucide-react";
import PersonalQuizDialog from "./PersonalQuizDialog";
import { effectiveStreak, utcDateKey } from "@/lib/personal-trivia";
import ShareLinkDialog from "@/components/shared/ShareLinkDialog";
import { triviaShare } from "@/lib/growth-share";

export default function PersonalTrivia({ readOnly = false }) {
  const { user } = useAuth();
  const [quizMode, setQuizMode] = useState(null);
  const todayKey = utcDateKey();

  const { data: streak } = useQuery({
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

  const { data: attempts = [] } = useQuery({
    queryKey: ["personal-trivia-attempts", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("personal_trivia_attempts")
        .select("id, quiz_date, correct_count, total_count, score")
        .eq("user_id", user.id)
        .order("quiz_date", { ascending: false })
        .limit(14);
      if (error) throw error;
      return data || [];
    },
  });

  const todayAttempt = attempts.find((a) => String(a.quiz_date).slice(0, 10) === todayKey);
  const activeStreak = effectiveStreak(streak, todayKey);

  return (
    <div className="pn-tab-content space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-primary sm:text-3xl">Bible Trivia</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Daily scripture quizzes from the King James Bible with personal points, streaks and practice rounds.
        </p>
      </div>

      <div className="pn-stats grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="pn-card">
          <CardContent className="px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Flame className="h-3.5 w-3.5" /> Streak
            </div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">{activeStreak}</p>
            <p className="text-xs text-muted-foreground">Best {streak?.longest_streak || 0}</p>
          </CardContent>
        </Card>
        <Card className="pn-card">
          <CardContent className="px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Trophy className="h-3.5 w-3.5" /> Points
            </div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">{streak?.total_points || 0}</p>
            <p className="text-xs text-muted-foreground">
              {streak?.quizzes_completed || 0} {streak?.quizzes_completed === 1 ? "quiz" : "quizzes"}
            </p>
          </CardContent>
        </Card>
        <Card className="pn-card col-span-2 sm:col-span-1">
          <CardContent className="px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5" /> Today
            </div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">{todayAttempt ? `${todayAttempt.correct_count}/${todayAttempt.total_count}` : "Ready"}</p>
            <p className="text-xs text-muted-foreground">
              {todayAttempt ? `${todayAttempt.score} pts earned` : "5 questions waiting"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="pn-card pn-feature-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 font-display text-xl text-primary">
              <BookOpen className="h-4 w-4 text-primary" /> Today's daily quiz
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Five scripture questions each day. One attempt per day builds your streak and adds to your personal score.
            </p>
            {todayAttempt ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                </Badge>
                <Badge variant="outline">{todayAttempt.correct_count}/{todayAttempt.total_count} correct</Badge>
                <Badge variant="outline">{todayAttempt.score} pts</Badge>
                <ShareLinkDialog label="Share today's result" size="sm" payload={triviaShare(todayAttempt, activeStreak)} />
              </div>
            ) : readOnly ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Lock className="h-4 w-4 shrink-0" /> Subscribe above to play today's daily quiz. Your past scores stay saved.
              </p>
            ) : (
              <Button className="w-full sm:w-auto" onClick={() => setQuizMode("daily")}>
                Play today's quiz
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="pn-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 font-display text-xl text-primary">
              <Sparkles className="h-4 w-4 text-primary" /> Practice mode
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Play unlimited 5-question rounds anytime with instant verse feedback. Practice rounds do not change your streak.
            </p>
            {readOnly ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Lock className="h-4 w-4 shrink-0" /> Subscribe above to play practice rounds.
              </p>
            ) : (
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => setQuizMode("practice")}>
                Start practice round
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="pn-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 font-display text-xl text-primary">
            <History className="h-4 w-4 text-primary" /> Recent daily quizzes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {attempts.length === 0 ? (
            <div className="rounded-xl bg-secondary/60 px-5 py-8 text-center">
              <History className="mx-auto mb-3 h-7 w-7 text-primary/50" aria-hidden="true" />
              <p className="font-display text-lg text-primary">Your story starts with one quiz</p>
              <p className="mt-2 text-sm text-muted-foreground">Finish today's daily quiz and your results will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {attempts.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="font-medium">
                    {format(new Date(`${String(a.quiz_date).slice(0, 10)}T12:00:00Z`), "EEE, d MMM yyyy")}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{a.correct_count}/{a.total_count} correct</Badge>
                    <Badge variant="secondary">{a.score} pts</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <PersonalQuizDialog
        open={!!quizMode}
        mode={quizMode}
        onOpenChange={(open) => !open && setQuizMode(null)}
      />
    </div>
  );
}