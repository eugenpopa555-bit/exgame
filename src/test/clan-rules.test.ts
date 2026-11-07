import { describe, expect, it } from "vitest";
import { canRegisterGameClan, verifiedClanRank, clanEntryMode, currentGuildId } from "../lib/clan-rules";

describe("real Free Fire clan identity", () => {
  it("hides creation for verified game-clan members without app membership", () => {
    expect(clanEntryMode(true, null, null, "3104293994")).toBe("clan");
  });
  it("uses the player's new game guild instead of the old led clan", () => {
    expect(currentGuildId(true, "3104293994", "3077209834")).toBe("3104293994");
  });
  it("does not restore an old guild when the game confirms no clan", () => {
    expect(currentGuildId(true, null, "3077209834")).toBeNull();
  });
  it("preserves the last known guild during provider outages", () => {
    expect(currentGuildId(false, null, "3077209834")).toBe("3077209834");
  });
  it("shows the existing clan instead of creation for joined players", () => {
    expect(clanEntryMode(true, "active", null)).toBe("clan");
  });
  it("keeps pending membership out of creation without making it active", () => {
    expect(clanEntryMode(true, "pending", null)).toBe("clan");
  });
  it("waits for membership lookup before offering creation", () => {
    expect(clanEntryMode(false, null, null)).toBe("loading");
    expect(clanEntryMode(true, null, null)).toBe("create");
  });
  it("shows existing led clans but permits retrying a rejected application", () => {
    expect(clanEntryMode(true, null, "approved")).toBe("clan");
    expect(clanEntryMode(true, "removed", "rejected")).toBe("create");
  });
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