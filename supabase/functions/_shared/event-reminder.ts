// Decides whether an event reminder is due on this hourly run.
// Day reminders ("1 day before") go out once, on the DAY_REMINDER_HOUR run.
// Hour reminders go out on the run closest to that many hours before the start.
export const DAY_REMINDER_HOUR = 7; // UTC

export interface ReminderEvent {
  event_date: string;
  start_time?: string | null;
  reminder_days_before?: number[] | null;
  reminder_hours_before?: number[] | null;
}

export function reminderDue(event: ReminderEvent, now: Date): { notify: boolean; diffDays: number; done: boolean } {
  const today = now.toISOString().split("T")[0];
  const diffDays = Math.round((new Date(event.event_date).getTime() - new Date(today).getTime()) / 86400000);
  const hour = now.getUTCHours();
  const days = event.reminder_days_before || [];
  const hours = event.start_time ? (event.reminder_hours_before || []) : [];

  let notify = days.includes(diffDays) && hour === DAY_REMINDER_HOUR;
  let diffHours = Infinity;
  if (event.start_time) {
    diffHours = Math.round((new Date(`${event.event_date}T${event.start_time}Z`).getTime() - now.getTime()) / 3600000);
    if (diffHours >= 0 && hours.includes(diffHours)) notify = true;
  }

  const dayLeft = days.some((d) => d < diffDays || (d === diffDays && hour < DAY_REMINDER_HOUR));
  const hourLeft = hours.some((h) => h < diffHours);
  return { notify, diffDays, done: !dayLeft && !hourLeft };
}
