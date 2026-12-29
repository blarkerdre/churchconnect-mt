// Personal Sermon Notes: one paid plan for people who are not in any church.
// The page-load check and the Stripe webhook both go through syncPersonalNotes,
// so a late or missing webhook cannot leave someone paid-up but locked out.

// Matches the database rule in can_write_sermon_notes().
export const PERSONAL_NOTES_GRACE_MS = 3 * 24 * 60 * 60 * 1000;
const MIN_STRIPE_TRIAL_END_MS = 48 * 60 * 60 * 1000;
const LIVE = ["active", "trialing", "past_due", "unpaid", "incomplete"];

export function personalNotesActive(
  row: { status?: string | null; stripe_subscription_id?: string | null; current_period_end?: string | null } | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!row || !row.current_period_end) return false;
  if (row.status !== "active" && row.status !== "trialing") return false;
  const end = Date.parse(row.current_period_end);
  const isCardlessTrial = row.status === "trialing" && !row.stripe_subscription_id;
  const grace = isCardlessTrial ? 0 : PERSONAL_NOTES_GRACE_MS;
  return Number.isFinite(end) && end > now - grace;
}

// When someone subscribes during a no-card free trial, carry over any remaining
// trial (Stripe requires trial_end to be at least 48 hours ahead). Once the trial
// has ended (or has under 48h left), billing starts right away with no second trial.
export function checkoutTrialEnd(
  row: { status?: string | null; stripe_subscription_id?: string | null; current_period_end?: string | null } | null | undefined,
  now: number = Date.now(),
): number | undefined {
  if (!row || row.status !== "trialing" || row.stripe_subscription_id || !row.current_period_end) return undefined;
  const end = Date.parse(row.current_period_end);
  if (!Number.isFinite(end) || end - now < MIN_STRIPE_TRIAL_END_MS) return undefined;
  return Math.floor(end / 1000);
}

// A platform admin's override: "grant" gives access without a paid plan, "block" switches a paid
// plan's access off. Once its end date has passed it no longer counts.
export type PersonalNotesOverride = { mode?: string | null; expires_at?: string | null } | null | undefined;

export function overrideInEffect(o: PersonalNotesOverride, now: number = Date.now()): "grant" | "block" | null {
  if (!o || (o.mode !== "grant" && o.mode !== "block")) return null;
  if (o.expires_at) {
    const end = Date.parse(o.expires_at);
    if (!Number.isFinite(end) || end <= now) return null;
  }
  return o.mode;
}

// Matches can_write_sermon_notes() for someone in no church.
export function personalNotesAccess(
  row: Parameters<typeof personalNotesActive>[0],
  override: PersonalNotesOverride,
  now: number = Date.now(),
): boolean {
  const mode = overrideInEffect(override, now);
  if (mode === "grant") return true;
  if (mode === "block") return false;
  return personalNotesActive(row, now);
}

// Newer Stripe API versions report the paid-until date on the item, not the subscription.
export function subscriptionPeriodEnd(sub: any): string | null {
  const s = sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end ?? sub?.trial_end ?? null;
  return typeof s === "number" ? new Date(s * 1000).toISOString() : null;
}

// The newest subscription still running wins; otherwise the newest ended one.
export function pickCurrentSubscription<T extends { status: string; created: number }>(subs: T[]): T | null {
  const newest = [...subs].sort((a, b) => b.created - a.created);
  return newest.find((s) => LIVE.includes(s.status)) || newest[0] || null;
}

export async function syncPersonalNotes(db: any, stripe: any, userId: string) {
  const { data: row } = await db.from("personal_note_subscriptions").select("*").eq("user_id", userId).maybeSingle();
  if (!row?.stripe_customer_id) return row || null;
  const list = await stripe.subscriptions.list({ customer: row.stripe_customer_id, status: "all", limit: 20 });
  const mine = list.data.filter((s: any) => s.metadata?.type === "personal_notes" && s.metadata?.user_id === userId);
  const current: any = pickCurrentSubscription(mine);
  // If they opened checkout during a no-card trial and backed out without paying,
  // keep their remaining free trial intact instead of resetting it to "none".
  if (!current && row.status === "trialing" && !row.stripe_subscription_id) return row;
  const payload = current
    ? { status: current.status, stripe_subscription_id: current.id, current_period_end: subscriptionPeriodEnd(current), cancel_at_period_end: !!current.cancel_at_period_end }
    : { status: "none", stripe_subscription_id: null, current_period_end: null, cancel_at_period_end: false };
  const { data: saved, error } = await db.from("personal_note_subscriptions")
    .update({ ...payload, updated_at: new Date().toISOString() }).eq("user_id", userId).select("*").maybeSingle();
  if (error) throw new Error(error.message);
  return saved;
}
