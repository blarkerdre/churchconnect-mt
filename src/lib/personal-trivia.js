import { generateTriviaQuestions } from "@/lib/trivia-generator";

export const DAILY_QUIZ_COUNT = 5;
export const POINTS_PER_CORRECT = 20;
export const PERFECT_BONUS = 10;

export function utcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function seededRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function generateDailyPersonalQuiz(dateKey = utcDateKey()) {
  const rng = seededRng(`personal-trivia:${dateKey}`);
  return generateTriviaQuestions(DAILY_QUIZ_COUNT, rng);
}

export async function generatePracticeQuiz(count = DAILY_QUIZ_COUNT) {
  return generateTriviaQuestions(count, Math.random);
}

export function gradePersonalQuiz(questions, answers) {
  const list = Array.isArray(questions) ? questions : [];
  let correctCount = 0;
  const results = list.map((q, idx) => {
    const selectedIndex = answers?.[idx] ?? null;
    const isCorrect = selectedIndex === q.correct_index;
    if (isCorrect) correctCount += 1;
    return {
      index: idx,
      selectedIndex,
      correctIndex: q.correct_index,
      isCorrect,
      reference: q.reference,
      explanation: q.explanation,
    };
  });
  const totalCount = list.length;
  const perfectBonus = totalCount > 0 && correctCount === totalCount ? PERFECT_BONUS : 0;
  const score = correctCount * POINTS_PER_CORRECT + perfectBonus;
  return { correctCount, totalCount, score, perfectBonus, results };
}

export function effectiveStreak(streak, todayKey = utcDateKey()) {
  if (!streak?.last_played_date || !streak?.current_streak) return 0;
  const last = String(streak.last_played_date).slice(0, 10);
  if (last === todayKey) return streak.current_streak;
  const yesterday = new Date(`${todayKey}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return last === utcDateKey(yesterday) ? streak.current_streak : 0;
}