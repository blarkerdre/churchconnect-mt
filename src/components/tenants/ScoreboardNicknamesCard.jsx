import { useState } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/audit";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Trash2 } from "lucide-react";

const PAGE_SIZE = 25;

// Platform admins see the nicknames on the My Sermon Notes scoreboard and can remove an unsuitable one.
export default function ScoreboardNicknamesCard() {
  const confirmDelete = useConfirmDelete();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState(null);

  const { data: rows = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["scoreboard-nicknames", search, page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_scoreboard_nicknames", {
        _search: search || null, _limit: PAGE_SIZE, _offset: page * PAGE_SIZE,
      });
      if (error) throw error;
      return data || [];
    },
    placeholderData: keepPreviousData,
  });

  const total = Number(rows[0]?.total_count || 0);
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  const submitSearch = (e) => {
    e.preventDefault();
    setPage(0);
    setSearch(draft.trim());
  };

  const remove = async (row) => {
    const ok = await confirmDelete({
      title: "Remove nickname",
      itemName: row.nickname,
      impacts: [
        "This person is taken off the scoreboard and told their nickname was removed.",
        "Their streaks, badges and points stay saved, and they can join again with a different nickname.",
        "Nobody can choose this nickname again.",
      ],
      confirmLabel: "Remove nickname",
    });
    if (!ok) return;
    setBusyId(row.user_id);
    try {
      const { error } = await supabase.rpc("admin_remove_scoreboard_nickname", { _user_id: row.user_id });
      if (error) throw error;
      await logAudit("personal_notes_nickname_removed", "personal_scoreboard_names", row.user_id, { nickname: row.nickname, target_email: row.email });
      toast.success(`${row.nickname} was removed from the scoreboard.`);
    } catch (err) {
      toast.error(String(err?.message || "").includes("NOT_ON_SCOREBOARD")
        ? "That person has already left the scoreboard."
        : "The nickname could not be removed. Please try again.");
    } finally {
      setBusyId(null);
      queryClient.invalidateQueries({ queryKey: ["scoreboard-nicknames"] });
    }
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Scoreboard nicknames</CardTitle>
        <CardDescription>
          Nicknames people chose for the My Sermon Notes scoreboard. Remove one that is unsuitable; it can't be chosen again.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submitSearch} className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              aria-label="Search nicknames or emails"
              placeholder="Search nicknames or emails"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="pl-8"
              maxLength={100}
            />
          </div>
          <Button type="submit" variant="outline">Search</Button>
        </form>

        {isLoading ? (
          <p className="py-4 text-sm text-muted-foreground">Loading...</p>
        ) : isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-destructive">Could not load scoreboard nicknames.</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : rows.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            {search ? "No nickname matches your search." : "Nobody has joined the scoreboard yet."}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-md border" aria-label="Scoreboard nicknames">
            {rows.map((row) => (
              <li key={row.user_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="break-words font-medium">{row.nickname}</p>
                  <p className="break-all text-sm text-muted-foreground">
                    {row.email || "Account removed"} - joined {format(new Date(row.joined_at), "PP")}
                  </p>
                </div>
                <Button size="sm" variant="outline" className="text-destructive" disabled={busyId === row.user_id} onClick={() => remove(row)} aria-label={`Remove nickname ${row.nickname}`}>
                  <Trash2 className="mr-1 h-4 w-4" /> Remove
                </Button>
              </li>
            ))}
          </ul>
        )}

        {total > PAGE_SIZE && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>{total} nicknames</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span>Page {page + 1} of {lastPage + 1}</span>
              <Button size="sm" variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
