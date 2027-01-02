// Builds the "complete the verse" check questions for every day of every reading plan.
// The finished list is loaded into a private database table (scripts/build-reading-check-bank.mjs);
// the browser never holds the answers. Same text in, same questions out.
import { BOOKS } from "./bible/refs";
import { READING_PLANS, planDays } from "./reading-plans";

export const CHECK_QUESTIONS_PER_DAY = 8;
// How many questions a person answers, and how many tries they get per reading per day.
// Must match start_personal_reading_check / submit_personal_reading_check in the database.
export const CHECK_QUESTION_COUNT = 2;
export const CHECK_TRIES_PER_DAY = 3;

// Common words that could be guessed without reading the passage.
const COMMON = new Set((
  "which there their these those would should could shall shalt unto thine because therefore wherefore before after " +
  "again against about every neither whosoever whatsoever where while being having things thing might among under " +
  "above other others between through without within until hence thence whence cometh goeth saith doeth maketh " +
  "saying spake things great people children"
).split(" "));

function rng(seed) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A word without the punctuation around it; words with an apostrophe or hyphen inside are left out.
const bare = (w) => { const t = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ""); return /^[A-Za-z]+$/.test(t) ? t : ""; };
// Translators' footnotes are printed inside some verses ("word...: Heb. other word"); those verses are skipped.
const hasFootnote = (text) => /\.\.\.|: (Heb|Gr|or|Chaldee|that is)\b|\bHeb\.|\bGr\./.test(text);

function usable(text) {
  const words = text.split(/\s+/);
  return !hasFootnote(text) && words.length >= 8 && words.length <= 45 && text.length <= 240;
}

function shuffle(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Questions for one day: spread over its chapters, wrong choices taken from the same passage. */
export function dayCheckQuestions(kjv, planId, day, perDay = CHECK_QUESTIONS_PER_DAY) {
  const rand = rng(`reading-check:${planId}:${day.day}`);
  const chapters = day.chapters.map((c) => {
    const bookIdx = BOOKS.find((b) => b[0] === c.book)?.[1];
    const verses = (kjv?.[bookIdx]?.c?.[c.chapter - 1] || []).map((t, i) => ({ text: String(t || "").trim(), ref: `${c.book} ${c.chapter}:${i + 1}` }));
    return shuffle(verses.filter((v) => usable(v.text)), rand);
  });
  const pool = [...new Set(chapters.flat().flatMap((v) => v.text.split(/\s+/).map(bare)).filter((w) => w.length >= 5 && !COMMON.has(w.toLowerCase())))];
  const out = [];
  let guard = 0;
  while (out.length < perDay && guard < perDay * 40 && chapters.some((c) => c.length)) {
    const list = chapters[guard % chapters.length];
    guard += 1;
    const verse = list.shift();
    if (!verse) continue;
    const words = verse.text.split(/\s+/);
    const lower = words.map((w) => w.replace(/[^A-Za-z]/g, "").toLowerCase());
    const picks = words
      .map((w, i) => ({ word: bare(w), i }))
      .filter((x) => x.word.length >= 5 && !COMMON.has(x.word.toLowerCase()) && lower.filter((l) => l === x.word.toLowerCase()).length === 1);
    if (!picks.length) continue;
    const chosen = picks[Math.floor(rand() * picks.length)];
    const seen = new Set([chosen.word.toLowerCase()]);
    const wrong = [];
    for (const w of shuffle(pool, rand)) {
      const k = w.toLowerCase();
      if (seen.has(k) || lower.includes(k)) continue;
      seen.add(k);
      wrong.push(w);
      if (wrong.length === 3) break;
    }
    if (wrong.length < 3) continue;
    const options = shuffle([chosen.word, ...wrong], rand);
    const masked = words.map((w, i) => (i === chosen.i ? w.replace(chosen.word, "______") : w)).join(" ");
    out.push({
      plan_id: planId,
      day_number: day.day,
      prompt: `Complete the verse (${verse.ref}):\n\n"${masked}"`,
      options,
      correct_index: options.indexOf(chosen.word),
      reference: verse.ref,
    });
  }
  return out;
}

/** Every question for every plan, numbered from 1. */
export function buildReadingCheckBank(kjv, perDay = CHECK_QUESTIONS_PER_DAY) {
  const rows = READING_PLANS.flatMap((plan) => planDays(plan.id).flatMap((day) => dayCheckQuestions(kjv, plan.id, day, perDay)));
  return rows.map((row, i) => ({ id: i + 1, ...row }));
}

/** What the check screen shows after the server has marked the answers. */
export function checkOutcome(data) {
  const marks = Array.isArray(data?.results) ? data.results.map((r) => r === true) : [];
  return { passed: data?.passed === true, marks, triesLeft: Math.max(0, Number(data?.tries_left) || 0) };
}
