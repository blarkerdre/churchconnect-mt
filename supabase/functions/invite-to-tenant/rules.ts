// Limits that stop church invitations being used to pester an address.

/** Most invitation emails one address may get from the app in 24 hours. */
export const INVITES_PER_ADDRESS_PER_DAY = 3;
/** Most new invitations one church admin may create in 24 hours. */
export const INVITES_PER_ADMIN_PER_DAY = 100;

export interface InviteCounts {
  /** Invitation emails already sent to this address in the last 24 hours. */
  sentToAddress: number;
  /** Invitations this admin created in this church in the last 24 hours. */
  createdByCaller: number;
  isSuperAdmin: boolean;
}

/** Returns why an invitation email must not go out, or null when it may. */
export function inviteLimitProblem(c: InviteCounts): string | null {
  if (c.isSuperAdmin) return null;
  if (c.sentToAddress >= INVITES_PER_ADDRESS_PER_DAY) {
    return "This address has already been sent several invitations today. Please try again tomorrow.";
  }
  if (c.createdByCaller >= INVITES_PER_ADMIN_PER_DAY) {
    return "You have reached today's limit for new invitations. Please try again tomorrow.";
  }
  return null;
}

/**
 * Inviting someone who already belongs may change their level only when the
 * caller is the church owner or a platform admin, and never their own.
 * A church admin re-inviting an owner as "member" must change nothing.
 */
export function mayChangeExistingLevel(o: {
  callerIsOwner: boolean;
  callerIsSuperAdmin: boolean;
  targetIsCaller: boolean;
}): boolean {
  if (o.targetIsCaller) return false;
  return o.callerIsOwner || o.callerIsSuperAdmin;
}
