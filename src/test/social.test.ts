import { describe, it, expect } from "vitest";
import { socialDescription, socialUpload, storyAvailable, socialDestination } from "@/lib/social";
describe("social content rules", () => {
  it("stories have no description", () => {
    expect(() => socialDescription("story", "Caption")).toThrow();
    expect(socialDescription("story", "")).toBe("");
  });
  it("only posts accept descriptions", () =>
    expect(socialDescription("post", "EX GAMING")).toBe("EX GAMING"));
  it("a story expires exactly after 24 hours", () => {
    const start = Date.parse("2026-11-16T08:00:00Z");
    const expiry = "2026-11-17T08:00:00Z";
    expect(storyAvailable(expiry, start + 86400000 - 1)).toBe(true);
    expect(storyAvailable(expiry, start + 86400000)).toBe(false);
  });
  it("media is limited to photos and videos at 500 MB", () => {
    expect(
      socialUpload.safeParse({ kind: "post", mime: "video/mp4", bytes: 524288000 }).success,
    ).toBe(true);
    expect(
      socialUpload.safeParse({ kind: "post", mime: "video/mp4", bytes: 524288001 }).success,
    ).toBe(false);
    expect(
      socialUpload.safeParse({ kind: "story", mime: "application/pdf", bytes: 10 }).success,
    ).toBe(false);
  });
  it("social alerts only navigate to known content", () => {
    expect(socialDestination("/stiri/story/11111111-1111-4111-8111-111111111111")).toBe(
      "/stiri/story/11111111-1111-4111-8111-111111111111",
    );
    expect(socialDestination("https://evil.example")).toBe(null);
  });
});
