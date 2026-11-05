import { describe, expect, it } from "vitest";
import { canRegisterGameClan, verifiedClanRank } from "../lib/clan-rules";

describe("real Free Fire clan identity", () => {
  const clan = { id: "3077209834", captainId: "2709490297", name: "Real clan" };
  it("only permits the actual captain to register their guild", () => {
    expect(canRegisterGameClan("2709490297", clan)).toBe(true);
    expect(canRegisterGameClan("9322162937", clan)).toBe(false);
  });
  it("never uses a player's UID as the guild ID", () => {
    expect(canRegisterGameClan("2709490297", { ...clan, id: "2709490297" })).toBe(false);
  });
  it("denies missing or unverified captain information", () => {
    expect(canRegisterGameClan("2709490297", { ...clan, captainId: null })).toBe(false);
    expect(canRegisterGameClan("2709490297", null)).toBe(false);
  });
  it("follows a captain transfer without inventing officer roles", () => {
    expect(verifiedClanRank("2709490297", "9322162937")).toBe("member");
    expect(verifiedClanRank("9322162937", "9322162937")).toBe("leader");
  });
});