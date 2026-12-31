import { useState } from "react";
import { Share2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function ShareLinkDialog({ label, payload, className = "", variant = "outline", size = "default" }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const share = async (copy = false) => {
    setBusy(true);
    setNotice("");
    try {
      if (!copy && typeof navigator.share === "function") {
        await navigator.share(payload);
        setNotice("Shared.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${payload.text}\n${payload.url}`);
        setNotice("Copied. Paste it into a message to someone you choose.");
      } else {
        setNotice("Select the message below and copy it manually.");
      }
    } catch (error) {
      if (error?.name !== "AbortError") setNotice("Sharing was unavailable. Select the message below and copy it manually.");
    } finally { setBusy(false); }
  };
  return <>
    <Button type="button" variant={variant} size={size} className={className} onClick={() => { setNotice(""); setOpen(true); }}><Share2 aria-hidden="true" className="h-4 w-4" />{label}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>Review your message first. Nothing is sent until you choose to share it.</DialogDescription></DialogHeader>
        <div className="select-text whitespace-pre-wrap break-words rounded-lg border border-border bg-muted p-4 text-sm" tabIndex={0} aria-label="Message to share">{payload.text}{"\n"}{payload.url}</div>
        <p className="text-xs text-muted-foreground">No account details, notes or church records are included.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={busy} onClick={() => share()}><Share2 className="h-4 w-4" />Share message</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => share(true)}><Copy className="h-4 w-4" />Copy message</Button>
        </div>
        <p role="status" className="min-h-5 text-sm text-muted-foreground">{notice}</p>
      </DialogContent>
    </Dialog>
  </>;
}
