import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), player: vi.fn(), update: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ff.server", () => ({ lookupAccount: mocks.lookup, lookupProfile: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({
  select: () => ({ eq: () => ({ maybeSingle: mocks.player }) }),
  update: mocks.update,
}) } }));
import { playerGameClan } from "@/lib/players.functions";
const call = playerGameClan as unknown as (args: unknown) => Promise<unknown>;
const args = { data: { id: "registered-player" }, context: { userId: "viewer" } };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
  mocks.player.mockResolvedValue({ data: { ff_uid: "123456789", ff_region: "RU", banned: false } });
});
it("returns the real game clan without an EX membership", async () => {
  mocks.lookup.mockResolvedValue({ status: "verified", data: { guildId: "987654", clan: { name: "Actual guild" } } });
  expect(await call(args)).toEqual({ status: "verified", guildId: "987654", clanName: "Actual guild" });
  expect(mocks.lookup).toHaveBeenCalledWith("RU", "123456789");
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ ff_guild_id: "987654", ff_status: "verified", ff_checked_at: expect.any(String) }));
});
it("distinguishes failed verification from verified absence of a clan", async () => {
  mocks.lookup.mockResolvedValue({ status: "unavailable", data: null });
  expect(await call(args)).toEqual({ status: "unavailable", guildId: null, clanName: null });
});
it("reports no clan only when the game verifies absence", async () => {
  mocks.lookup.mockResolvedValue({ status: "verified", data: { guildId: null, clan: null } });
  expect(await call(args)).toEqual({ status: "verified", guildId: null, clanName: null });
});
it("preserves a real guild ID when its name is unavailable", async () => {
  mocks.lookup.mockResolvedValue({ status: "verified", data: { guildId: "987654", clan: null } });
  expect(await call(args)).toEqual({ status: "verified", guildId: "987654", clanName: null });
});
it("does not look up banned players", async () => {
  mocks.player.mockResolvedValue({ data: { ff_uid: "123456789", banned: true } });
  expect(await call(args)).toEqual({ status: "unavailable", guildId: null, clanName: null });
  expect(mocks.lookup).not.toHaveBeenCalled();
});