import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ visible: vi.fn(), adminFrom: vi.fn(), memberEq: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ff.server", () => ({ lookupProfile: vi.fn(), lookupAccount: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.adminFrom } }));
import { listClanPlayers } from "@/lib/players.functions";

const call = listClanPlayers as unknown as (input: unknown) => Promise<{ players: { id: string }[] }>;
const clanId = "00000000-0000-0000-0000-000000000001";
const args = () => ({ data: { clanId }, context: { userId: "outsider", supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.visible }) }) }) } } });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.visible.mockResolvedValue({ data: { id: clanId, name: "Other clan", leader_id: "leader", captain_id: '12345', guild_id: '3077209834' } });
  mocks.adminFrom.mockImplementation((table: string) => {
    if (table === "profiles") return { select: () => ({ in: () => Promise.resolve({ data: [
      { id: "leader", ff_uid: "12345", ff_nickname: "Leader", ff_guild_id: '3077209834', ff_checked_at: '2026-11-24', banned: false, secret_hash: "private" },
      { id: "banned", ff_uid: "67890", banned: true },
    ] }) }) };
    const q = { eq: mocks.memberEq, order: () => Promise.resolve({ data: [{ user_id: "leader" }, { user_id: "banned" }] }), in: () => q, then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [] }).then(resolve) };
    mocks.memberEq.mockReturnValue(q);
    return { select: () => q };
  });
});
it("allows an authenticated outsider to inspect active members of a visible clan", async () => {
  const result = await call(args());
  expect(result.players.map((p) => p.id)).toEqual(["leader"]);
  expect(mocks.memberEq).toHaveBeenCalledWith("clan_id", clanId);
  expect(mocks.memberEq).toHaveBeenCalledWith("status", "active");
  expect(result.players[0]).not.toHaveProperty("secret_hash");
  expect(result.players[0]).not.toHaveProperty("banned");
});
it("refuses an invisible clan before accessing privileged member rows", async () => {
  mocks.visible.mockResolvedValue({ data: null });
  await expect(call(args())).rejects.toThrow("Clan unavailable");
  expect(mocks.adminFrom).not.toHaveBeenCalled();
});