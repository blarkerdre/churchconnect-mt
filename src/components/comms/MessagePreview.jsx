import React, { useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import TenantDialogHeader from "@/components/ui/TenantDialogHeader";

const CHANNEL_NAMES = { email: "Email", sms: "SMS", whatsapp: "WhatsApp", in_app: "In-App", announcement: "Announcement" };

// Local preview only: opening or closing this dialog never sends or saves a message.
export default function MessagePreview({ channel, subject, message, recipientCount, audience, picture, disabled = false }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="w-full" disabled={disabled || !message?.trim()} onClick={() => setOpen(true)}>
        <Eye className="h-4 w-4 mr-2" /> Preview
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
          <TenantDialogHeader>Message Preview</TenantDialogHeader>
          <DialogDescription>Review your draft. Nothing has been sent or published. Final appearance may vary by device and email app.</DialogDescription>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{CHANNEL_NAMES[channel] || channel}</Badge>
            {recipientCount != null && <Badge variant="secondary">{recipientCount} {recipientCount === 1 ? "recipient" : "recipients"}</Badge>}
          </div>
          {audience && <p className="text-sm break-words"><span className="text-muted-foreground">To: </span>{audience}</p>}
          <div className="rounded-xl border bg-muted/30 p-4 space-y-3 min-w-0">
            {subject?.trim() && <h3 className="text-base font-semibold whitespace-pre-wrap break-words">{subject.trim()}</h3>}
            {channel === "sms" && picture?.preview && <img src={picture.preview} alt="Message attachment preview" className="max-h-64 w-full rounded-lg object-contain" />}
            <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{message?.trim()}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Back to editing</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}