// Bible reading plans for My Sermon Notes.
// Plan ids and lengths must match personal_reading_plan_length() in the database,
// and READING_POINTS_PER_DAY must match the scoreboard's reading points there.

export const READING_POINTS_PER_DAY = 10;
export const STREAK_MILESTONES = [7, 30, 100];
export const DAILY_TICK_LIMIT = 10;

const GOSPELS = [["Matthew", 28], ["Mark", 16], ["Luke", 24], ["John", 21]];
const NEW_TESTAMENT = [
  ...GOSPELS,
  ["Acts", 28], ["Romans", 16], ["1 Corinthians", 16], ["2 Corinthians", 13], ["Galatians", 6],
  ["Ephesians", 6], ["Philippians", 4], ["Colossians", 4], ["1 Thessalonians", 5], ["2 Thessalonians", 3],
  ["1 Timothy", 6], ["2 Timothy", 4], ["Titus", 3], ["Philemon", 1], ["Hebrews", 13], ["James", 5],
  ["1 Peter", 5], ["2 Peter", 3], ["1 John", 5], ["2 John", 1], ["3 John", 1], ["Jude", 1], ["Revelation", 22],
];

const OLD_TESTAMENT = [
  ["Genesis", 50], ["Exodus", 40], ["Leviticus", 27], ["Numbers", 36], ["Deuteronomy", 34],
  ["Joshua", 24], ["Judges", 21], ["Ruth", 4], ["1 Samuel", 31], ["2 Samuel", 24],
  ["1 Kings", 22], ["2 Kings", 25], ["1 Chronicles", 29], ["2 Chronicles", 36], ["Ezra", 10],
  ["Nehemiah", 13], ["Esther", 10], ["Job", 42], ["Psalms", 150], ["Proverbs", 31],
  ["Ecclesiastes", 12], ["Song of Solomon", 8], ["Isaiah", 66], ["Jeremiah", 52], ["Lamentations", 5],
  ["Ezekiel", 48], ["Daniel", 12], ["Hosea", 14], ["Joel", 3], ["Amos", 9], ["Obadiah", 1],
  ["Jonah", 4], ["Micah", 7], ["Nahum", 3], ["Habakkuk", 3], ["Zephaniah", 3],
  ["Haggai", 2], ["Zechariah", 14], ["Malachi", 4],
];

export const READING_PLANS = [
  { id: "proverbs-31", title: "Proverbs in a month", description: "One chapter of Proverbs a day.", days: 31, books: [["Proverbs", 31]] },
  { id: "gospels-30", title: "The Gospels in 30 days", description: "Matthew, Mark, Luke and John, about three chapters a day.", days: 30, books: GOSPELS },
  { id: "psalms-50", title: "Psalms in 50 days", description: "Three psalms a day.", days: 50, books: [["Psalms", 150]] },
  { id: "new-testament-90", title: "New Testament in 90 days", description: "Matthew to Revelation, about three chapters a day.", days: 90, books: NEW_TESTAMENT },
  { id: "whole-bible-365", title: "The whole Bible in a year", description: "All 66 books, Genesis to Revelation, in 365 readings of three or four chapters. Start any day and read at your own pace.", days: 365, books: [...OLD_TESTAMENT, ...NEW_TESTAMENT] },
];

export const DEFAULT_PLAN_ID = READING_PLANS[0].id;

export function getPlan(id) {
  return READING_PLANS.find((p) => p.id === id) || null;
}

export function passageLabel(chapters) {
  const groups = [];
  for (const c of chapters) {
    const last = groups[groups.length - 1];
    if (last && last.book === c.book && last.to + 1 === c.chapter) last.to = c.chapter;
    else groups.push({ book: c.book, from: c.chapter, to: c.chapter });
  }
  return groups.map((g) => `${g.book} ${g.from === g.to ? g.from : `${g.from}-${g.to}`}`).join("; ");
}

const cache = new Map();
// Every day of a plan: [{ day, chapters: [{ book, chapter }], label }], chapters shared out evenly in order.
export function planDays(id) {
  if (cache.has(id)) return cache.get(id);
  const plan = getPlan(id);
  if (!plan) return [];
  const all = plan.books.flatMap(([book, count]) => Array.from({ length: count }, (_, i) => ({ book, chapter: i + 1 })));
  const days = Array.from({ length: plan.days }, (_, i) => {
    const chapters = all.slice(Math.floor((i * all.length) / plan.days), Math.floor(((i + 1) * all.length) / plan.days));
    return { day: i + 1, chapters, label: passageLabel(chapters) };
  });
  cache.set(id, days);
  return days;
}

// The first day not yet ticked, or null when the plan is finished.
export function nextUnreadDay(planId, doneDays) {
  const done = doneDays instanceof Set ? doneDays : new Set(doneDays || []);
  return planDays(planId).find((d) => !done.has(d.day)) || null;
}

// Badges come from the longest run of days in a row.
export function streakBadges(longestStreak) {
  const best = Number(longestStreak) || 0;
  return STREAK_MILESTONES.map((days) => ({ days, earned: best >= days }));
}

export function topBadge(longestStreak) {
  const earned = streakBadges(longestStreak).filter((b) => b.earned);
  return earned.length ? earned[earned.length - 1].days : 0;
}

// Same rule the database enforces; returns a message or "" when the nickname is fine.
export function nicknameProblem(raw) {
  const name = String(raw || "").trim().replace(/\s+/g, " ");
  const key = name.toLowerCase().replace(/[ _-]/g, "");
  if (name.length < 3 || name.length > 20 || key.length < 3) return "Use 3 to 20 characters.";
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(name)) return "Use letters, numbers, spaces, hyphens or underscores only.";
  if (/(admin|support|moderator|official|churchconnect|domifort)/.test(key)) return "That nickname looks like an official name. Please choose another.";
  return "";
}

export function readingError(error) {
  const msg = String(error?.message || "");
  if (msg.includes("PLAN_REQUIRED")) return "An active personal plan or free trial is needed for this.";
  if (msg.includes("DAILY_LIMIT")) return `You can tick up to ${DAILY_TICK_LIMIT} readings a day. Carry on tomorrow.`;
  if (msg.includes("CHECK_TRIES_USED")) return "You have used today's 3 tries for this reading. Read it again and come back tomorrow.";
  if (msg.includes("CHECK_EXPIRED")) return "Those questions are no longer open. Please start the quick check again.";
  if (msg.includes("CHECK_UNAVAILABLE")) return "The questions for this reading are not available just now. Please try again later.";
  if (msg.includes("UNDO_TODAY_ONLY")) return "A reading can only be unticked on the day it was ticked.";
  if (msg.includes("NICKNAME_TAKEN")) return "That nickname is already taken. Please choose another.";
  if (msg.includes("NICKNAME_NOT_ALLOWED")) return "That nickname is not allowed. Please choose another.";
  if (msg.includes("NICKNAME_INVALID")) return "Use 3 to 20 letters, numbers, spaces, hyphens or underscores, and avoid official-sounding names.";
  return "Something went wrong. Please check your connection and try again.";
}
