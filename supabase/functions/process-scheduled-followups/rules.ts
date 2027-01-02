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

/** Follow-up emails one person may receive about one follow-up in 24 hours. */
export const FOLLOWUP_DAILY_EMAIL_LIMIT = 3;
/** Follow-up emails a non-admin author may send in 24 hours. */
export const NON_ADMIN_DAILY_FOLLOWUP_EMAIL_LIMIT = 50;

// Follow-up emails are written by a person, so they are bounded the same way
// as follow-up texts: per follow-up for everyone, per day for non-admins.
export function followupEmailLimitProblem(o: {
  sentForFollowupLastDay: number;
  sentByAuthorLastDay: number;
  authorIsAdmin: boolean;
}): string | null {
  if (o.sentForFollowupLastDay >= FOLLOWUP_DAILY_EMAIL_LIMIT) {
    return `This person has already had ${FOLLOWUP_DAILY_EMAIL_LIMIT} follow-up emails today. Try again tomorrow.`;
  }
  if (!o.authorIsAdmin && o.sentByAuthorLastDay >= NON_ADMIN_DAILY_FOLLOWUP_EMAIL_LIMIT) {
    return `The author has reached the limit of ${NON_ADMIN_DAILY_FOLLOWUP_EMAIL_LIMIT} follow-up emails a day.`;
  }
  return null;
}
