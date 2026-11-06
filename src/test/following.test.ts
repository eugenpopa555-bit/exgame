import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ rpc: vi.fn(), upsert: vi.fn(), delete: vi.fn(), eq: vi.fn() }));
const viewer = "11111111-1111-4111-8111-111111111111";
const target = "22222222-2222-4222-8222-222222222222";
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (v: unknown) => v;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (v: unknown) => unknown) => (v: { data: unknown }) => fn({ data: validate(v.data), context: { userId: "11111111-1111-4111-8111-111111111111", supabase: { rpc: mock.rpc, from: () => ({ upsert: mock.upsert, delete: mock.delete }) } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { getFollowState, setPlayerFollow } from "@/lib/following.functions";

describe("player following rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.rpc.mockResolvedValue({ data: [{ player_id: target, followers: 4, following: false, self: false }], error: null });
    mock.upsert.mockResolvedValue({ error: null });
    const chain = { eq: mock.eq, then: (resolve: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve) };
    mock.delete.mockReturnValue(chain);
    mock.eq.mockReturnValue(chain);
  });
  it("returns the actual app follower count", async () => {
    expect(await getFollowState({ data: { userId: target } })).toMatchObject({ followers: 4 });
  });
  it("derives the follower from the signed-in player, ignoring forged input", async () => {
    await setPlayerFollow({ data: { userId: target, follow: true, follower_id: target } as never });
    expect(mock.upsert).toHaveBeenCalledWith({ follower_id: viewer, followed_id: target }, { onConflict: "follower_id,followed_id", ignoreDuplicates: true });
  });
  it("rejects self-following", async () => {
    await expect(setPlayerFollow({ data: { userId: viewer, follow: true } })).rejects.toThrow("invalid_player");
    expect(mock.upsert).not.toHaveBeenCalled();
  });
  it("unfollows only the caller's pair", async () => {
    await setPlayerFollow({ data: { userId: target, follow: false } });
    expect(mock.eq.mock.calls).toEqual([["follower_id", viewer], ["followed_id", target]]);
  });
  it("does not follow an unregistered or banned player", async () => {
    mock.rpc.mockResolvedValue({ data: [], error: null });
    await expect(setPlayerFollow({ data: { userId: target, follow: true } })).rejects.toThrow("invalid_player");
    expect(mock.upsert).not.toHaveBeenCalled();
  });
  it("reports a failed save instead of showing a successful follow", async () => {
    mock.upsert.mockResolvedValue({ error: new Error("failed") });
    await expect(setPlayerFollow({ data: { userId: target, follow: true } })).rejects.toThrow("failed");
  });
});