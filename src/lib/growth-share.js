// Public links only: never attach account ids or private church URLs.
export const PUBLIC_SITE_URL = "https://app.churchmanagementsuite.org";
export function churchRecommendation() {
  return { title: "ChurchConnect", text: "Make more time for ministry with ChurchConnect: members, attendance, follow-ups and pastoral care in one place.", url: `${PUBLIC_SITE_URL}/` };
}
export function triviaShare(attempt, streak) {
  return { title: "My Bible Trivia result", text: `I scored ${attempt.correct_count}/${attempt.total_count} in today's Bible Trivia on ChurchConnect!${streak > 0 ? ` My streak: ${streak} day${streak === 1 ? "" : "s"}.` : ""} Try Bible Trivia with Personal Sermon Notes.`, url: `${PUBLIC_SITE_URL}/notes` };
}
