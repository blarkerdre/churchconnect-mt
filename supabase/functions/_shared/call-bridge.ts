// Call bridging: Twilio rings the person who pressed Call, and when they
// answer it dials the member and joins the two.

/** E.164 form of a stored number (UK 0-numbers become +44), or null. */
export function normalizeCallNumber(raw: unknown): string | null {
  let n = String(raw ?? "").replace(/[\s\-().]/g, "");
  if (!n) return null;
  if (/^0[1-9]\d{9,10}$/.test(n)) n = "+44" + n.slice(1);
  if (!n.startsWith("+")) n = "+" + n;
  return /^\+[1-9]\d{6,14}$/.test(n) ? n : null;
}

const xml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Instructions Twilio follows once the caller answers: say who is calling, then dial the member. */
export function bridgeTwiml(memberPhone: string, callerId: string, churchName: string): string {
  const name = xml(churchName.replace(/[^\p{L}\p{N} .,'&-]/gu, "").slice(0, 80) || "your church");
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say>Connecting your call from ${name}. Please hold.</Say>` +
    `<Dial callerId="${xml(callerId)}" timeout="30"><Number>${xml(memberPhone)}</Number></Dial>` +
    `<Say>The call could not be connected.</Say></Response>`;
}
