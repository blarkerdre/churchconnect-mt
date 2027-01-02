import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { BOOKS, getKjv } from "@/lib/bible/refs";

// Shows a reading day's chapters from the King James Bible kept with the app.
export default function ReadPassageDialog({ day, open, onOpenChange, footer }) {
  const { data: kjv, isLoading, isError } = useQuery({
    queryKey: ["kjv-text"],
    queryFn: () => getKjv(),
    enabled: open,
    staleTime: Infinity,
    retry: false,
  });
  const chapters = (day?.chapters || []).map((c) => {
    const bookIdx = BOOKS.find((b) => b[0] === c.book)?.[1];
    return { ...c, verses: kjv?.[bookIdx]?.c?.[c.chapter - 1] || [] };
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="pn-dialog flex max-h-[90vh] max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>{day ? `Day ${day.day}: ${day.label}` : "Reading"}</DialogTitle>
          <DialogDescription>King James Version</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1" tabIndex={0} aria-label="Bible passage">
          {isLoading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading the passage...</p>
          ) : isError ? (
            <p className="text-sm text-muted-foreground">The passage could not be loaded just now. You can still read it in your own Bible, then answer the quick check to mark the day as read.</p>
          ) : (
            chapters.map((c) => (
              <section key={`${c.book}-${c.chapter}`} className="space-y-2">
                <h3 className="font-display text-lg font-bold text-primary">{c.book} {c.chapter}</h3>
                {c.verses.map((text, i) => (
                  <p key={i} className="text-base leading-8">
                    <sup className="mr-1 font-semibold text-muted-foreground">{i + 1}</sup>{text}
                  </p>
                ))}
              </section>
            ))
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          {footer}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
