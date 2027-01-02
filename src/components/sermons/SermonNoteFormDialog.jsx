import React, { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import SermonRichEditor from "@/components/sermons/SermonRichEditor";
import { Label } from "@/components/ui/label";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { useTenant } from "@/contexts/TenantContext";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Expand, Maximize2, Minimize2, Pencil, ChevronUp, Printer, RotateCcw, Shrink } from "lucide-react";
import { printSermonNote } from "@/lib/sermon-note-print";
import useSermonNoteDraft from "@/hooks/useSermonNoteDraft";
import { isNetworkError } from "@/lib/offline-notes";
import SermonNoteMetaFields, { NONE, NEW } from "@/components/sermons/SermonNoteMetaFields";


export default function SermonNoteFormDialog({ open, onOpenChange, note, folders = [], folderLabels = {}, defaultFolderId = null, onSaved, offlineSave = null, offline = false, personal = false }) {
  const { user } = useAuth();
  const { tenantId } = useTenantQuery();
  const { currentTenant } = useTenant();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [speaker, setSpeaker] = useState("");
  const [category, setCategory] = useState("");
  const [serviceDate, setServiceDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [content, setContent] = useState("");
  const [folderId, setFolderId] = useState(NONE);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [metaExpanded, setMetaExpanded] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);


  useEffect(() => {
    if (open) {
      if (note) {
        setTitle(note.title || "");
        setSpeaker(note.speaker || "");
        setCategory(note.category || "");
        setServiceDate(note.service_date || format(new Date(), "yyyy-MM-dd"));
        setContent(note.content || "");
        setFolderId(note.folder_id || NONE);
      } else {
        setTitle("");
        setSpeaker("");
        setCategory("");
        setServiceDate(format(new Date(), "yyyy-MM-dd"));
        setContent("");
        setFolderId(defaultFolderId || NONE);
      }
      setCreatingFolder(false);
      setNewFolderName("");
    }
  }, [open, note, defaultFolderId]);

  useEffect(() => {
    if (!expanded && !fullscreen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (fullscreen) {
          setFullscreen(false);
        } else if (metaExpanded) {
          setMetaExpanded(false);
        } else {
          setExpanded(false);
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [expanded, fullscreen, metaExpanded]);

  const draftValues = useMemo(
    () => ({ title, speaker, category, serviceDate, content, folderId }),
    [title, speaker, category, serviceDate, content, folderId],
  );

  const { status: draftStatus, savedAt, pendingDraft, flush, clear: clearDraft, dismissPending } =
    useSermonNoteDraft({
      userId: user?.id,
      noteId: note?.id || null,
      note,
      open,
      values: draftValues,
    });

  const restoreDraft = () => {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title || "");
    setSpeaker(pendingDraft.speaker || "");
    setCategory(pendingDraft.category || "");
    setServiceDate(pendingDraft.serviceDate || format(new Date(), "yyyy-MM-dd"));
    setContent(pendingDraft.content || "");
    setFolderId(pendingDraft.folderId || NONE);
    dismissPending();
    toast.success("Draft restored.");
  };

  const closeDialog = (val) => {
    if (!val) {
      flush();
      setExpanded(false);
      setFullscreen(false);
      setMetaExpanded(false);
    }
    onOpenChange(val);
  };

  const folderName = useMemo(
    () => (folderId && folderId !== NONE ? folderLabels[folderId] || folders.find((f) => f.id === folderId)?.name || "" : ""),
    [folderId, folders, folderLabels],
  );

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await printSermonNote(
        {
          title,
          speaker,
          category,
          folderName,
          serviceDate: serviceDate ? format(new Date(serviceDate), "PPP") : "",
          content,
        },
        { logoUrl: currentTenant?.logo_url, churchName: currentTenant?.name },
      );
    } catch (err) {
      toast.error(err.message || "Could not open the print view.");
    } finally {
      setPrinting(false);
    }
  };



  const handleFolderChange = (value) => {
    if (value === NEW) {
      setCreatingFolder(true);
      return;
    }
    setFolderId(value);
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    if (offline) {
      toast.error("New folders need internet. You can save the note now and file it later.");
      return;
    }
    const { data, error } = await supabase
      .from("sermon_note_folders")
      .insert({ name, user_id: user.id, tenant_id: tenantId })
      .select()
      .single();
    if (error) {
      toast.error(error.message?.includes("duplicate") ? "A folder with that name already exists." : "Failed to create folder.");
      return;
    }
    toast.success("Folder created.");
    queryClient.invalidateQueries({ queryKey: ["sermon_note_folders"] });
    setFolderId(data.id);
    setCreatingFolder(false);
    setNewFolderName("");
  };

  const handleSave = async () => {
    const stripped = content.replace(/<[^>]*>/g, "").trim();
    if (!stripped) {
      toast.error("Please write some notes before saving.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim() || null,
        speaker: speaker.trim() || null,
        category: category.trim() || null,
        service_date: serviceDate,
        content: content.trim(),
        folder_id: folderId === NONE ? null : folderId,
        user_id: user.id,
        tenant_id: tenantId,
      };

      const fields = {
        title: payload.title,
        speaker: payload.speaker,
        category: payload.category,
        service_date: payload.service_date,
        content: payload.content,
        folder_id: payload.folder_id,
      };
      const keepOnDevice = async () => {
        await offlineSave(note, fields);
        toast.success("Saved on this device. It will be saved online when you're connected.");
      };

      // No internet, or the note itself is still waiting to be saved online.
      if (offlineSave && (offline || note?._pending)) {
        await keepOnDevice();
      } else if (note) {
        const { error } = await supabase
          .from("sermon_notes")
          .update({
            title: payload.title,
            speaker: payload.speaker,
            category: payload.category,
            service_date: payload.service_date,
            content: payload.content,
            folder_id: payload.folder_id,
          })
          .eq("id", note.id)
          .eq("user_id", user.id);

        if (error && offlineSave && isNetworkError(error)) await keepOnDevice();
        else if (error) throw error;
        else toast.success("Note updated.");
      } else {
        const { error } = await supabase.from("sermon_notes").insert(payload);
        if (error && offlineSave && isNetworkError(error)) await keepOnDevice();
        else if (error) throw error;
        else toast.success("Note saved.");
      }
      clearDraft();
      onSaved?.();
      onOpenChange(false);

    } catch (err) {
      toast.error(err.message || "Failed to save note.");
    } finally {
      setSaving(false);
    }
  };

  const metaFields = (
    <SermonNoteMetaFields
      title={title}
      setTitle={setTitle}
      speaker={speaker}
      setSpeaker={setSpeaker}
      category={category}
      setCategory={setCategory}
      serviceDate={serviceDate}
      setServiceDate={setServiceDate}
      folderId={folderId}
      folders={folders}
      folderLabels={folderLabels}
      onFolderChange={handleFolderChange}
      creatingFolder={creatingFolder}
      newFolderName={newFolderName}
      setNewFolderName={setNewFolderName}
      onCreateFolder={handleCreateFolder}
      onCancelCreateFolder={() => { setCreatingFolder(false); setNewFolderName(""); }}
    />
  );


  return (
    <Dialog open={open} onOpenChange={closeDialog}>
      <DialogContent
        className={cn(
          "flex flex-col",
          personal && !fullscreen && "pn-dialog",
          fullscreen
            ? "fixed !inset-0 !translate-x-0 !translate-y-0 !w-screen !h-screen !max-w-none !max-h-none !overflow-hidden rounded-none p-0 sm:rounded-none"
            : ["w-[calc(100vw-1rem)] p-4 sm:p-6", expanded ? "max-w-6xl h-[92vh]" : "max-w-2xl max-h-[92vh]"]
        )}
        onEscapeKeyDown={(e) => {
          if (fullscreen || expanded) {
            e.preventDefault();
            if (fullscreen) setFullscreen(false);
            else if (metaExpanded) setMetaExpanded(false);
            else setExpanded(false);
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{note ? "Edit Note" : "New Sermon Note"}</DialogTitle>
        </DialogHeader>
        <div className={cn(
          "space-y-4 flex-1 min-h-0 pr-1",
          fullscreen || expanded ? "flex flex-col overflow-hidden" : "overflow-y-auto",
          fullscreen && "p-4 sm:p-6"
        )}>
          {pendingDraft && (
            <div className="shrink-0 rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs text-amber-900 dark:text-amber-200">
                Unsaved draft from {pendingDraft.updatedAt ? format(new Date(pendingDraft.updatedAt), "PPp") : "an earlier session"} found.
              </p>
              <div className="flex gap-2 shrink-0">
                <Button type="button" size="sm" variant="outline" className="h-7 px-2 gap-1" onClick={restoreDraft}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="text-xs">Restore draft</span>
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={dismissPending}>
                  <span className="text-xs">Discard</span>
                </Button>
              </div>
            </div>
          )}
          {!expanded && !fullscreen && metaFields}
          {(expanded || fullscreen) && !metaExpanded && (

            <div className="shrink-0 rounded-md border border-border bg-muted/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{title || "Untitled note"}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {[speaker, serviceDate, category].filter(Boolean).join(" · ") || "No details"}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMetaExpanded(true)}
                className="h-7 px-2 gap-1 shrink-0"
                title="Edit note details"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span className="text-xs">Edit details</span>
              </Button>
            </div>
          )}
          {(expanded || fullscreen) && metaExpanded && (
            <div className="shrink-0 space-y-4">
              {metaFields}
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setMetaExpanded(false)}
                  className="h-7 px-2 gap-1"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span className="text-xs">Hide details</span>
                </Button>
              </div>
            </div>
          )}
          <div className={cn("flex flex-col", (expanded || fullscreen) && "flex-1 min-h-0")}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <Label>Notes *</Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handlePrint}
                  disabled={printing}
                  className="h-7 px-2 gap-1"
                  title="Print or save as PDF"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span className="text-xs hidden sm:inline">{printing ? "Preparing…" : "Print / PDF"}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setExpanded((v) => !v)}
                  className="h-7 px-2 gap-1"
                  title={expanded ? "Collapse notes editor" : "Expand notes editor"}
                >
                  {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  <span className="text-xs hidden sm:inline">{expanded ? "Collapse" : "Expand"}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setFullscreen((v) => !v)}
                  className="h-7 px-2 gap-1"
                  title={fullscreen ? "Exit full screen" : "Enter full screen"}
                >
                  {fullscreen ? <Shrink className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />}
                  <span className="text-xs hidden sm:inline">{fullscreen ? "Exit" : "Full screen"}</span>
                </Button>
              </div>
            </div>
            <SermonRichEditor content={content} onChange={setContent} expanded={expanded || fullscreen} fullscreen={fullscreen} />
            <p className="text-[11px] text-muted-foreground mt-1 h-4">
              {draftStatus === "saving" && "Saving…"}
              {draftStatus === "saved" && savedAt && `Draft saved ${format(new Date(savedAt), "HH:mm")}`}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => closeDialog(false)} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
        </DialogFooter>

      </DialogContent>
    </Dialog>
  );
}
