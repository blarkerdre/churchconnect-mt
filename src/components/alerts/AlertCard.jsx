import { Megaphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// The same card is used by the live overlay and local previews.
export default function AlertCard({ alert, onDismiss }) {
  return (
    <div className="relative rounded-2xl border border-primary/30 bg-background/70 backdrop-blur-xl shadow-elegant p-4 pr-10">
      <button type="button" onClick={onDismiss} className="absolute top-2 right-2 p-1 rounded-full hover:bg-muted/60 text-muted-foreground" aria-label="Dismiss"><X className="h-4 w-4" /></button>
      <div className="flex items-start gap-3">
        <div className="shrink-0 h-9 w-9 rounded-full bg-primary/15 text-primary flex items-center justify-center"><Megaphone className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1">
          {alert.title && <p className="font-semibold text-foreground leading-tight whitespace-pre-wrap break-words">{alert.title}</p>}
          <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words mt-0.5">{alert.message}</p>
        </div>
      </div>
      <div className="mt-3 flex justify-end"><Button type="button" size="sm" variant="outline" onClick={onDismiss}>Dismiss</Button></div>
    </div>
  );
}
