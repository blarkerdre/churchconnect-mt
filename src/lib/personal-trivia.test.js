import { describe, it, expect } from "vitest";
import {
  DAILY_QUIZ_COUNT,
  seededRng,
  gradePersonalQuiz,
  effectiveStreak,
  utcDateKey,
} from "./personal-trivia";

describe("personal-trivia", () => {
  it("produces deterministic sequences for the same date seed and differs across dates", () => {
    const a = seededRng("personal-trivia:2026-12-29");
    const b = seededRng("personal-trivia:2026-12-29");
    const c = seededRng("personal-trivia:2026-12-30");
    const seqA = [a(), a(), a(), a(), a()];
    const seqB = [b(), b(), b(), b(), b()];
    const seqC = [c(), c(), c(), c(), c()];
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it("grades 5-question quizzes with 20 pts per correct answer and +10 perfect bonus", () => {
    const questions = Array.from({ length: DAILY_QUIZ_COUNT }, (_, i) => ({
      prompt: `Q${i}`,
      options: ["A", "B", "C", "D"],
      correct_index: i % 4,
      reference: "John 3:16",
      explanation: "Test",
    }));

    const perfect = gradePersonalQuiz(questions, { 0: 0, 1: 1, 2: 2, 3: 3, 4: 0 });
    expect(perfect.correctCount).toBe(5);
    expect(perfect.perfectBonus).toBe(10);
    expect(perfect.score).toBe(110);

    const partial = gradePersonalQuiz(questions, { 0: 0, 1: 1, 2: 0 });
    expect(partial.correctCount).toBe(2);
    expect(partial.perfectBonus).toBe(0);
    expect(partial.score).toBe(40);

    const zero = gradePersonalQuiz(questions, {});
    expect(zero.correctCount).toBe(0);
    expect(zero.score).toBe(0);
  });

  it("keeps streak active for today or yesterday and resets after a missed day", () => {
    expect(effectiveStreak({ current_streak: 4, last_played_date: "2026-12-29" }, "2026-12-29")).toBe(4);
    expect(effectiveStreak({ current_streak: 4, last_played_date: "2026-12-28" }, "2026-12-29")).toBe(4);
    expect(effectiveStreak({ current_streak: 4, last_played_date: "2026-12-27" }, "2026-12-29")).toBe(0);
    expect(effectiveStreak(null, "2026-12-29")).toBe(0);
  });

  it("formats UTC dates as YYYY-MM-DD", () => {
    expect(utcDateKey(new Date("2026-12-29T23:59:59Z"))).toBe("2026-12-29");
  });
});