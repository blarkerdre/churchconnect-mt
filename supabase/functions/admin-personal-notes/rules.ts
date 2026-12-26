// Who a platform admin may remove from the Personal Sermon Notes list.
// Only accounts that belong to no church: church members are removed from their church instead.
export function deleteProblem(t: { isSelf: boolean; isSuperAdmin: boolean; churchCount: number; awaitingChurch?: boolean }): string | null {
  if (t.isSelf) return "You can't delete your own account.";
  if (t.isSuperAdmin) return "Platform admin accounts can't be deleted here.";
  if (t.churchCount > 0) return "This person belongs to a church, so their account can't be deleted here.";
  if (t.awaitingChurch) return "This person is waiting to join a church, so their account can't be deleted here.";
  return null;
}

// Subscriptions that are still running (or could still charge) and must be stopped before an account goes.
export const STOPPABLE = ["active", "trialing", "past_due", "unpaid", "incomplete"];

// A platform admin's override of someone's personal access. An end date is the last day it applies
// (to the end of that day, UTC) and must not already be over.
export function overrideProblem(t: { isSelf: boolean; isSuperAdmin: boolean; mode: string; expiresAt: string | null; now?: number }): string | null {
  if (t.isSelf) return "You can't override your own access.";
  if (t.isSuperAdmin) return "Platform admins already have full access.";
  if (t.mode === "clear") return null;
  if (t.expiresAt) {
    const end = Date.parse(t.expiresAt);
    if (!Number.isFinite(end)) return "That end date is not valid.";
    if (end <= (t.now ?? Date.now())) return "The end date must be today or later.";
  }
  return null;
}

export function endOfDay(date: string | null | undefined): string | null {
  return date ? `${date}T23:59:59.000Z` : null;
}
