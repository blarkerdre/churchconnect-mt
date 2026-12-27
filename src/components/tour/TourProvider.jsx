import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useId } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { visibleTarget, tooltipPosition } from "./tour-layout";
import { Button } from "@/components/ui/button";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { notifyTourCompletion, resetTourCompletions } from "@/hooks/useTourCompletion";
import { resolveSteps, TOURS } from "./tours";
import { useTenant } from "@/contexts/TenantContext";
import { isTenantFeatureEnabled } from "@/hooks/useSubFeature";

const TourCtx = createContext(null);
export const useTour = () => useContext(TourCtx);

export function SpotlightOverlay({ steps, onClose }) {
  const [i, setI] = useState(0);
  const [layout, setLayout] = useState({ rect: null, width: window.innerWidth, height: window.innerHeight, cardHeight: 240 });
  const cardRef = useRef(null);
  const maskId = useId().replace(/:/g, "");
  const step = steps[i];
  const next = useCallback(() => {
    let n = i + 1;
    while (n < steps.length && steps[n].selector && !visibleTarget(steps[n].selector)) n++;
    if (n >= steps.length) onClose();
    else setI(n);
  }, [i, steps, onClose]);
  const back = useCallback(() => {
    let n = i - 1;
    while (n > 0 && steps[n].selector && !visibleTarget(steps[n].selector)) n--;
    setI(Math.max(0, n));
  }, [i, steps]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    cardRef.current?.focus();
    return () => { if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true }); };
  }, []);

  useEffect(() => {
    let frame = 0;
    const target = visibleTarget(step?.selector);
    // Scroll only once on entering a step, never as a side effect of measuring.
    target?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const measure = () => {
      const el = visibleTarget(step?.selector);
      const r = el?.getBoundingClientRect();
      const rect = r ? { top: r.top - 8, left: r.left - 8, width: r.width + 16, height: r.height + 16 } : null;
      setLayout({ rect, width: window.innerWidth, height: window.innerHeight, cardHeight: cardRef.current?.offsetHeight || 240 });
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    if (target) observer.observe(target);
    if (cardRef.current) observer.observe(cardRef.current);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    return () => {
      observer.disconnect(); cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [step]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); }
    if (e.key === "Tab") {
      const buttons = [...cardRef.current.querySelectorAll('button:not(:disabled)')];
      const index = buttons.indexOf(document.activeElement);
      if (e.shiftKey && index <= 0) { e.preventDefault(); buttons.at(-1)?.focus(); }
      else if (!e.shiftKey && (index === -1 || index === buttons.length - 1)) { e.preventDefault(); buttons[0]?.focus(); }
    }
    if (e.target === cardRef.current && e.key === "ArrowRight") { e.preventDefault(); next(); }
    if (e.target === cardRef.current && e.key === "ArrowLeft") { e.preventDefault(); back(); }
    // Enter/Space retain normal button behaviour, including Back and Close.
  };
  if (!step) return null;
  const { rect, width, height, cardHeight } = layout;
  const hasNext = steps.slice(i + 1).some((s) => !s.selector || visibleTarget(s.selector));
  const cardWidth = Math.min(360, width - 24);
  const pos = tooltipPosition(rect, cardWidth, cardHeight, width, height);
  const style = width < 480
    ? { left: 12, right: 12, bottom: "max(12px, env(safe-area-inset-bottom))" }
    : { left: pos.left, top: pos.top, width: cardWidth };

  return createPortal(
    <div className="fixed inset-0 z-[9999] pointer-events-none">
      <svg width={width} height={height} className="absolute inset-0 pointer-events-auto" onClick={onClose} aria-hidden="true">
        <defs><mask id={maskId}><rect width={width} height={height} fill="white" />
          {rect && <rect x={rect.left} y={rect.top} width={rect.width} height={rect.height} rx="8" fill="black" />}
        </mask></defs>
        <rect width={width} height={height} fill="rgba(15, 23, 42, 0.65)" mask={`url(#${maskId})`} />
        {rect && <rect data-testid="tour-spotlight" x={rect.left} y={rect.top} width={rect.width} height={rect.height} rx="8" fill="none" stroke="hsl(var(--primary))" strokeWidth="2" />}
      </svg>
      <div ref={cardRef} role="dialog" aria-modal="true" aria-labelledby={`${maskId}-title`} aria-describedby={`${maskId}-body`} tabIndex={-1}
        className="fixed pointer-events-auto rounded-xl border-2 border-primary/40 bg-background shadow-xl p-4 max-h-[calc(100dvh-24px)] overflow-y-auto focus:outline-none"
        style={style} onKeyDown={onKeyDown}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-xs font-semibold text-primary" aria-live="polite">Step {i + 1} of {steps.length}</p>
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={onClose} aria-label="Close tour"><X className="h-4 w-4" /></Button>
        </div>
        <div className="h-1 rounded bg-muted mb-3" aria-hidden="true"><div className="h-full rounded bg-primary" style={{ width: `${((i + 1) / steps.length) * 100}%` }} /></div>
        <h3 id={`${maskId}-title`} className="font-display font-bold text-base mb-2">{step.title}</h3>
        <p id={`${maskId}-body`} className="text-sm text-muted-foreground mb-4">{step.body}</p>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>Skip</Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={back} disabled={i === 0}><ChevronLeft className="h-4 w-4" /> Back</Button>
            <Button size="sm" onClick={next}>{!hasNext ? "Finish" : <>Next <ChevronRight className="h-4 w-4" /></>}</Button>
          </div>
        </div>
      </div>
    </div>, document.body
  );
}

export function TourProvider({ children }) {
  const { pathname } = useLocation();
  const auth = useAuth() || {};
  const { user, isAdmin, isTenantAdmin, isTenantOwner, isUnitLeader, isWSFLeader, isReportsOfficer, roles = [] } = auth;
  const isSuperAdmin = roles.includes?.("super_admin");
  const isLeader = !!(isUnitLeader || isWSFLeader);
  const { currentTenant, loading: tenantLoading } = useTenant() || {};
  const [active, setActive] = useState(null); // { tourId, steps }
  // In-session set of tour ids the user dismissed/completed. Prevents
  // auto-run from re-triggering after Skip/Close/Finish even if the
  // completion fetch/upsert hasn't yet round-tripped.
  const dismissedRef = useRef(new Set());
  const activeRef = useRef(null);
  activeRef.current = active;
  useEffect(() => { setActive(null); dismissedRef.current.clear(); }, [user?.id, currentTenant?.id]);
  useEffect(() => { setActive(null); }, [pathname]);

  const baseCtx = useMemo(() => ({
    isAdmin: !!isAdmin,
    isTenantAdmin: !!isTenantAdmin,
    isTenantOwner: !!isTenantOwner,
    isSuperAdmin: !!isSuperAdmin,
    isUnitLeader: !!isUnitLeader,
    isWSFLeader: !!isWSFLeader,
    isReportsOfficer: !!isReportsOfficer,
    isLeader,
    isFeatureEnabled: (path) => isSuperAdmin || isTenantFeatureEnabled(currentTenant, path),
  }), [currentTenant, isAdmin, isTenantAdmin, isTenantOwner, isSuperAdmin, isUnitLeader, isWSFLeader, isReportsOfficer, isLeader]);

  // `manual` = user explicitly clicked the "?" Tour button; bypass the
  // dismissed-in-this-session guard so they can always replay on demand.
  const startTour = useCallback((tourId, ctx = {}, { manual = false } = {}) => {
    if (!tourId || auth.loading || tenantLoading) return;
    if (!isTenantFeatureEnabled(currentTenant, "/tour")) return;
    if (activeRef.current && !manual) return;
    if (!manual && dismissedRef.current.has(tourId)) return;
    const steps = resolveSteps(tourId, { ...baseCtx, ...ctx }).filter((s) => !s.selector || visibleTarget(s.selector));
    if (!steps.length) return;
    const next = { tourId, steps, instance: Date.now() };
    activeRef.current = next;
    setActive(next);
  }, [baseCtx, currentTenant, auth.loading, tenantLoading]);

  const stopTour = useCallback(() => setActive(null), []);

  const wasDismissed = useCallback((tourId) => dismissedRef.current.has(tourId), []);

  const markCompletedRemote = useCallback(async (tourId) => {
    if (!tourId) return;
    dismissedRef.current.add(tourId);
    if (!user?.id) return;
    notifyTourCompletion(user.id, tourId);
    const { error } = await supabase
      .from("user_tour_completions")
      .upsert({ user_id: user.id, tour_id: tourId, completed_at: new Date().toISOString() });
    if (error) toast.error("Your tour could not be saved. You can still replay it with the Tour button.");
  }, [user?.id]);

  const resetAllTours = useCallback(async () => {
    if (!user?.id) return;
    const { error } = await supabase.from("user_tour_completions").delete().eq("user_id", user.id);
    if (error) throw error;
    dismissedRef.current.clear();
    resetTourCompletions(user.id);
    setActive(null);
  }, [user?.id]);

  const value = useMemo(() => ({
    startTour,
    stopTour,
    resetAllTours,
    wasDismissed,
    active: !!active,
    ready: !auth.loading && !tenantLoading,
    availableTours: Object.keys(TOURS).filter((id) => resolveSteps(id, baseCtx).length > 0),
  }), [startTour, stopTour, resetAllTours, wasDismissed, active, baseCtx, auth.loading, tenantLoading]);

  return (
    <TourCtx.Provider value={value}>
      {children}
      {active && (
        <SpotlightOverlay
          key={active.instance}
          steps={active.steps}
          onClose={() => {
            // Skip also marks as "completed" so it doesn't auto-open every time.
            markCompletedRemote(active.tourId);
            setActive(null);
          }}
        />
      )}
    </TourCtx.Provider>
  );
}
