// A follow-up team member may only call the person their follow-up is about.
// Numbers are compared on their last 9 digits so 07... and +44... both match.
const key = (p: string | null | undefined) => (p || "").replace(/\D/g, "").slice(-9);

export function phoneBelongsToFollowup(
  requested: string,
  followupNumbers: Array<string | null | undefined>,
): boolean {
  const k = key(requested);
  if (k.length < 7) return false;
  return followupNumbers.some((n) => key(n) === k);
}
