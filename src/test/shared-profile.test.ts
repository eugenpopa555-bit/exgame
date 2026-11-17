import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ rpc: vi.fn(), lookup: vi.fn(), client: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mock.client }));
vi.mock("@/lib/ff.server", () => ({ lookupAccount: mock.lookup }));
vi.mock("@/lib/default-avatars", () => ({ defaultAvatarUrl: () => null }));
import { readSharedProfile } from "@/lib/shared-profile.server";

describe("public shared profile projection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SUPABASE_URL", "https://backend.invalid");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    mock.client.mockReturnValue({ rpc: mock.rpc });
    mock.rpc.mockResolvedValue({ data: [{ uid: "2709490297", nickname: "Captain", level: 68, region: "RU", avatar: null, banner: "catalog-banner:banner-1", clan_name: "Clan", secret_hash: "never-public" }], error: null });
    mock.lookup.mockResolvedValue({ status: "verified", data: { nickname: "Captain", level: 68, serverRegion: "RU", guildId: null, clan: null, rawBasic: { liked: 11229 } } });
  });
  it("returns public identity, equipped banner and real likes without private fields", async () => {
    expect(await readSharedProfile("2709490297")).toEqual({ uid: "2709490297", nickname: "Captain", level: 68, region: "RU", avatar: null, avatarUrl: null, banner: "catalog-banner:banner-1", clanName: null, guildId: null, clanVerified: true, likes: 11229 });
    expect(mock.rpc).toHaveBeenCalledWith("shared_player_profile", { _uid: "2709490297" });
  });
  it("does not invent likes when the game service is unavailable", async () => {
    mock.lookup.mockResolvedValue({ data: null });
    expect(await readSharedProfile("2709490297")).toMatchObject({ nickname: "Captain", banner: "catalog-banner:banner-1", likes: null });
  });
  it("does not reveal a banned or missing profile filtered out by the public projection", async () => {
    mock.rpc.mockResolvedValue({ data: [], error: null });
    expect(await readSharedProfile("2709490297")).toBeNull();
    expect(mock.lookup).not.toHaveBeenCalled();
  });
  it("rejects invalid IDs before querying any player data", async () => {
    expect(await readSharedProfile("../admin")).toBeNull();
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it("uses the current Free Fire clan instead of a historic app clan", async () => {
    mock.lookup.mockResolvedValue({ status: "verified", data: { guildId: "3104142404", clan: { name: "Current guild" } } });
    expect(await readSharedProfile("2709490297")).toMatchObject({ clanName: "Current guild", guildId: "3104142404", clanVerified: true });
  });
  it("does not turn a provider outage into verified no-clan or restore an app clan", async () => {
    mock.lookup.mockResolvedValue({ status: "unavailable", data: null });
    expect(await readSharedProfile("2709490297")).toMatchObject({ clanName: null, guildId: null, clanVerified: false });
  });
});