import { describe, expect, it } from "vitest";
import { profileShareData, profileShareUrl } from "@/lib/profile-share";

describe("player profile sharing", () => {
  it("always points to the individual's exgame.app profile, never the preview origin", () => {
    expect(profileShareUrl("2709490297")).toBe("https://exgame.app/player/2709490297");
  });
  it("includes the player's ID and an invitation in Romanian", () => {
    expect(profileShareData("2709490297", "Captain")).toEqual({ title: "Captain · EX GAMING", text: "Captain · ID Free Fire: 2709490297\nTe invit în EX GAMING pe exgame.app!", url: "https://exgame.app/player/2709490297" });
  });
  it("includes the same individual link and ID in Russian", () => {
    expect(profileShareData("2709490297", "Captain", true)).toEqual({ title: "Captain · EX GAMING", text: "Captain · Free Fire ID: 2709490297\nПриглашаю тебя в EX GAMING на exgame.app!", url: "https://exgame.app/player/2709490297" });
  });
  it("rejects values that could change the shared destination", () => {
    expect(() => profileShareUrl("//lovable.app")).toThrow("invalid_uid");
  });
});