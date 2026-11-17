import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: async () => ({}) }) } }));
import { lookupProfile } from "@/lib/ff.server";
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it("refreshes clan identity on repeated profile opens while reusing career stats", async () => {
  vi.stubEnv("FF_COMMUNITY_API_KEY", "test-key");
  let accountCalls = 0;
  let statsCalls = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
    if (url.pathname.endsWith("/stats")) { statsCalls++; return Response.json({ brCareer_solo: { games: 12 } }); }
    accountCalls++;
    return Response.json({ basicInfo: { nickname: "Player", region: "RU" }, ...(accountCalls === 1 ? { clanBasicInfo: { clanId: "3077209834", clanName: "Old guild" } } : accountCalls === 2 ? { clanBasicInfo: { clanId: "3104142404", clanName: "New guild" } } : {}) });
  }));
  expect((await lookupProfile("SG", "876543210")).account?.clan?.name).toBe("Old guild");
  expect((await lookupProfile("SG", "876543210")).account?.clan?.name).toBe("New guild");
  expect((await lookupProfile("SG", "876543210")).account?.guildId).toBeNull();
  expect(accountCalls).toBe(3);
  expect(statsCalls).toBe(1);
});