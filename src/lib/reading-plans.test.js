import { describe, it, expect } from "vitest";
import { BOOKS } from "@/lib/bible/refs";
import kjv from "@/assets/bible/kjv.json";
import { READING_PLANS, planDays, passageLabel, nextUnreadDay, streakBadges, topBadge, nicknameProblem, readingError, READING_POINTS_PER_DAY } from "./reading-plans";

describe("reading plans", () => {
  it("offers Proverbs in a month and the New Testament in 90 days", () => {
    const byId = Object.fromEntries(READING_PLANS.map((p) => [p.id, p.days]));
    expect(byId).toEqual({ "proverbs-31": 31, "gospels-30": 30, "psalms-50": 50, "new-testament-90": 90, "whole-bible-365": 365 });
  });

  it("covers all 66 books and 1,189 chapters of the Bible in 365 readings", () => {
    const days = planDays("whole-bible-365");
    const chapters = days.flatMap((d) => d.chapters);
    const expected = BOOKS.flatMap(([book, index]) => kjv[index].c.map((_, i) => ({ book, chapter: i + 1 })));
    expect(BOOKS).toHaveLength(66);
    expect(days).toHaveLength(365);
    expect(chapters).toHaveLength(1189);
    expect(chapters).toEqual(expected);
    expect(days.every((d) => d.chapters.length === 3 || d.chapters.length === 4)).toBe(true);
    expect(days[0].label).toBe("Genesis 1-3");
    expect(days[364].label).toBe("Revelation 19-22");
  });

  it("covers every chapter of each plan exactly once, in order, with no empty day", () => {
    const names = new Set(BOOKS.map((b) => b[0]));
    for (const plan of READING_PLANS) {
      const days = planDays(plan.id);
      expect(days).toHaveLength(plan.days);
      expect(days.every((d) => d.chapters.length > 0)).toBe(true);
      const read = days.flatMap((d) => d.chapters.map((c) => `${c.book} ${c.chapter}`));
      const expected = plan.books.flatMap(([book, n]) => Array.from({ length: n }, (_, i) => `${book} ${i + 1}`));
      expect(read).toEqual(expected);
      plan.books.forEach(([book]) => expect(names.has(book)).toBe(true));
    }
    expect(planDays("new-testament-90").flatMap((d) => d.chapters)).toHaveLength(260);
  });

  it("labels a day's passage, joining books when a day crosses into the next", () => {
    expect(planDays("proverbs-31")[0].label).toBe("Proverbs 1");
    expect(passageLabel([{ book: "Mark", chapter: 16 }, { book: "Luke", chapter: 1 }, { book: "Luke", chapter: 2 }])).toBe("Mark 16; Luke 1-2");
  });

  it("finds the next unread day and reports a finished plan", () => {
    expect(nextUnreadDay("proverbs-31", [1, 2, 4]).day).toBe(3);
    expect(nextUnreadDay("proverbs-31", Array.from({ length: 31 }, (_, i) => i + 1))).toBeNull();
  });

  it("awards streak badges at 7, 30 and 100 days in a row", () => {
    expect(streakBadges(6).map((b) => b.earned)).toEqual([false, false, false]);
    expect(streakBadges(7).map((b) => b.earned)).toEqual([true, false, false]);
    expect(streakBadges(30).map((b) => b.earned)).toEqual([true, true, false]);
    expect(streakBadges(100).map((b) => b.earned)).toEqual([true, true, true]);
    expect(topBadge(99)).toBe(30);
    expect(topBadge(0)).toBe(0);
  });

  it("gives 10 scoreboard points for a reading day", () => {
    expect(READING_POINTS_PER_DAY).toBe(10);
  });

  it("accepts plain nicknames and refuses emails, short names and official-sounding ones", () => {
    expect(nicknameProblem("Grace_77")).toBe("");
    expect(nicknameProblem("ab")).not.toBe("");
    expect(nicknameProblem("me@example.com")).not.toBe("");
    expect(nicknameProblem("Church Connect")).not.toBe("");
    expect(nicknameProblem("Ad-min")).not.toBe("");
    expect(nicknameProblem("a".repeat(21))).not.toBe("");
  });

  it("tells the person when a nickname was removed by an admin or is already taken", () => {
    expect(readingError({ message: "NICKNAME_NOT_ALLOWED" })).toBe("That nickname is not allowed. Please choose another.");
    expect(readingError({ message: "NICKNAME_TAKEN" })).toBe("That nickname is already taken. Please choose another.");
  });
});
