// Wording and rules for emails and texts about pastoral cases and life events.
import { safeName } from "../_shared/pastoral-notice.ts";

export type RecordKind = "case" | "life_event";
export type Role = "requester" | "leader" | "approver" | "altar" | "team";
export const EVENTS: Record<RecordKind, readonly string[]> = {
  case: ["status_changed", "new_request"],
  life_event: ["submitted", "awaiting_altar", "rejected", "approved", "assignment_updated"],
};
const CASE_STATUSES = ["Open", "In Progress", "Resolved", "Closed"];
const LIFE_EVENT_LABELS: Record<string, string> = {
  childbirth: "Childbirth", naming_dedication: "Naming / Dedication", marriage: "Marriage", bereavement: "Bereavement",
};
export const lifeEventLabel = (subtype: unknown) => LIFE_EVENT_LABELS[String(subtype)] || "Life event";

/** The saved record decides what is said, so a stale or repeated call sends nothing wrong. */
export function stateAllows(kind: RecordKind, event: string, state: string | null | undefined): boolean {
  if (kind === "case") return event === "new_request" ? true : CASE_STATUSES.includes(String(state));
  if (event === "submitted") return state === "awaiting_leader";
  if (event === "awaiting_altar") return state === "awaiting_altar_ministry";
  if (event === "rejected") return state === "rejected";
  return state === "approved" || state === "completed";
}

export interface RecordNoticeInput {
  kind: RecordKind; event: string; role: Role; firstName: string; church: string;
  status?: string | null; careType?: string | null; subject?: string | null;
  subtype?: string | null; subjectName?: string | null; eventDate?: string | null; pastorNames?: string[];
}

const ukDate = (d?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/**
 * Texts never carry a link, the case subject or anything a person typed freely:
 * only cleaned names and fixed wording.
 */
export function recordNotice(n: RecordNoticeInput) {
  const first = safeName(n.firstName, "there");
  const church = safeName(n.church, "Your church");
  const label = lifeEventLabel(n.subtype).replace(" / ", " or ");
  const person = safeName(n.subjectName, "a member");
  const date = ukDate(n.eventDate);
  let heading: string, intro: string, sms: string, note = "";
  const rows: [string, string][] = [];

  if (n.kind === "case") {
    if (n.event === "new_request") {
      const type = safeName(n.careType, "pastoral care");
      heading = "New pastoral care request";
      intro = `A new ${type} request has come in.`;
      sms = `a new ${type} pastoral care request has come in. Details are in the church app.`;
      rows.push(["Type", n.careType || ""]);
    } else {
      const status = CASE_STATUSES.includes(String(n.status)) ? String(n.status) : "updated";
      heading = "Pastoral care request updated";
      intro = `Your pastoral care request is now ${status}.`;
      sms = `your pastoral care request is now ${status}. Details are in the church app.`;
      rows.push(["Request", n.subject || ""], ["Status", status]);
    }
  } else {
    rows.push(["Life event", lifeEventLabel(n.subtype)], ["For", n.subjectName || ""], ["Date", date]);
    if (n.event === "submitted") {
      heading = "Life event awaiting your review";
      intro = `A ${label} request for ${person} is awaiting your review.`;
      sms = `a ${label} life event request for ${person} is awaiting your review in the church app.`;
    } else if (n.event === "awaiting_altar") {
      heading = "Life event awaiting final approval";
      intro = `A ${label} request for ${person} is awaiting final approval.`;
      sms = `a ${label} life event for ${person} is awaiting final approval in the church app.`;
    } else if (n.event === "rejected") {
      heading = "Life event request not approved";
      intro = `Your ${label} request was not approved.`;
      note = "Open the app to see the reason.";
      sms = `your ${label} life event request was not approved. The reason is in the church app.`;
    } else if (n.role === "team") {
      heading = n.event === "approved" ? "You have been assigned to a life event" : "Life event assignment updated";
      intro = `You have been assigned to a ${label} life event for ${person}${date ? ` on ${date}` : ""}.`;
      sms = `you have been assigned to a ${label} life event for ${person}${date ? ` on ${date}` : ""}. Details are in the church app.`;
    } else {
      const pastors = (n.pastorNames || []).map(p => safeName(p, "")).filter(Boolean).slice(0, 4);
      const done = n.event === "approved" ? "approved" : "updated";
      const who = pastors.length ? `Assigned pastor(s): ${pastors.join(", ")}.` : "The team will be in touch.";
      heading = n.event === "approved" ? "Life event approved" : "Life event assignment updated";
      intro = `Your ${label} request has been ${done}. ${who}`;
      sms = `your ${label} life event request has been ${done}. ${who}`;
    }
  }
  return { heading, intro, note, rows, sms: `Hi ${first}, ${sms} - ${church}` };
}
