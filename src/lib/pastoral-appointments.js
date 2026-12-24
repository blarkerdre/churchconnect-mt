// Shared wording and rules for pastor appointments.
export const APPOINTMENT_MODES = [
  { value: "video", label: "Video call" },
  { value: "physical", label: "In person" },
];
export const appointmentModeLabel = (mode) => APPOINTMENT_MODES.find(m => m.value === mode)?.label || mode || "";

export const APPOINTMENT_STATUS_COLORS = {
  "Scheduled": "bg-primary/10 text-primary",
  "Completed": "bg-chart-3/10 text-chart-3",
  "Cancelled": "bg-muted text-muted-foreground",
  "No Show": "bg-destructive/10 text-destructive",
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const SLOT_LENGTHS = [15, 20, 30, 45, 60, 90];
export const DEFAULT_TIME_ZONE = "Europe/London";

// Today's date (YYYY-MM-DD) where the church is, not where the device is.
export function churchToday(timeZone = DEFAULT_TIME_ZONE, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

export const formatDay = (isoDate) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export const formatAppointmentTime = (iso, timeZone = DEFAULT_TIME_ZONE) =>
  new Date(iso).toLocaleString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone,
  });

// Open times that fit the chosen kind of meeting and pastor.
export function slotsForChoice(slots = [], { mode, pastorId } = {}) {
  return slots.filter(s => (!mode || (s.modes || []).includes(mode)) && (!pastorId || pastorId === "any" || s.pastor_user_id === pastorId));
}

export const slotDates = (slots = []) => [...new Set(slots.map(s => s.slot_date))].sort();

// A video link is only ever opened when it is a plain https address.
export const safeMeetingLink = (link) => (/^https:\/\/[^\s<>"']+$/i.test(link || "") ? link : null);

// Who may do what with an appointment. The server enforces the same rules.
export function appointmentActions({ appointment, userId, isAdmin, myMemberId, now = new Date() }) {
  if (!appointment || !userId) return { canCancel: false, canManage: false, canRecordOutcome: false };
  const isOwnAppointment = !!myMemberId && appointment.member_id === myMemberId;
  const isPastor = appointment.pastor_user_id === userId;
  const scheduled = appointment.status === "Scheduled";
  const canManage = (isPastor || !!isAdmin) && !isOwnAppointment && appointment.status !== "Cancelled";
  return {
    canCancel: scheduled && (isOwnAppointment || isPastor || !!isAdmin || appointment.booked_by === userId),
    canManage,
    canRecordOutcome: canManage && scheduled && new Date(appointment.starts_at) <= now,
  };
}

// Returns what is wrong with a set of pastor times, or null when it can be saved.
export function availabilityProblem(form) {
  if (!form.pastor_user_id) return "Choose a pastor";
  if (form.kind === "weekly" && (form.weekday === "" || form.weekday == null)) return "Choose a day of the week";
  if (form.kind !== "weekly" && !form.specific_date) return "Choose a date";
  if (form.kind === "day_off") return null;
  if (!form.start_time || !form.end_time || form.end_time <= form.start_time) return "The end time must be after the start time";
  if (!form.modes?.length) return "Choose video, in person or both";
  if (form.video_link && !safeMeetingLink(form.video_link.trim())) return "The video link must start with https://";
  return null;
}

export function availabilityLabel(rule) {
  const day = rule.specific_date ? formatDay(rule.specific_date) : `Every ${WEEKDAYS[rule.weekday]}`;
  if (rule.unavailable) return `${day} - not available`;
  return `${day}, ${String(rule.start_time).slice(0, 5)}-${String(rule.end_time).slice(0, 5)} (${rule.slot_minutes} min each)`;
}
