import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), refresh: vi.fn(), rpc: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => { const b = { middleware: () => b, validator: () => b, handler: (fn: unknown) => fn }; return b; } }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/clan-sync.server", () => ({ refreshAffiliationBatch: mocks.refresh }));
vi.mock("@/lib/ff.server", () => ({ lookupAccount: vi.fn(), lookupProfile: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { clanMemberCounts } from "@/lib/players.functions";
const call = clanMemberCounts as unknown as (input: unknown) => Promise<{ counts: Record<string, number>; needsRefresh: boolean }>;
const args = (refresh = false) => ({ data: { refresh }, context: { supabase: { rpc: mocks.rpc } } });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: [{ clan_id: "prime", members: 4 }, { clan_id: "other", members: 0 }] });
  const q = { eq: () => q, not: () => q, or: () => q, limit: async () => ({ data: [{ id: "stale" }] }) };
  mocks.from.mockReturnValue({ select: () => q });
  mocks.refresh.mockResolvedValue({ checked: 6, verified: 6 });
});
it("returns saved verified counts immediately without provider refreshes", async () => {
  expect(await call(args())).toEqual({ counts: { prime: 4, other: 0 }, needsRefresh: true });
  expect(mocks.refresh).not.toHaveBeenCalled();
});
it("uses one bounded affiliation batch before reading the updated counts", async () => {
  mocks.rpc.mockResolvedValue({ data: [{ clan_id: "prime", members: 3 }, { clan_id: "other", members: 1 }] });
  expect((await call(args(true))).counts).toEqual({ prime: 3, other: 1 });
  expect(mocks.refresh).toHaveBeenCalledTimes(1);
});
it("keeps recorded counts when verification is unavailable", async () => {
  mocks.refresh.mockResolvedValue({ checked: 6, verified: 0 });
  expect((await call(args(true))).counts).toEqual({ prime: 4, other: 0 });
});
