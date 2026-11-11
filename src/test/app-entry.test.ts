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
describe("Visitor sign-in setting", () => {
  it("lets signed-out visitors browse when the admin turns it OFF", () => {
    expect(appEntryState(true, null, false)).toBe("guest");
  });
  it("requires sign-in when ON", () => {
    expect(appEntryState(true, null, true)).toBe("login");
  });
  it("waits for the setting before deciding for signed-out visitors", () => {
    expect(appEntryState(true, null, null)).toBe("loading");
  });
  it("fails closed when the setting is missing", async () => {
    const { visitorAuthRequired } = await import("@/lib/app-entry");
    expect(visitorAuthRequired(null)).toBe(true);
    expect(visitorAuthRequired({ visitor_auth_required: false })).toBe(false);
  });
});
