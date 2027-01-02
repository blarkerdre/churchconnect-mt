import { describe, it, expect } from "vitest";
import kjv from "@/assets/bible/kjv.json";
import { BOOKS } from "@/lib/bible/refs";
import { READING_PLANS, planDays } from "./reading-plans";
import { buildReadingCheckBank, checkOutcome, CHECK_QUESTIONS_PER_DAY, CHECK_QUESTION_COUNT, CHECK_TRIES_PER_DAY } from "./reading-check-questions";

const bank = buildReadingCheckBank(kjv);

describe("reading check questions", () => {
  it("asks two questions and allows three tries a day", () => {
    expect(CHECK_QUESTION_COUNT).toBe(2);
    expect(CHECK_TRIES_PER_DAY).toBe(3);
  });

  it("has a full set of questions for every day of every plan", () => {
    for (const plan of READING_PLANS) {
      for (const day of planDays(plan.id)) {
        expect(bank.filter((q) => q.plan_id === plan.id && q.day_number === day.day)).toHaveLength(CHECK_QUESTIONS_PER_DAY);
      }
    }
  });

  it("takes every question from that day's own passage", () => {
    for (const q of bank) {
      const day = planDays(q.plan_id)[q.day_number - 1];
      const [, book, chapter] = q.reference.match(/^(.+) (\d+):\d+$/);
      expect(day.chapters.some((c) => c.book === book && c.chapter === Number(chapter))).toBe(true);
    }
  });

  it("blanks exactly one word, and only the right choice completes the verse", () => {
    for (const q of bank) {
      const [, book, chapter, verse] = q.reference.match(/^(.+) (\d+):(\d+)$/);
      const text = kjv[BOOKS.find((b) => b[0] === book)[1]].c[chapter - 1][verse - 1].trim();
      expect(q.prompt.split("______")).toHaveLength(2);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
      expect(q.prompt.replace("______", q.options[q.correct_index])).toContain(text);
      const words = text.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/);
      q.options.forEach((o, i) => { if (i !== q.correct_index) expect(words).not.toContain(o.toLowerCase()); });
    }
  });

  it("builds the same questions every time", () => {
    expect(buildReadingCheckBank(kjv)).toEqual(bank);
  });

  it("counts the day only when the server says every answer was right", () => {
    expect(checkOutcome({ passed: true, results: [true, true], tries_left: 2 })).toEqual({ passed: true, marks: [true, true], triesLeft: 2 });
    expect(checkOutcome({ passed: false, results: [true, false], tries_left: 1 })).toEqual({ passed: false, marks: [true, false], triesLeft: 1 });
    expect(checkOutcome({ passed: "yes" }).passed).toBe(false);
    expect(checkOutcome(null)).toEqual({ passed: false, marks: [], triesLeft: 0 });
  });
});
