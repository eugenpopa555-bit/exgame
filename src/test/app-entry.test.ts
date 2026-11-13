import { describe, expect, it } from "vitest";
import { appEntryState } from "@/lib/app-entry";

describe("App opening", () => {
  it("shows sign-in first for a new signed-out visitor", () => {
    expect(appEntryState(true, null)).toBe("login");
  });

  it("enters the app after sign-in or with a valid saved session", () => {
    expect(appEntryState(true, "player-id")).toBe("app");
  });

  it("does not show the app or sign-in before session restoration finishes", () => {
    expect(appEntryState(false, null)).toBe("loading");
    expect(appEntryState(false, "player-id")).toBe("loading");
  });
});
