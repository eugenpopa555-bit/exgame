import { expect, it } from "vitest";
import { gamingGuideKey, gamingGuidePreference, needsGamingGuide } from "@/lib/gaming-guide";

it("keeps shop repeat-guide preference separate from games and other players", () => {
  expect(gamingGuideKey("player-a", "shop")).toBe("exg-shop-skip-guide:player-a");
  expect(gamingGuideKey("player-a", "shop")).not.toBe(gamingGuideKey("player-a"));
  expect(gamingGuideKey("player-a", "shop")).not.toBe(gamingGuideKey("player-b", "shop"));
});

it("uses the same opt-out and completion rules for shop guidance", () => {
  expect(gamingGuidePreference(false)).toBe("1");
  expect(gamingGuidePreference(true)).toBe("0");
  expect(needsGamingGuide(true, false, false)).toBe(true);
  expect(needsGamingGuide(true, true, false)).toBe(false);
  expect(needsGamingGuide(true, false, true)).toBe(false);
});