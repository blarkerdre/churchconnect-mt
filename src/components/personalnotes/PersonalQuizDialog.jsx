import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, XCircle, Loader2, Trophy, Flame, RotateCcw } from "lucide-react";
import { generatePracticeQuiz, gradePersonalQuiz, serverQuizResult } from "@/lib/personal-trivia";

function quizProblem(err) {
  const msg = String(err?.message || err);
  if (msg.includes("ALREADY_PLAYED")) return "You have already completed today's daily quiz.";
  if (msg.includes("PLAN_REQUIRED")) return "An active personal plan or free trial is needed for today's quiz.";
  if (msg.includes("QUIZ_EXPIRED")) return "A new day has started. Please open today's quiz again.";
  return null;
}

export default function PersonalQuizDialog({ open, mode, onOpenChange }) {
  const queryClient = useQueryClient();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [startedAt, setStartedAt] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [quizDate, setQuizDate] = useState(null);

  const loadRound = async (roundMode) => {
    setLoading(true);
    setIndex(0);
    setAnswers({});
    setResult(null);
    setStartedAt(Date.now());
    try {
      let list;
      if (roundMode === "daily") {
        // Today's questions come from the server, which keeps the answers
        // until the quiz is handed in and then marks it.
        const { data, error } = await supabase.rpc("start_personal_trivia");
        if (error) throw error;
        setQuizDate(data?.quiz_date || null);
        list = Array.isArray(data?.questions) ? data.questions : [];
      } else {
        list = await generatePracticeQuiz();
      }
      setQuestions(list);
    } catch (err) {
      toast.error(quizProblem(err) || "Could not load quiz questions. Please try again.");
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && mode) loadRound(mode);
  }, [open, mode]);

  const total = questions.length;
  const current = questions[index];
  const answeredCount = Object.keys(answers).length;

  const submit = async () => {
    if (mode !== "daily") {
      setResult({ ...gradePersonalQuiz(questions, answers), saved: false });
      return;
    }
    setSubmitting(true);
    try {
      const duration = Math.round((Date.now() - startedAt) / 1000);
      const { data, error } = await supabase.rpc("submit_personal_trivia", {
        _quiz_date: quizDate,
        _answers: questions.map((_, idx) => answers[idx] ?? null),
        _duration_seconds: duration,
      });
      if (error) throw error;
      setResult(serverQuizResult(data));
      queryClient.invalidateQueries({ queryKey: ["personal-trivia-streak"] });
      queryClient.invalidateQueries({ queryKey: ["personal-trivia-attempts"] });
    } catch (err) {
      toast.error(quizProblem(err) || "Could not save your quiz score. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "daily" ? "Today's Bible Trivia" : "Practice Bible Trivia";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="pn-dialog w-[calc(100vw-1.5rem)] sm:w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading questions...
          </div>
        ) : !total ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No questions available right now.</p>
        ) : result ? (
          <div className="space-y-4">
            <Card className="border-primary/40">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Trophy className="h-5 w-5 text-primary" /> {result.correctCount} / {result.totalCount} correct
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 text-sm">
                <Badge variant="secondary">{result.score} points</Badge>
                {result.perfectBonus > 0 && <Badge variant="outline">+{result.perfectBonus} perfect score</Badge>}
                {result.saved ? (
                  <Badge variant="outline" className="flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5" /> {result.currentStreak} day streak
                  </Badge>
                ) : (
                  <Badge variant="outline">Practice round (not saved)</Badge>
                )}
              </CardContent>
            </Card>

            <div className="space-y-3">
              {questions.map((q, qIdx) => {
                const r = result.results[qIdx];
                return (
                  <Card key={qIdx}>
                    <CardContent className="pt-4 space-y-2">
                      <p className="text-sm whitespace-pre-line font-medium">{q.prompt}</p>
                      <div className="space-y-1">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === r.correctIndex;
                          const isChosen = optIdx === r.selectedIndex;
                          return (
                            <div
                              key={optIdx}
                              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${
                                isCorrect
                                  ? "border-primary bg-primary/10"
                                  : isChosen
                                    ? "border-destructive bg-destructive/10"
                                    : "border-border"
                              }`}
                            >
                              {isCorrect ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
                              ) : isChosen ? (
                                <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
                              ) : (
                                <span className="h-4 w-4 shrink-0" />
                              )}
                              <span className="min-w-0 break-words">{opt}</span>
                            </div>
                          );
                        })}
                      </div>
                      {r.explanation && <p className="text-xs text-muted-foreground">{r.explanation}</p>}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {mode === "practice" && (
                <Button variant="outline" className="w-full sm:w-auto" onClick={() => loadRound("practice")}>
                  <RotateCcw className="h-4 w-4 mr-1.5" /> Play another round
                </Button>
              )}
              <Button className="flex-1" onClick={() => onOpenChange(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Question {index + 1} of {total}</span>
                <span>{answeredCount} answered</span>
              </div>
              <Progress value={((index + 1) / total) * 100} />
            </div>

            <Card>
              <CardContent className="pt-5 space-y-3">
                <p className="text-sm sm:text-base whitespace-pre-line font-medium">{current.prompt}</p>
                <div className="space-y-2">
                  {current.options.map((opt, optIdx) => (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [index]: optIdx }))}
                      className={`w-full text-left rounded-md border px-3 py-2.5 text-sm transition-colors ${
                        answers[index] === optIdx ? "border-primary bg-primary/10" : "border-border hover:bg-muted"
                      }`}
                    >
                      <span className="break-words">{opt}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button variant="outline" className="sm:w-auto w-full" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
                Back
              </Button>
              {index < total - 1 ? (
                <Button className="flex-1" onClick={() => setIndex((i) => i + 1)}>Next</Button>
              ) : (
                <Button className="flex-1" onClick={submit} disabled={submitting || answeredCount === 0}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Submit answers
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}