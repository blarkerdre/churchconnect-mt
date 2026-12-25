export const EVENTS = ["created", "assigned", "status_changed", "referral_created", "referral_assigned", "referral_updated", "overdue"] as const;
export type NoticeEvent = typeof EVENTS[number];
export function followupNotice(event: NoticeEvent, status: string, due: string | null) {
  const headings: Record<NoticeEvent, string> = {
    created: "New follow-up task", assigned: "Follow-up task assigned", status_changed: "Follow-up status updated",
    referral_created: "New sign-post referral", referral_assigned: "Sign-post referral assigned", referral_updated: "Sign-post referral updated", overdue: "Overdue follow-up reminder",
  };
  const heading = headings[event];
  return { heading, intro: `${heading}. Please open Follow-ups to view the details.`,
    rows: [["Status", status], ...(due ? [["Due date", due]] : [])] as [string, string][],
    sms: `${heading}. Please sign in to your church app and open Follow-ups.` };
}
export function noticeRecipients(event: NoticeEvent, record: { assigned_to?: string | null; assigned_leader_id?: string | null; created_by?: string | null; referred_by?: string | null }, actor: string | null) {
  const ids = event === "created" || event === "assigned" || event === "overdue" ? [record.assigned_to]
    : event === "status_changed" ? [record.created_by, record.assigned_to]
    : event === "referral_updated" ? [record.referred_by, record.assigned_leader_id]
    : [record.assigned_leader_id];
  return [...new Set(ids.filter((id): id is string => !!id && id !== actor))];
}
export function isOverdue(status: string, due: string | null, today: string) {
  return (status === "Pending" || status === "In Progress") && !!due && due < today;
}
