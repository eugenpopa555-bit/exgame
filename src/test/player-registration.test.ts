import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ lookupProfile: vi.fn(), maybeSingle: vi.fn(), eq: vi.fn(), save: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      validator: () => builder,
      handler: (handler: unknown) => handler,
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ff.server", () => ({ lookupProfile: mocks.lookupProfile, lookupAccount: vi.fn() }));
vi.mock('@/lib/clan-sync.server', () => ({ saveGameAccount: mocks.save }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ select: () => {
      const query = { eq: mocks.eq, maybeSingle: mocks.maybeSingle };
      mocks.eq.mockReturnValue(query);
      return query;
    } }),
  },
}));

import { ffProfile } from "../lib/players.functions";

// The mocked builder exposes the handler so this exercises the actual server logic.
const call = ffProfile as unknown as (args: { data: { uid: string; region: string }; context: { userId: string } }) => Promise<{ uid: string; registered: boolean; status: string }>;
const target = { data: { uid: "2709490297", region: "CIS" }, context: { userId: "viewer" } };

describe("registered captain opened by Free Fire UID", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.lookupProfile.mockResolvedValue({ status: "verified", account: { nickname: "Captain" }, br: null, cs: null, fetchedAt: "2026-11-05" });
  });
  it("recognizes an existing captain account without a registration hint from KW", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "captain-account" }, error: null });
    expect(await call(target)).toMatchObject({ uid: "2709490297", registered: true });
    expect(mocks.eq).toHaveBeenCalledWith("ff_uid", "2709490297");
    expect(mocks.eq).toHaveBeenCalledWith("banned", false);
  });
  it("does not claim an account exists for an unregistered player", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await call(target)).toMatchObject({ registered: false });
  });
  it('reconciles the account supplied by the separately refreshed game profile', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: 'captain-account' } });
    await call(target);
    expect(mocks.save).toHaveBeenCalledWith('captain-account', '2709490297', { nickname: 'Captain' }, expect.any(String));
  });
  it("returns the player's app-uploaded photo when opened from a UID-only roster", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "captain-account", avatar_url: "captain-account/photo.webp" }, error: null });
    expect(await call(target)).toMatchObject({ avatar: "captain-account/photo.webp" });
  });
  it("keeps app registration when Free Fire is unavailable", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "captain-account" }, error: null });
    mocks.lookupProfile.mockResolvedValue({ status: "unavailable", account: null, br: null, cs: null, fetchedAt: null });
    expect(await call(target)).toMatchObject({ registered: true, status: "unavailable" });
  });
  it("shares the equipped background with another player opening a UID-only profile", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "captain-account", banner_path: "catalog-banner:banner-1" }, error: null });
    expect(await call(target)).toMatchObject({ banner: "catalog-banner:banner-1", registered: true });
  });
  it("keeps the equipped background visible when the game provider is unavailable", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "captain-account", banner_path: "catalog-banner:banner-54" }, error: null });
    mocks.lookupProfile.mockResolvedValue({ status: "unavailable", account: null, br: null, cs: null, fetchedAt: null });
    expect(await call(target)).toMatchObject({ banner: "catalog-banner:banner-54", status: "unavailable" });
  });
  it("returns no background for an unregistered player", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await call(target)).toMatchObject({ banner: null, registered: false });
  });
  it("reads the current background on each profile open instead of retaining a previous selection", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { id: "captain-account", banner_path: "catalog-banner:banner-1" }, error: null });
    expect(await call(target)).toMatchObject({ banner: "catalog-banner:banner-1" });
    mocks.maybeSingle.mockResolvedValue({ data: { id: 'captain-account', banner_path: null }, error: null });
    expect(await call(target)).toMatchObject({ banner: null });
  });
});