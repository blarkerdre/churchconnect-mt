import { describe, it, expect } from "vitest";
import { churchRecommendation, triviaShare, PUBLIC_SITE_URL } from "./growth-share";

describe("public growth sharing", () => {
  it("shares only score and streak, never account or note data", () => {
    const payload = triviaShare({ correct_count: 4, total_count: 5, user_id: "private-user", email: "private@example.com", notes: "private-note", tenant_id: "private-church" }, 3);
    expect(payload.text).toContain("4/5");
    expect(payload.text).toContain("3 days");
    expect(payload.url).toBe(`${PUBLIC_SITE_URL}/notes`);
    expect(JSON.stringify(payload)).not.toMatch(/private-user|private@example.com|private-note|private-church/);
  });
  it("never links a church recommendation to a private tenant", () => {
    expect(churchRecommendation().url).toBe(`${PUBLIC_SITE_URL}/`);
    expect(churchRecommendation().url).not.toContain("/t/");
  });
});
