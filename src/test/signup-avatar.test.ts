import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), createUser: vi.fn(), update: vi.fn(), maybeSingle: vi.fn() }));
vi.mock('@/lib/clan-sync.server', () => ({ saveGameAccount: vi.fn(), syncGameClan: vi.fn(), refreshGameAccount: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (input: unknown) => input;
    const builder = {
      middleware: () => builder,
      validator: (fn: typeof validate) => { validate = fn; return builder; },
      handler: (fn: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => fn({ data: validate(args.data) }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ff.server", () => ({ lookupAccount: mocks.lookup, lookupGuild: vi.fn(), lookupProfile: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  auth: { admin: { createUser: mocks.createUser } },
  from: () => {
    const query = { select: () => query, eq: () => query, maybeSingle: mocks.maybeSingle, update: mocks.update };
    mocks.update.mockReturnValue(query);
    return query;
  },
} }));
import { registerPlayer } from "@/lib/exg.functions";

describe("registration saves initial avatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.maybeSingle.mockResolvedValue({ data: null });
    mocks.lookup.mockResolvedValue({ status: "verified", data: { nickname: "Player", level: 10 } });
    mocks.createUser.mockResolvedValue({ data: { user: { id: "new-player" } }, error: null });
  });
  const input = { uid: "123456789", nickname: "Player", region: "EU", secret: "test-only-password", leader: false };
  it.each(["female", "male"] as const)("persists the %s portrait in the new profile", async (avatarChoice) => {
    expect(await registerPlayer({ data: { ...input, avatarChoice } })).toMatchObject({ ok: true });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ ff_uid: "123456789", avatar_url: `default-avatar:${avatarChoice}` }));
  });
  it("rejects a missing choice before creating an account", async () => {
    expect(await registerPlayer({ data: { ...input, avatarChoice: undefined as never } })).toMatchObject({ ok: false, error: "invalid" });
    expect(mocks.createUser).not.toHaveBeenCalled();
  });
});