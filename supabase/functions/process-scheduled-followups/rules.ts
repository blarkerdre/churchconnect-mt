// Who may send a follow-up message: church admins, or the person the follow-up
// is assigned to / who created it. Stops a leader texting people on other
// leaders' follow-ups.
export function authorMayMessageFollowup(
  authorId: string | null,
  followup: { assigned_to?: string | null; created_by?: string | null },
  authorIsAdmin: boolean,
): boolean {
  if (authorIsAdmin) return true;
  if (!authorId) return false;
  return followup.assigned_to === authorId || followup.created_by === authorId;
}
