import React, { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Plus, Share, WifiOff } from "lucide-react";

export default function InstallNotesDialog({ open, onOpenChange, install }) {
  const { canPrompt, isIOS, promptInstall } = install;
  const [busy, setBusy] = useState(false);

  const handleInstall = async () => {
    setBusy(true);
    try {
      const result = await promptInstall();
      if (result?.outcome === "accepted") {
        toast.success("My Sermon Notes is being installed.");
        onOpenChange(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1rem)] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <img src="/notes-icon-192.png" alt="" className="h-8 w-8 rounded-md" />
            Install My Sermon Notes
          </DialogTitle>
          <DialogDescription>
            Add My Sermon Notes to your home screen and open it with one tap, like any other app.
          </DialogDescription>
        </DialogHeader>

        {isIOS ? (
          <ol className="space-y-3 rounded-md bg-muted/50 p-4 text-sm">
            <li className="flex items-start gap-2">
              <span className="font-semibold">1.</span>
              <span>In Safari, tap the <Share className="inline h-4 w-4" /> <strong>Share</strong> button.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-semibold">2.</span>
              <span>Scroll and tap <Plus className="inline h-4 w-4" /> <strong>Add to Home Screen</strong>.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-semibold">3.</span>
              <span>Tap <strong>Add</strong>. The Sermon Notes icon will appear on your home screen.</span>
            </li>
          </ol>
        ) : canPrompt ? (
          <p className="text-sm text-muted-foreground">Tap <strong>Install</strong> below to add it to this device.</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Open your browser's menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            On a computer using Chrome or Edge, look for the install icon in the address bar.
          </p>
        )}

        <p className="flex items-start gap-2 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            After you have opened your notes once with internet, you can read, add and edit them without it.
            Changes are saved online automatically when you are connected again.
          </span>
        </p>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
          {canPrompt && !isIOS && (
            <Button onClick={handleInstall} disabled={busy}>
              <Download className="mr-2 h-4 w-4" /> Install
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
