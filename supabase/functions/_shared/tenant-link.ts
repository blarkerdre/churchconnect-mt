// Links to a church's pages for emails and texts. The church web address is
// stored data, so it is checked and encoded before it goes into a link.
const SITE = "https://app.churchmanagementsuite.org";
const SAFE_SLUG = /^[a-z0-9][a-z0-9_-]{0,62}$/;

/** Link to a signed-in page of the church, or the general page when the address is unusable. */
export function tenantPageUrl(slug: unknown, page: string): string {
  const s = typeof slug === "string" ? slug.trim() : "";
  return SAFE_SLUG.test(s) ? `${SITE}/t/${encodeURIComponent(s)}/${page}` : `${SITE}/${page}`;
}

/** Makes any text safe inside an HTML attribute or element. */
export function escHtml(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
