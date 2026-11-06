import { describe, expect, it } from "vitest";
import female from "@/assets/player-female.png.asset.json";
import male from "@/assets/player-male.png.asset.json";
import { defaultAvatarPath, defaultAvatarUrl } from "@/lib/default-avatars";

describe("initial signup portraits", () => {
  it("assigns the uploaded girl portrait to girl selection", () => {
    expect(defaultAvatarPath("female")).toBe("default-avatar:female");
    expect(defaultAvatarUrl(defaultAvatarPath("female"))).toBe(female.url);
  });
  it("assigns the uploaded boy portrait to boy selection", () => {
    expect(defaultAvatarPath("male")).toBe("default-avatar:male");
    expect(defaultAvatarUrl(defaultAvatarPath("male"))).toBe(male.url);
  });
  it("requires an explicit valid choice", () => {
    for (const invalid of [undefined, null, "", "other", "https://example.com/photo.png"]) {
      expect(defaultAvatarPath(invalid)).toBeNull();
    }
  });
  it("does not replace personal photos or resolve arbitrary URLs", () => {
    expect(defaultAvatarUrl("user-id/photo.webp")).toBeNull();
    expect(defaultAvatarUrl("https://example.com/photo.png")).toBeNull();
  });
});