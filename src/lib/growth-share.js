// Public links only: never attach account ids or private church URLs.
export const PUBLIC_SITE_URL = "https://app.churchmanagementsuite.org";
export function churchRecommendation() {
  return { title: "ChurchConnect", text: "Make more time for ministry with ChurchConnect: members, attendance, follow-ups and pastoral care in one place.", url: `${PUBLIC_SITE_URL}/` };
}
export function triviaShare(attempt, streak) {
  return { title: "My Bible Trivia result", text: `I scored ${attempt.correct_count}/${attempt.total_count} in today's Bible Trivia on ChurchConnect!${streak > 0 ? ` My streak: ${streak} day${streak === 1 ? "" : "s"}.` : ""} Try Bible Trivia with Personal Sermon Notes.`, url: `${PUBLIC_SITE_URL}/notes` };
}
// A streak milestone only: no nickname, email, notes or reading history.
export function milestoneShare(kind, days) {
  const what = kind === "reading" ? "Bible reading" : "Bible Trivia";
  return { title: "My streak milestone", text: `I reached a ${days}-day ${what} streak with My Sermon Notes on ChurchConnect!`, url: `${PUBLIC_SITE_URL}/notes` };
}
