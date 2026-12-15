import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), filters: [] as unknown[][] }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (fn: unknown) => fn }; return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ff.server", () => ({ lookupProfile: vi.fn(), lookupAccount: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { listWheelWinners, type WheelWinner } from "@/lib/players.functions";
const call = listWheelWinners as unknown as (input: unknown) => Promise<{ winners: WheelWinner[] }>;
beforeEach(() => {
  mocks.filters.length = 0;
  mocks.from.mockImplementation((table: string) => {
    const data = table === "game_prizes" ? [{ id: 'wheel-win', game: 'lucky-wheel', user_id: "a", created_at: "2026-11-13T09:00:00Z", diamonds: 110, source_key: 'wheel:1' }, { id: 'auto-win', game: 'ex-swing', user_id: "a", created_at: "2026-11-13T08:00:00Z", diamonds: 210, source_key: 'swing:auto-session' }]
      : table === "swing_sessions" ? [{ id: 'auto-session' }]
      : table === "race_results" ? [{ id: "race", winner_id: "b", created_at: "2026-11-13T10:00:00Z", players: [{ user_id: "b", nickname: "Winner" }, { user_id: "a", nickname: "Rival", avatar: "private/path" }], finish_image_path: "private/photo.jpg" }]
      : table === "game_reward_orders" ? [{ id: "reward", user_id: "b", updated_at: "2026-11-13T11:00:00Z", diamonds: 110, supplier_order_id: "private" }]
      : table === "profiles" ? [{ id: "a", ff_nickname: "A", banned: false }, { id: "b", ff_nickname: "B", banned: false }]
      : [];
    const q = { select: () => q, gt: () => q, order: () => q, limit: () => q,
      is: (...args: unknown[]) => { mocks.filters.push([table,...args]); return q; },
      in: (...args: unknown[]) => { mocks.filters.push([table,...args]); return q; },
      eq: (...args: unknown[]) => { mocks.filters.push([table, ...args]); return q; },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve) };
    return q;
  });
});
it("includes wheel, DEMO versus and delivered DIAMOND results without private photos or supplier data", async () => {
  const { winners } = await call({ context: { userId: "a" } });
  expect(winners.map((w) => w.game)).toEqual(["diamond-race", "demo-race", "wheel"]);
  expect(winners[0]?.diamonds).toBe(110);
  expect(winners[1]?.diamonds).toBe(0);
  expect(winners[1]?.opponents).toEqual(["Rival"]);
  expect(mocks.filters).toContainEqual(["game_reward_orders", "game", "diamond-racing"]);
  expect(mocks.filters).toContainEqual(["game_reward_orders", "status", "delivered"]);
  expect(mocks.filters).toContainEqual(['game_prizes','prize_label',null]);
  expect(mocks.filters).toContainEqual(['game_prizes','game',['lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle']]);
  // The owner's autopilot win is never listed for other players.
  expect(mocks.filters).toContainEqual(['swing_sessions','autopilot',true]);
  expect(winners.some((w) => w.id === 'prize:auto-win')).toBe(false);
  expect(JSON.stringify(winners)).not.toContain("private");
});