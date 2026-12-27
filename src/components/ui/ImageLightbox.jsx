import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Dialog, DialogTrigger, DialogPortal, DialogOverlay, DialogTitle, DialogClose } from "@/components/ui/dialog";

export default function ImageLightbox({ src, alt = "", children }) {
  if (!src) return children;
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogPortal>
        <DialogOverlay className="z-[100] bg-black/50" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-[101] flex w-fit max-w-[92vw] -translate-x-1/2 -translate-y-1/2 items-center justify-center border-0 bg-transparent p-0 shadow-none outline-none"
        >
          <DialogTitle className="sr-only">{alt || "Enlarged photo"}</DialogTitle>
          <img src={src} alt={alt} className="block h-auto w-auto max-w-[92vw] max-h-[80vh] object-contain rounded-lg" />
          <DialogClose className="absolute -top-12 right-0 flex h-10 w-10 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </DialogClose>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
