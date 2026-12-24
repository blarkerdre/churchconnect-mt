// Wording and rules for pastor appointment emails and texts.
import { escHtml, safeName } from "../_shared/pastoral-notice.ts";
export { APP_BASE, contactFor, escHtml, safeName, type ContactRow } from "../_shared/pastoral-notice.ts";
export type AppointmentEvent = "booked" | "cancelled" | "updated" | "reminder_day" | "reminder_hour";
export type Role = "pastor" | "member";

/** Only video rooms the app created itself are ever put in an email. */
export function generatedMeetingLink(link: unknown): string | null {
  return typeof link === "string" && /^https:\/\/meet\.jit\.si\/Pastoral-[0-9a-f]{32}$/.test(link) ? link : null;
}

export function formatWhen(iso: string, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  };
  let text: string;
  try { text = new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(new Date(iso)); }
  catch { text = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Europe/London" }).format(new Date(iso)); }
  return text.replace(/,/g, "");
}

/** Who is told: both on booking and for reminders, everyone but the person who cancelled, and the member when details change. */
export function recipientsFor(event: AppointmentEvent, p: { pastorUserId: string; memberUserId: string | null; actor: string | null }) {
  if (event === "booked" || event === "reminder_day" || event === "reminder_hour") return { pastor: true, member: true };
  if (event === "updated") return { pastor: false, member: true };
  return { pastor: p.actor !== p.pastorUserId, member: !p.actor || p.actor !== p.memberUserId };
}

/**
 * Reminders go out the day before and again about an hour before (chosen by the owner).
 * The job runs every hour, so "day" means 23.5-24.5 hours ahead and "hour" 30-90 minutes ahead;
 * the wider windows only catch up after a missed run. A booking made in the last 2 hours
 * has just had its confirmation, so it gets no day-before reminder.
 */
export function remindersDue(startsAt: string, createdAt: string, now: Date): ("day" | "hour")[] {
  const minutes = (new Date(startsAt).getTime() - now.getTime()) / 60000;
  const bookedMinutesAgo = (now.getTime() - new Date(createdAt).getTime()) / 60000;
  const due: ("day" | "hour")[] = [];
  if (minutes > 20 * 60 && minutes <= 24 * 60 + 30 && bookedMinutesAgo >= 120) due.push("day");
  if (minutes > 15 && minutes <= 90) due.push("hour");
  return due;
}

export interface NoticeInput {
  event: AppointmentEvent; role: Role; firstName: string; pastorName: string; memberName: string;
  when: string; mode: string; church: string;
}
const how = (mode: string) => (mode === "video" ? "video call" : "in-person");

/** Texts never carry a link or free text written by a person. */
export function smsText(n: NoticeInput): string {
  const first = safeName(n.firstName, "there");
  const other = n.role === "pastor" ? safeName(n.memberName, "a member") : safeName(n.pastorName, "the pastor");
  const church = safeName(n.church, "Your church");
  if (n.event === "reminder_day") return `Hi ${first}, a reminder of your ${how(n.mode)} appointment with ${other} tomorrow, ${n.when}. - ${church}`;
  if (n.event === "reminder_hour") return `Hi ${first}, your ${how(n.mode)} appointment with ${other} starts soon, at ${n.when}.${n.mode === "video" ? " Join from the church app or your email." : ""} - ${church}`;
  if (n.event === "cancelled") return `Hi ${first}, the ${how(n.mode)} appointment with ${other} on ${n.when} was cancelled. - ${church}`;
  if (n.event === "updated") return `Hi ${first}, the details of your appointment with ${other} on ${n.when} changed. Please check the church app. - ${church}`;
  if (n.role === "pastor") return `Hi ${first}, ${other} booked a ${how(n.mode)} appointment with you for ${n.when}. Details are in the church app. - ${church}`;
  return `Hi ${first}, your ${how(n.mode)} appointment with ${other} is booked for ${n.when}. ${n.mode === "video" ? "The video link is in the church app and your email." : "Details are in the church app."} - ${church}`;
}

export function emailContent(n: NoticeInput & { location?: string | null; videoLink?: string | null; appUrl: string }) {
  const other = n.role === "pastor" ? (n.memberName || "a member") : (n.pastorName || "the pastor");
  const reminder = n.event === "reminder_day" || n.event === "reminder_hour";
  const heading = reminder ? "Appointment reminder" : n.event === "cancelled" ? "Appointment cancelled" : n.event === "updated" ? "Appointment details updated" : "Appointment confirmed";
  const intro = reminder ? `Your appointment with ${other} ${n.event === "reminder_day" ? "is tomorrow" : "starts soon"}.`
    : n.event === "cancelled" ? `The appointment with ${other} was cancelled.`
    : n.event === "updated" ? `The details of your appointment with ${other} changed.`
    : n.role === "pastor" ? `${other} booked an appointment with you.` : `Your appointment with ${other} is booked.`;
  const link = n.event !== "cancelled" && n.mode === "video" ? generatedMeetingLink(n.videoLink) : null;
  const place = n.event !== "cancelled" && n.mode !== "video" && n.location ? n.location : null;
  const kind = n.mode === "video" ? "Video call" : "In person";
  const joinNote = n.event !== "cancelled" && n.mode === "video" && !link ? "Open the app to join the video call." : "";
  const text = [`Hi ${n.firstName || "there"},`, "", intro, "", `When: ${n.when}`, `How: ${kind}`,
    ...(place ? [`Where: ${place}`] : []), ...(link ? [`Join the video call: ${link}`] : []), ...(joinNote ? [joinNote] : []),
    "", `See your appointments: ${n.appUrl}`, "", "God bless,", n.church].join("\n");
  const button = (href: string, label: string, bg: string) =>
    `<p style="margin:0 0 16px;"><a href="${escHtml(href)}" style="display:inline-block;background-color:${bg};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-size:15px;font-weight:700;">${label}</a></p>`;
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 16px;"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <tr><td style="background-color:#1a2d4d;padding:24px 32px;text-align:center;"><h1 style="margin:0;color:#ffffff;font-size:20px;">${escHtml(n.church)}</h1></td></tr>
      <tr><td style="padding:32px;">
        <p style="margin:0 0 16px;color:#333333;font-size:16px;">Dear ${escHtml(n.firstName || "friend")},</p>
        <h2 style="margin:0 0 12px;color:#1a2d4d;font-size:18px;">${heading}</h2>
        <p style="margin:0 0 16px;color:#555555;font-size:15px;">${escHtml(intro)}</p>
        <div style="background-color:#f0f4f8;border-radius:8px;padding:16px;margin:0 0 24px;">
          <p style="margin:0 0 8px;color:#555555;font-size:14px;"><strong>When:</strong> ${escHtml(n.when)}</p>
          <p style="margin:0;color:#555555;font-size:14px;"><strong>How:</strong> ${kind}</p>
          ${place ? `<p style="margin:8px 0 0;color:#555555;font-size:14px;"><strong>Where:</strong> ${escHtml(place)}</p>` : ""}
        </div>
        ${link ? button(link, "Join video call", "#b8860b") : ""}
        ${joinNote ? `<p style="margin:0 0 16px;color:#555555;font-size:15px;">${joinNote}</p>` : ""}
        ${button(n.appUrl, "See my appointments", "#1a2d4d")}
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
        <p style="margin:0;color:#999999;font-size:12px;text-align:center;">This is an automated notice about a pastoral appointment.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  return { subject: `${heading}: ${n.when}`, html, text };
}
