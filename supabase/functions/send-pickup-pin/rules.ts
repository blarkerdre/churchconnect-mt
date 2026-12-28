// Rules for sending a Children's Church pickup code.
// The code is never taken on trust: it must match a check-in the caller
// has just recorded, and it only goes to adults linked to those children.

export const PIN_WINDOW_MINUTES = 15;

export async function pinHash(pin: string, checkinId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${pin}|${checkinId}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface RecentCheckin {
  id: string;
  child_id: string;
  pin_code_hash: string | null;
  dropoff_parent_member_id: string | null;
}

/** The caller's recent check-ins that were really issued with this code. */
export async function checkinsMatchingPin(pin: string, checkins: RecentCheckin[]): Promise<RecentCheckin[]> {
  const out: RecentCheckin[] = [];
  for (const c of checkins) {
    if (c.pin_code_hash && c.pin_code_hash === await pinHash(pin, c.id)) out.push(c);
  }
  return out;
}

/** Only adults linked to the checked-in children may receive the code. */
export function allowedRecipientIds(requested: string[], linkedAdultIds: Iterable<string>): string[] {
  const linked = new Set(linkedAdultIds);
  return Array.from(new Set(requested)).filter((id) => linked.has(id));
}
