import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { queueChange, readQueue, syncQueue } from "@/lib/offline-notes";

export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Changes made without internet: kept on the device, shown straight away and
 * saved online automatically once the connection is back.
 */
export default function useOfflineNotes({ userId, enabled, onSynced }) {
  const online = useOnline();
  const [queue, setQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [stopped, setStopped] = useState(null);
  const busy = useRef(false);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;

  useEffect(() => {
    if (!enabled || !userId) { setQueue([]); return undefined; }
    let cancelled = false;
    readQueue(userId).then((q) => { if (!cancelled) setQueue(q); });
    return () => { cancelled = true; };
  }, [enabled, userId]);

  const syncNow = useCallback(async () => {
    if (!enabled || !userId || busy.current) return;
    busy.current = true;
    setSyncing(true);
    try {
      const result = await syncQueue(userId, supabase);
      setQueue(await readQueue(userId));
      setStopped(result.stopped);
      const done = result.saved + result.copied;
      if (result.saved) toast.success(`${plural(result.saved, "offline change")} saved online.`);
      if (result.copied) {
        toast.info(
          `${plural(result.copied, "note")} had also been changed on another device, so your offline version was kept as a separate note ending "(offline copy)".`,
          { duration: 10000 },
        );
      }
      if (done) onSyncedRef.current?.();
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [enabled, userId]);

  const saveChange = useCallback(async (change) => {
    const next = await queueChange(userId, change);
    setQueue(next);
    return next;
  }, [userId]);

  // Try whenever the connection returns or a new change is waiting.
  useEffect(() => {
    if (enabled && online && queue.length > 0) syncNow();
  }, [enabled, online, queue.length, syncNow]);

  return { online, queue, syncing, stopped, syncNow, saveChange };
}
