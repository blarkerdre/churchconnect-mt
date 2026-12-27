import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

// Session-only cache; durable completion belongs to Lovable Cloud.
const cache = new Map();
const listeners = new Set();
const cacheKey = (userId, tourId) => `${userId}:${tourId}`;
function publish(event) { listeners.forEach((fn) => fn(event)); }
export function notifyTourCompletion(userId, tourId) {
  if (!userId || !tourId) return;
  cache.set(cacheKey(userId, tourId), true);
  publish({ userId, tourId, completed: true });
}
export function resetTourCompletions(userId) {
  for (const key of cache.keys()) if (key.startsWith(`${userId}:`)) cache.delete(key);
  publish({ userId, completed: false });
}

export function useTourCompletion(tourId) {
  const { user } = useAuth();
  const key = user?.id && tourId ? cacheKey(user.id, tourId) : null;
  const [state, setState] = useState({ key: null, completed: null });
  const completed = state.key === key ? state.completed : null;
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    let changed = false;
    const listener = (event) => {
      if (event.userId === user.id && (!event.tourId || event.tourId === tourId)) {
        changed = true;
        setState({ key, completed: event.completed });
      }
    };
    listeners.add(listener);
    setState({ key, completed: cache.has(key) ? cache.get(key) : null });
    if (!cache.has(key)) {
      (async () => {
        const { data, error } = await supabase.from("user_tour_completions")
          .select("tour_id").eq("user_id", user.id).eq("tour_id", tourId).maybeSingle();
        if (cancelled || changed || error) return;
        cache.set(key, !!data);
        setState({ key, completed: !!data });
      })();
    }
    return () => { cancelled = true; listeners.delete(listener); };
  }, [key, user?.id, tourId]);

  const markCompleted = useCallback(async () => {
    if (!user?.id || !tourId) return;
    notifyTourCompletion(user.id, tourId);
    const { error } = await supabase.from("user_tour_completions")
      .upsert({ user_id: user.id, tour_id: tourId, completed_at: new Date().toISOString() });
    if (error) throw error;
  }, [user?.id, tourId]);
  return { completed, markCompleted };
}
