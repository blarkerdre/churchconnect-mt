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
