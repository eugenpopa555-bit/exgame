import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn(), single: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ update: mocks.update }) } }));
import { equipAvatar } from "@/lib/avatar-selection";
import { avatarCatalog, catalogAvatarUrl } from "@/lib/avatar-catalog";
import { defaultAvatarUrl } from "@/lib/default-avatars";

describe("one-tap catalog selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockReturnValue({ select: () => ({ single: mocks.single }) });
  });
  it("stores the selected portrait on the player's own profile", async () => {
    const path = "catalog-avatar:avatar-7-6-4";
    mocks.single.mockResolvedValue({ data: { avatar_url: path }, error: null });
    await equipAvatar("player-id", path);
    expect(mocks.update).toHaveBeenCalledWith({ avatar_url: path });
    expect(mocks.eq).toHaveBeenCalledWith("id", "player-id");
  });
  it("rejects unknown images instead of saving arbitrary URLs", async () => {
    await expect(equipAvatar("player-id", "catalog-avatar:unknown")).rejects.toThrow("invalid_avatar");
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("reports a failed save and does not claim the avatar was equipped", async () => {
    mocks.single.mockResolvedValue({ data: null, error: { message: "denied" } });
    await expect(equipAvatar("player-id", "catalog-avatar:avatar-2-1-1")).rejects.toThrow("avatar_not_saved");
  });
  it("resolves each individual supplied portrait through the shared photo resolver", () => {
    expect(avatarCatalog).toHaveLength(163);
    for (const avatar of avatarCatalog) {
      expect(catalogAvatarUrl(avatar.path)).toBe(avatar.url);
      expect(defaultAvatarUrl(avatar.path)).toBe(avatar.url);
    }
  });
});