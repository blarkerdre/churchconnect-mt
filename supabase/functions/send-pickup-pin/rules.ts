// Rules for sending a Children's Church pickup code.
// The code is never taken on trust: it must match a check-in the caller
// has just recorded, and it only goes to adults linked to those children.

export const PIN_WINDOW_MINUTES = 15;

export interface RecentCheckin {
  id: string;
  child_id: string;
  dropoff_parent_member_id: string | null;
}

/**
 * The caller's recent check-ins that were really issued with this code.
 * The database does the comparison (`checkins_matching_pin`), because saved
 * codes are protected with a key that never leaves it; this keeps only the
 * ids it confirmed.
 */
export function checkinsMatchingPin(checkins: RecentCheckin[], confirmedIds: unknown): RecentCheckin[] {
  const ok = new Set(Array.isArray(confirmedIds) ? confirmedIds.map((x) => String(x)) : []);
  return checkins.filter((c) => ok.has(c.id));
}

/** Only adults linked to the checked-in children may receive the code. */
export function allowedRecipientIds(requested: string[], linkedAdultIds: Iterable<string>): string[] {
  const linked = new Set(linkedAdultIds);
  return Array.from(new Set(requested)).filter((id) => linked.has(id));
}
