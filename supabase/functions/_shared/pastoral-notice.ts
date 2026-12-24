// Shared wording rules for Pastoral Care emails and texts (cases, life events, appointments).

export const APP_BASE = "https://app.churchmanagementsuite.org";

export interface ContactRow {
  id?: string; user_id?: string | null; first_name?: string | null; email?: string | null; phone?: string | null;
  email_added_by_leader?: boolean | null; phone_added_by_leader?: boolean | null;
}

/** Names go into texts, so anything that could form a link or instruction is removed. */
export function safeName(value: unknown, fallback: string, max = 40): string {
  const cleaned = String(value ?? "").replace(/[^\p{L}\p{M} '-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  return cleaned || fallback;
}

export const escHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Contact details a leader typed in for someone are only used when a church admin
 * or the person themselves caused the notice.
 */
export function contactFor(row: ContactRow | null | undefined, accountEmail: string | null | undefined, allowLeaderAdded: boolean) {
  const email = accountEmail || (row?.email && (allowLeaderAdded || !row.email_added_by_leader) ? row.email : null);
  const phone = row?.phone && (allowLeaderAdded || !row.phone_added_by_leader) ? row.phone : null;
  return { email: email || null, phone: phone || null };
}

export interface NoticeEmailInput {
  church: string; firstName: string; heading: string; intro: string;
  rows?: [string, string][]; note?: string; footer: string;
  button: { href: string; label: string };
}

/** One plain layout for case and life event emails; every value is escaped. */
export function noticeEmail(n: NoticeEmailInput) {
  const rows = (n.rows || []).filter(([, value]) => !!value);
  const text = [`Hi ${n.firstName || "there"},`, "", n.intro, "", ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(n.note ? ["", n.note] : []), "", `${n.button.label}: ${n.button.href}`, "", "God bless,", n.church].join("\n");
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 16px;"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <tr><td style="background-color:#1a2d4d;padding:24px 32px;text-align:center;"><h1 style="margin:0;color:#ffffff;font-size:20px;">${escHtml(n.church)}</h1></td></tr>
      <tr><td style="padding:32px;">
        <p style="margin:0 0 16px;color:#333333;font-size:16px;">Dear ${escHtml(n.firstName || "friend")},</p>
        <h2 style="margin:0 0 12px;color:#1a2d4d;font-size:18px;">${escHtml(n.heading)}</h2>
        <p style="margin:0 0 16px;color:#555555;font-size:15px;">${escHtml(n.intro)}</p>
        ${rows.length ? `<div style="background-color:#f0f4f8;border-radius:8px;padding:16px;margin:0 0 24px;">${rows.map(([label, value]) =>
          `<p style="margin:0 0 8px;color:#555555;font-size:14px;"><strong>${escHtml(label)}:</strong> ${escHtml(value)}</p>`).join("")}</div>` : ""}
        ${n.note ? `<p style="margin:0 0 16px;color:#555555;font-size:15px;">${escHtml(n.note)}</p>` : ""}
        <p style="margin:0 0 16px;"><a href="${escHtml(n.button.href)}" style="display:inline-block;background-color:#1a2d4d;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-size:15px;font-weight:700;">${escHtml(n.button.label)}</a></p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
        <p style="margin:0;color:#999999;font-size:12px;text-align:center;">${escHtml(n.footer)}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  return { html, text };
}
