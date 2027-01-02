import React, { useEffect, useRef, useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTenantQuery } from "@/hooks/useTenantQuery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Plus, Search, Trash2, Edit, FileText, ArrowUpDown, MoreVertical, Folder, Inbox, CheckSquare, X, FolderInput, Church, Printer, Maximize, WifiOff, CloudUpload, RefreshCw } from "lucide-react";
import useOfflineNotes from "@/hooks/useOfflineNotes";
import { applyChanges, isNetworkError, newId, noteFields, offlineKey, withDeviceCopy } from "@/lib/offline-notes";
import { printSermonNote } from "@/lib/sermon-note-print";
import { useTenant } from "@/contexts/TenantContext";

import { format } from "date-fns";
import { toast } from "sonner";
import SermonNoteFormDialog from "@/components/sermons/SermonNoteFormDialog";
import SermonNoteViewer from "@/components/sermons/SermonNoteViewer";
import SermonFolderSidebar from "@/components/sermons/SermonFolderSidebar";
import { cn } from "@/lib/utils";
import ModuleTour from "@/components/tour/ModuleTour";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { sermonFolderLabels } from "@/lib/sermon-folder-labels";

const SORT_OPTIONS = [
  { value: "date_desc", label: "Date (newest)" },
  { value: "date_asc", label: "Date (oldest)" },
  { value: "title_asc", label: "Title A-Z" },
  { value: "speaker_asc", label: "Speaker A-Z" },
];

export default function SermonNotes({ personal = false, readOnly = false }) {
  const confirmDelete = useConfirmDelete();
  const { user } = useAuth();
  const { tenantId } = useTenantQuery();
  const { currentTenant } = useTenant();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("date_desc");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedFolder, setSelectedFolder] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editNote, setEditNote] = useState(null);
  const [viewNote, setViewNote] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Personal notes follow the person: every church they belong to shows the
  // same notes, each badged with the church it was written in.
  // Personal Sermon Notes also keeps a copy on the device, so the notes can be
  // read (and changed) without internet.
  const deviceCopy = (name, load) => (personal ? withDeviceCopy(offlineKey(user.id, name), load) : load());
  const networkMode = personal ? "always" : "online";

  const { data: savedNotes = [], isLoading, isError: notesUnavailable } = useQuery({
    queryKey: ["sermon_notes", user?.id],
    queryFn: () => deviceCopy("notes", async () => {
      const { data, error } = await supabase
        .from("sermon_notes")
        .select("*")
        .eq("user_id", user.id)
        .order("service_date", { ascending: false });
      if (error) throw error;
      return data;
    }),
    enabled: !!user && (personal || !!tenantId),
    networkMode,
  });

  const { online, queue: waiting, syncing, stopped, syncNow, saveChange } = useOfflineNotes({
    userId: user?.id,
    enabled: personal && !!user,
    onSynced: () => queryClient.invalidateQueries({ queryKey: ["sermon_notes"] }),
  });
  const offline = personal && !online;
  const notes = useMemo(
    () => (personal ? applyChanges(savedNotes, waiting, user?.id) : savedNotes),
    [personal, savedNotes, waiting, user?.id],
  );

  // Back online: show the latest from the server.
  const wasOnline = useRef(online);
  useEffect(() => {
    const back = online && !wasOnline.current;
    wasOnline.current = online;
    if (!personal || !back) return;
    queryClient.invalidateQueries({ queryKey: ["sermon_notes"] });
    queryClient.invalidateQueries({ queryKey: ["sermon_note_folders"] });
  }, [personal, online, queryClient]);

  /** Keeps a new or edited note on the device until it can be saved online. */
  const saveOnDevice = async (note, fields) => {
    const merged = { ...noteFields(note), ...fields };
    await saveChange(
      note
        ? { type: "update", id: note.id, fields: merged, base_updated_at: note.updated_at }
        : { type: "create", id: newId(), fields: merged, tenant_id: tenantId || null },
    );
    if (online) syncNow();
  };

  const { data: folders = [] } = useQuery({
    queryKey: ["sermon_note_folders", user?.id],
    queryFn: () => deviceCopy("folders", async () => {
      const { data, error } = await supabase
        .from("sermon_note_folders")
        .select("*")
        .eq("user_id", user.id)
        .order("name", { ascending: true });
      if (error) throw error;
      return data;
    }),
    enabled: !!user && (personal || !!tenantId),
    networkMode,
  });

  const { data: memberships = [] } = useQuery({
    queryKey: ["sermon_notes_tenants", user?.id],
    queryFn: () => deviceCopy("churches", async () => {
      const { data, error } = await supabase
        .from("tenant_memberships")
        .select("tenant_id, tenants(name)")
        .eq("user_id", user.id);
      if (error) throw error;
      return data || [];
    }),
    enabled: !!user && (personal || !!tenantId),
    networkMode,
  });

  const tenantNames = useMemo(() => {
    const m = {};
    memberships.forEach((t) => { if (t.tenant_id) m[t.tenant_id] = t.tenants?.name || null; });
    return m;
  }, [memberships]);

  const showOrigin = memberships.length > 1;

  const folderMap = useMemo(() => {
    const m = {};
    folders.forEach((f) => { m[f.id] = f; });
    return m;
  }, [folders]);

  // Folders are unique per church, so the same name can exist in two churches.
  // When it does, show which church the folder belongs to.
  const folderLabels = useMemo(
    () => sermonFolderLabels(folders, tenantNames),
    [folders, tenantNames],
  );


  const categories = useMemo(() => {
    const cats = new Set();
    notes.forEach((n) => n.category && cats.add(n.category));
    return Array.from(cats).sort();
  }, [notes]);

  const processed = useMemo(() => {
    let list = notes;

    if (selectedFolder === "uncategorised") {
      list = list.filter((n) => !n.folder_id);
    } else if (selectedFolder !== "all") {
      list = list.filter((n) => n.folder_id === selectedFolder);
    }

    if (categoryFilter !== "all") {
      list = list.filter((n) => n.category === categoryFilter);
    }

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (n) =>
          (n.title && n.title.toLowerCase().includes(q)) ||
          (n.speaker && n.speaker.toLowerCase().includes(q)) ||
          (n.category && n.category.toLowerCase().includes(q)) ||
          (n.content && n.content.toLowerCase().includes(q)) ||
          (n.service_date && n.service_date.includes(q))
      );
    }

    const sorted = [...list];
    switch (sortBy) {
      case "date_asc":
        sorted.sort((a, b) => a.service_date.localeCompare(b.service_date));
        break;
      case "title_asc":
        sorted.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
        break;
      case "speaker_asc":
        sorted.sort((a, b) => (a.speaker || "").localeCompare(b.speaker || ""));
        break;
      default:
        sorted.sort((a, b) => b.service_date.localeCompare(a.service_date));
    }
    return sorted;
  }, [notes, search, sortBy, categoryFilter, selectedFolder]);

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleteId(null);
    if (waiting.some((c) => c.id === deleteId)) {
      toast.error("This note is still waiting to be saved online. Try again once it has been saved.");
      return;
    }
    if (!(await confirmDelete({ title: "Delete note", description: "This sermon note will be permanently deleted." }))) return;
    const { error } = await supabase.from("sermon_notes").delete().eq("id", deleteId).eq("user_id", user.id);
    if (error) {
      toast.error("Failed to delete note.");
    } else {
      toast.success("Note deleted.");
      queryClient.invalidateQueries({ queryKey: ["sermon_notes"] });
    }
    setDeleteId(null);
  };

  const handlePrintNote = async (n) => {
    try {
      await printSermonNote(
        {
          title: n.title,
          speaker: n.speaker,
          category: n.category,
          folderName: n.folder_id ? folderMap[n.folder_id]?.name || "" : "",
          serviceDate: n.service_date ? format(new Date(n.service_date), "PPP") : "",
          content: n.content,
        },
        { logoUrl: currentTenant?.logo_url, churchName: currentTenant?.name },
      );
    } catch (err) {
      toast.error(err.message || "Could not open the print view.");
    }
  };

  const handleMoveToFolder = async (noteId, folderId) => {
    const target = notes.find((n) => n.id === noteId);
    const keepMove = async () => {
      await saveOnDevice(target, { folder_id: folderId });
      toast.success("Moved on this device. It will be saved online when you're connected.");
    };
    if (personal && target && (offline || target._pending)) { await keepMove(); return; }

    const { error } = await supabase
      .from("sermon_notes")
      .update({ folder_id: folderId })
      .eq("id", noteId)
      .eq("user_id", user.id);

    if (error && personal && target && isNetworkError(error)) {
      await keepMove();
    } else if (error) {
      toast.error("Failed to move note.");
    } else {
      toast.success(folderId ? "Note moved." : "Note unfiled.");
      queryClient.invalidateQueries({ queryKey: ["sermon_notes"] });
    }
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["sermon_notes"] });

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const enterSelection = () => {
    setSelectionMode(true);
    setSelectedIds(new Set());
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(processed.map((n) => n.id)));
  };

  const handleBulkMove = async (folderId) => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const { error } = await supabase
      .from("sermon_notes")
      .update({ folder_id: folderId })
      .in("id", ids)
      .eq("user_id", user.id);

    if (error) {
      toast.error("Failed to move notes.");
      return;
    }
    toast.success(`Moved ${ids.length} note${ids.length === 1 ? "" : "s"}${folderId ? "" : " to Unfiled"}.`);
    queryClient.invalidateQueries({ queryKey: ["sermon_notes"] });
    exitSelection();
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) { setBulkDeleteOpen(false); return; }
    setBulkDeleteOpen(false);
    if (!(await confirmDelete({ title: "Delete notes", description: `Permanently delete ${ids.length} note${ids.length === 1 ? "" : "s"}?`, highImpact: true, itemName: `${ids.length} notes`, impacts: ["The selected sermon notes will be permanently deleted."] }))) return;
    const { error } = await supabase
      .from("sermon_notes")
      .delete()
      .in("id", ids)
      .eq("user_id", user.id);

    if (error) {
      toast.error("Failed to delete notes.");
    } else {
      toast.success(`Deleted ${ids.length} note${ids.length === 1 ? "" : "s"}.`);
      queryClient.invalidateQueries({ queryKey: ["sermon_notes"] });
      exitSelection();
    }
    setBulkDeleteOpen(false);
  };

  const headerLabel =
    selectedFolder === "all" ? "All Notes"
    : selectedFolder === "uncategorised" ? "Unfiled"
    : (folderLabels[selectedFolder] || folderMap[selectedFolder]?.name || "Folder");

  const selectedCount = selectedIds.size;
  const allFilteredSelected = processed.length > 0 && processed.every((n) => selectedIds.has(n.id));

  return (
    <div className="space-y-6">
    {!personal && <ModuleTour tourId="sermon-notes-v1" />}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className={cn("text-2xl font-bold", personal && "font-display font-semibold text-primary sm:text-3xl")}>Sermon Notes</h1>
          {personal && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">A home for the words that stay with you. Capture a message and return to it anytime.</p>}
        </div>
        <div className="flex items-center gap-2">
          {selectionMode ? (
            <Button variant="outline" size="sm" onClick={exitSelection}>
              <X className="h-4 w-4 mr-1" /> Done
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={enterSelection} disabled={notes.length === 0 || offline}>
              <CheckSquare className="h-4 w-4 mr-1" /> Select
            </Button>
          )}
          <Button data-tour="sn-new" disabled={readOnly} onClick={() => { setEditNote(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4 mr-1" /> New Note
          </Button>
        </div>
      </div>

      {personal && (offline || waiting.length > 0) && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 p-3 text-sm">
          <div className="flex min-w-0 items-start gap-2">
            {offline ? <WifiOff className="mt-0.5 h-4 w-4 shrink-0" /> : <CloudUpload className="mt-0.5 h-4 w-4 shrink-0" />}
            <div className="min-w-0">
              <p className="font-medium">
                {offline ? "You're offline" : syncing ? "Saving your offline changes..." : `${waiting.length} change${waiting.length === 1 ? "" : "s"} waiting to be saved online`}
              </p>
              <p className="text-muted-foreground">
                {offline
                  ? `You're working from the notes kept on this device${waiting.length ? `, with ${waiting.length} change${waiting.length === 1 ? "" : "s"} waiting` : ""}. New and edited notes are saved online automatically when you're connected again. Deleting notes and changing folders need internet.`
                  : stopped === "blocked"
                    ? "These changes are safe on this device, but your plan doesn't allow adding or editing notes right now. Renew or subscribe above, then try again."
                    : stopped === "failed"
                      ? "Something stopped these changes being saved. They are safe on this device - try again."
                      : "They are safe on this device and will be saved as soon as the connection allows."}
              </p>
            </div>
          </div>
          {!offline && waiting.length > 0 && (
            <Button size="sm" variant="outline" onClick={syncNow} disabled={syncing}>
              <RefreshCw className={cn("mr-1 h-3.5 w-3.5", syncing && "animate-spin")} /> Try again
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        <SermonFolderSidebar
          folders={folders}
          notes={notes}
          folderLabels={folderLabels}
          selectedFolder={selectedFolder}
          onSelectFolder={setSelectedFolder}
          readOnly={readOnly || offline}
        />

        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">{headerLabel}</h2>
            <span className="text-xs text-muted-foreground">({processed.length})</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search notes..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1 shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {categories.length > 0 && (
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {selectionMode && (
            <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-card/95 backdrop-blur p-2.5 shadow-sm">
              <span className="text-sm font-medium pl-1">{selectedCount} selected</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={allFilteredSelected ? () => setSelectedIds(new Set()) : selectAllFiltered}
                disabled={processed.length === 0}
              >
                {allFilteredSelected ? "Clear" : "Select all"}
              </Button>
              <div className="flex-1" />
              {!readOnly && <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" disabled={selectedCount === 0}>
                    <FolderInput className="h-3.5 w-3.5 mr-1" /> Move to
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Move to folder</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => handleBulkMove(null)}>
                    <Inbox className="h-3.5 w-3.5 mr-2" /> Unfiled
                  </DropdownMenuItem>
                  {folders.length > 0 && <DropdownMenuSeparator />}
                  {folders.map((f) => (
                    <DropdownMenuItem key={f.id} onClick={() => handleBulkMove(f.id)}>
                      <Folder className="h-3.5 w-3.5 mr-2" /> {folderLabels[f.id] || f.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>}
              <Button
                size="sm"
                variant="destructive"
                disabled={selectedCount === 0}
                onClick={() => setBulkDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
              </Button>
            </div>
          )}

          {isLoading ? (
            <p className="text-muted-foreground">Loading...</p>
          ) : notesUnavailable && notes.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <WifiOff className="h-12 w-12 mx-auto mb-3 opacity-40" />
              <p>{personal
                ? "Your notes aren't on this device yet. Connect to the internet once to bring them here; after that they open without it."
                : "We couldn't load your notes. Check your connection and try again."}</p>
            </div>
          ) : processed.length === 0 ? (
            <div className={cn("text-center py-12 text-muted-foreground", personal && "rounded-2xl border border-dashed border-border bg-card px-5")}>
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-40" />
              {personal && !search && categoryFilter === "all" && selectedFolder === "all" && <p className="mb-2 font-display text-xl text-primary">Make room for what inspires you</p>}
              <p>{search || categoryFilter !== "all" || selectedFolder !== "all" ? "No notes match your filters." : "No sermon notes yet. Tap 'New Note' to start."}</p>
              {personal && !readOnly && !search && categoryFilter === "all" && selectedFolder === "all" && <Button className="mt-5" variant="outline" onClick={() => { setEditNote(null); setFormOpen(true); }}><Plus className="mr-2 h-4 w-4" /> Write your first note</Button>}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 min-w-0">
              {processed.map((n) => {
                const folder = n.folder_id ? folderMap[n.folder_id] : null;
                const isSelected = selectedIds.has(n.id);
                const handleCardClick = () => {
                  if (selectionMode) toggleSelect(n.id);
                  else if (readOnly) setViewNote(n);
                  else { setEditNote(n); setFormOpen(true); }
                };
                return (
                  <Card
                    key={n.id}
                    className={cn(
                      "cursor-pointer hover:shadow-md transition-shadow min-w-0 overflow-hidden",
                      personal && "pn-note-card",
                      isSelected && "ring-2 ring-primary"
                    )}
                    onClick={handleCardClick}
                  >

                    <CardContent className="pt-4 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          {selectionMode && (
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleSelect(n.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="mt-0.5 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className={cn("font-semibold truncate", personal && "font-display text-lg text-primary")}>{n.title || "Untitled"}</p>
                            {n.speaker && <p className="text-sm text-muted-foreground truncate">{n.speaker}</p>}
                          </div>
                        </div>
                        {!selectionMode && (
                          <div className="flex gap-1 shrink-0">
                            {!readOnly && (
                              <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Edit note" onClick={(e) => { e.stopPropagation(); setEditNote(n); setFormOpen(true); }}>
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                <Button size="icon" variant="ghost" className="h-7 w-7">
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                <DropdownMenuItem onClick={() => handlePrintNote(n)}>
                                  <Printer className="h-3.5 w-3.5 mr-2" /> Print / PDF
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setViewNote(n)}>
                                  <Maximize className="h-3.5 w-3.5 mr-2" /> View full screen
                                </DropdownMenuItem>
                                {!readOnly && <DropdownMenuSeparator />}
                                {!readOnly && <DropdownMenuLabel>Move to folder</DropdownMenuLabel>}

                                {!readOnly && <DropdownMenuItem onClick={() => handleMoveToFolder(n.id, null)}>
                                  <Inbox className="h-3.5 w-3.5 mr-2" /> Unfiled
                                </DropdownMenuItem>}
                                {!readOnly && folders.length > 0 && <DropdownMenuSeparator />}
                                {!readOnly && folders.map((f) => (
                                  <DropdownMenuItem
                                    key={f.id}
                                    disabled={f.id === n.folder_id}
                                    onClick={() => handleMoveToFolder(n.id, f.id)}
                                  >
                                    <Folder className="h-3.5 w-3.5 mr-2" /> {f.name}
                                  </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-destructive" disabled={offline} onClick={() => setDeleteId(n.id)}>
                                  <Trash2 className="h-3.5 w-3.5 mr-2" /> {offline ? "Delete (needs internet)" : "Delete note"}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{format(new Date(n.service_date), "PPP")}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {folder && (
                          <Badge variant="outline" className="text-xs gap-1">
                            <Folder className="h-3 w-3" />{folder.name}
                          </Badge>
                        )}
                        {n.category && <Badge variant="secondary" className="text-xs">{n.category}</Badge>}
                        {n._pending && (
                          <Badge variant="outline" className="text-xs gap-1">
                            <CloudUpload className="h-3 w-3" />Waiting to save online
                          </Badge>
                        )}
                        {!n.tenant_id && memberships.length > 0 && (
                          <Badge variant="outline" className="text-xs">Personal</Badge>
                        )}
                        {showOrigin && n.tenant_id && tenantNames[n.tenant_id] && (
                          <Badge variant="outline" className="text-xs gap-1">
                            <Church className="h-3 w-3" />{tenantNames[n.tenant_id]}
                          </Badge>
                        )}

                      </div>
                      <p className="text-sm text-muted-foreground max-h-[80px] overflow-y-auto break-words">{n.content?.replace(/<[^>]*>/g, "") || ""}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <SermonNoteFormDialog
        personal={personal}
        open={formOpen}
        onOpenChange={setFormOpen}
        note={editNote}
        folders={folders}
        folderLabels={folderLabels}
        defaultFolderId={
          !editNote && selectedFolder !== "all" && selectedFolder !== "uncategorised"
            ? selectedFolder
            : null
        }
        onSaved={refresh}
        offlineSave={personal ? saveOnDevice : null}
        offline={offline}
      />

      {viewNote && (
        <SermonNoteViewer
          personal={personal}
          note={viewNote}
          folderName={viewNote.folder_id ? folderMap[viewNote.folder_id]?.name || "" : ""}
          churchName={currentTenant?.name}
          logoUrl={currentTenant?.logo_url}
          onClose={() => setViewNote(null)}
        />
      )}

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Note?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedCount} note{selectedCount === 1 ? "" : "s"}?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
