// Wording for a refused Children Church release.
// The server counts wrong PINs and one-time codes on each check-in and locks
// PIN and code release for a while after too many. A wrong code comes back as
// a refusal carrying the check-in itself (no message), so the tries left can
// be shown. These numbers must match release_child in the database.
export const RELEASE_MAX_TRIES = 5;
export const RELEASE_LOCK_MINUTES = 15;

export function releaseErrorMessage(error, now = Date.now()) {
  if (!error) return "";
  if (error.message) return error.message;
  if (!error.id) return "The child could not be released. Please try again.";
  const lockedUntil = error.release_locked_until ? new Date(error.release_locked_until).getTime() : 0;
  if (lockedUntil > now) {
    const mins = Math.max(1, Math.ceil((lockedUntil - now) / 60000));
    return `Too many wrong codes for this child. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or ask a Children Church leader to use the override.`;
  }
  const left = Math.max(0, RELEASE_MAX_TRIES - (Number(error.failed_release_attempts) || 0));
  return `That PIN or code is not right. ${left} ${left === 1 ? "try" : "tries"} left before PIN and code release is paused for ${RELEASE_LOCK_MINUTES} minutes.`;
}
