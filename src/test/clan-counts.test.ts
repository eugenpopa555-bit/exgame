import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), lookup: vi.fn(), stats: vi.fn(), update: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ff.server", () => ({ lookupAccount: mocks.lookup, lookupProfile: mocks.stats }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { clanMemberCounts } from "@/lib/players.functions";

const clans = [{ id: "prime", guild_id: "3106325720" }, { id: "other", guild_id: "3077209834" }];
const members = Array.from({ length: 7 }, (_, i) => ({ user_id: `p${i}`, clan_id: "prime" }));
let profiles: { id: string; ff_uid: string; ff_region: string; ff_status: string; ff_guild_id: string | null; ff_checked_at: string | null; banned: boolean }[];
const call = clanMemberCounts as unknown as (input: unknown) => Promise<{ counts: Record<string, number>; needsRefresh: boolean }>;
const args = (refresh = false) => ({ data: { refresh }, context: { supabase: { from: () => ({ select: () => ({ eq: async () => ({ data: clans }) }) }) } } });

beforeEach(() => {
  vi.clearAllMocks();
  profiles = members.map((m, i) => ({ id: m.user_id, ff_uid: `${12345 + i}`, ff_region: "EU", ff_status: "verified", ff_guild_id: i < 4 ? "3106325720" : null, ff_checked_at: null, banned: false }));
  mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
  mocks.from.mockImplementation((table: string) => table === "profiles"
    ? { select: () => ({ in: async () => ({ data: profiles }) }), update: mocks.update }
    : { select: () => ({ in: () => ({ eq: async () => ({ data: members }) }) }) });
});

it("returns 4 of 7 PRIME UP members immediately without any provider requests", async () => {
  const result = await call(args());
  expect(result.counts).toEqual({ prime: 4, other: 0 });
  expect(result.needsRefresh).toBe(true);
  expect(mocks.lookup).not.toHaveBeenCalled();
  expect(mocks.stats).not.toHaveBeenCalled();
  expect(mocks.from).toHaveBeenCalledTimes(2);
});

it("refreshes affiliation only and records successful unchanged checks too", async () => {
  mocks.lookup.mockImplementation(async (_region: string, uid: string) => ({ status: "verified", data: { guildId: uid === "12345" ? null : profiles.find((p) => p.ff_uid === uid)?.ff_guild_id } }));
  const result = await call(args(true));
  expect(result.counts['prime']).toBe(3);
  expect(mocks.stats).not.toHaveBeenCalled();
  expect(mocks.update).toHaveBeenCalledTimes(7);
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ ff_checked_at: expect.any(String), ff_status: "verified" }));
  await call(args(true));
  expect(mocks.lookup).toHaveBeenCalledTimes(7);
});

it("keeps last verified counts during provider outages and excludes banned players", async () => {
  const first = profiles[0];
  if (!first) throw new Error("missing fixture");
  first.banned = true;
  mocks.lookup.mockResolvedValue({ status: "unavailable", data: null });
  expect((await call(args(true))).counts['prime']).toBe(3);
  expect(mocks.update).not.toHaveBeenCalled();
});