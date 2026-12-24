// Shared wording and rules for Pastoral Care cases and life events.
export const CARE_STATUSES = ["Open", "In Progress", "Resolved", "Closed"];

export const CARE_CATEGORIES = [
  "Prayer Request", "Counselling", "Visitation", "Hospital Visit",
  "Bereavement", "Marriage", "Financial Support", "Other",
];

export const CARE_STATUS_COLORS = {
  "Open": "bg-accent/10 text-accent",
  "In Progress": "bg-primary/10 text-primary",
  "Resolved": "bg-chart-3/10 text-chart-3",
  "Closed": "bg-muted text-muted-foreground",
};

export const LIFE_EVENT_SUBTYPES = [
  { value: "childbirth", label: "Childbirth" },
  { value: "naming_dedication", label: "Naming / Dedication" },
  { value: "marriage", label: "Marriage" },
  { value: "bereavement", label: "Bereavement" },
];

// status: the case status a life event at this stage counts as (same rule the database applies).
export const LIFE_EVENT_STAGES = [
  { value: "awaiting_leader", label: "Awaiting Leader", status: "Open", color: "bg-accent/10 text-accent" },
  { value: "awaiting_altar_ministry", label: "Awaiting Altar Ministry", status: "In Progress", color: "bg-primary/10 text-primary" },
  { value: "approved", label: "Approved", status: "In Progress", color: "bg-chart-3/10 text-chart-3" },
  { value: "completed", label: "Completed", status: "Resolved", color: "bg-muted text-muted-foreground" },
  { value: "rejected", label: "Rejected", status: "Closed", color: "bg-destructive/10 text-destructive" },
];

const stageOf = (stage) => LIFE_EVENT_STAGES.find(s => s.value === stage);

export const lifeEventSubtypeLabel = (subtype) =>
  LIFE_EVENT_SUBTYPES.find(s => s.value === subtype)?.label || subtype || "";
export const lifeEventStageLabel = (stage) => stageOf(stage)?.label || stage || "";
export const lifeEventStageColor = (stage) => stageOf(stage)?.color || "";
export const lifeEventCareStatus = (stage) => stageOf(stage)?.status || null;
export const lifeEventTitle = (le) => `${lifeEventSubtypeLabel(le?.subtype)}: ${le?.subject_name || ""}`;

export const recordMemberName = (r) =>
  r?.members ? `${r.members.first_name || ""} ${r.members.last_name || ""}`.trim() : "";

// One filter for both lists: text search, an exact status/stage, and the day the record was created.
export function matchesRecordFilters({ text, state, createdAt }, { search = "", state: wanted = "All", from = "", to = "" } = {}) {
  const day = (createdAt || "").split("T")[0];
  return (text || "").toLowerCase().includes(search.trim().toLowerCase())
    && (wanted === "All" || !wanted || state === wanted)
    && (!from || day >= from)
    && (!to || day <= to);
}

// Cases and life events counted together under the four case statuses.
export function careStatusCounts(cases = [], lifeEvents = []) {
  const counts = { total: 0, Open: 0, "In Progress": 0, Resolved: 0, Closed: 0 };
  const add = (status) => {
    counts.total += 1;
    if (status in counts) counts[status] += 1;
  };
  cases.forEach(c => add(c.status));
  lifeEvents.forEach(le => add(lifeEventCareStatus(le.stage)));
  return counts;
}

export function downloadCsv(filename, headers, rows, safeCell) {
  const csv = [headers, ...rows].map(r => r.map(c => safeCell(c)).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = filename;
  a.click();
}
