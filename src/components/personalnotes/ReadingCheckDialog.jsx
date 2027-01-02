import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BookOpen, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { readingError } from "@/lib/reading-plans";
import { CHECK_TRIES_PER_DAY, checkOutcome } from "@/lib/reading-check-questions";

// Two quick questions about the day's passage. The server sets and marks them;
// the day is ticked only when both are right.
export default function ReadingCheckDialog({ planId, day, open, onOpenChange, onPassed, onReadPassage }) {
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [triesLeft, setTriesLeft] = useState(CHECK_TRIES_PER_DAY);
  const [outcome, setOutcome] = useState(null);
  const [problem, setProblem] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const dayNumber = day?.day;

  const load = async () => {
    setLoading(true);
    setQuestions([]);
    setAnswers({});
    setOutcome(null);
    setProblem("");
    const { data, error } = await supabase.rpc("start_personal_reading_check", { _plan: planId, _day: dayNumber });
    setLoading(false);
    if (error) { setProblem(readingError(error)); return; }
    if (data?.already_read) { onPassed(day); return; }
    setQuestions(Array.isArray(data?.questions) ? data.questions : []);
    setTriesLeft(Number(data?.tries_left) || 0);
  };

  useEffect(() => {
    if (open && dayNumber) load();
  }, [open, planId, dayNumber]);

  const submit = async () => {
    setSubmitting(true);
    const { data, error } = await supabase.rpc("submit_personal_reading_check", {
      _plan: planId,
      _day: dayNumber,
      _answers: questions.map((_, i) => answers[i] ?? null),
    });
    setSubmitting(false);
    if (error) { setProblem(readingError(error)); return; }
    const result = checkOutcome(data);
    if (result.passed) { onPassed(day); return; }
    setOutcome(result);
    setTriesLeft(result.triesLeft);
  };

  const allAnswered = questions.length > 0 && questions.every((_, i) => answers[i] !== undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="pn-dialog flex max-h-[90vh] w-[calc(100vw-1.5rem)] flex-col sm:w-full sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{day ? `Quick check: day ${day.day}` : "Quick check"}</DialogTitle>
          <DialogDescription>
            {day ? `Two questions from ${day.label}. Get both right and the day is ticked off.` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {loading ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading your questions...</p>
          ) : problem ? (
            <p className="rounded-lg border border-border bg-muted p-3 text-sm" role="alert">{problem}</p>
          ) : (
            <>
              {outcome && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm" role="alert">
                  <p className="font-semibold">Not quite - the day is not ticked yet.</p>
                  <p className="text-muted-foreground">
                    {outcome.triesLeft > 0
                      ? `Read the passage again, then try different questions. ${outcome.triesLeft} ${outcome.triesLeft === 1 ? "try" : "tries"} left today.`
                      : `You have used today's ${CHECK_TRIES_PER_DAY} tries for this reading. Read it again and come back tomorrow.`}
                  </p>
                </div>
              )}
              {questions.map((q, qIdx) => (
                <fieldset key={qIdx} className="space-y-3 rounded-xl border border-border bg-card p-4" disabled={!!outcome || submitting}>
                  <legend className="flex items-start gap-2 whitespace-pre-line text-sm font-medium">
                    {outcome && (outcome.marks[qIdx]
                      ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-label="Right" />
                      : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="Wrong" />)}
                    <span>{q.prompt}</span>
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={`Question ${qIdx + 1} choices`}>
                    {(q.options || []).map((opt, optIdx) => {
                      const chosen = answers[qIdx] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          role="radio"
                          aria-checked={chosen}
                          onClick={() => setAnswers((a) => ({ ...a, [qIdx]: optIdx }))}
                          className={`rounded-md border px-3 py-2 text-left text-sm transition-colors disabled:opacity-70 ${chosen ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted"}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
              {!outcome && questions.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {triesLeft} of {CHECK_TRIES_PER_DAY} tries left today for this reading. You can open the passage while you answer.
                </p>
              )}
            </>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onReadPassage(day)}><BookOpen className="mr-1 h-4 w-4" /> Read passage</Button>
          {problem ? (
            <Button onClick={() => onOpenChange(false)}>Close</Button>
          ) : outcome ? (
            outcome.triesLeft > 0
              ? <Button onClick={load} disabled={loading}>Try different questions</Button>
              : <Button onClick={() => onOpenChange(false)}>Close</Button>
          ) : (
            <Button onClick={submit} disabled={!allAnswered || submitting || loading}>
              {submitting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Check my answers
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
