import { describe, expect, it } from "vitest";
import { socialUrl } from "../lib/sponsor-links";

describe("sponsor account links", () => {
  it("opens the TikTok account supplied in the reference", () => {
    expect(socialUrl("tiktok", "@rash.qq")).toBe("https://www.tiktok.com/@rash.qq");
  });
  it("opens the Telegram account supplied in the reference", () => {
    expect(socialUrl("telegram", "@vastsdj")).toBe("https://t.me/vastsdj");
  });
  it("opens the VK account supplied in the reference", () => {
    expect(socialUrl("vk", "@rashikov7")).toBe("https://vk.com/rashikov7");
  });
  it("builds Instagram and Facebook account links without an at sign", () => {
    expect(socialUrl("instagram", "rash.qq")).toBe("https://www.instagram.com/rash.qq");
    expect(socialUrl("facebook", "rash.qq")).toBe("https://www.facebook.com/rash.qq");
  });
  it("preserves full links and upgrades HTTP and bare domains to HTTPS", () => {
    expect(socialUrl("telegram", "https://t.me/+abc123")).toBe("https://t.me/+abc123");
    expect(socialUrl("tiktok", "http://www.tiktok.com/@rash.qq")).toBe("https://www.tiktok.com/@rash.qq");
    expect(socialUrl("facebook", "facebook.com/profile.php?id=123")).toBe("https://facebook.com/profile.php?id=123");
  });
  it("omits empty fields and rejects unsafe or malformed links", () => {
    for (const input of ["", "  ", "javascript:alert(1)", "https://tiktok.com.evil.test/@rash.qq", "https://evil.test", "htpp://tiktok.com/@rash.qq", "https://user:password@tiktok.com", "name with spaces"]) {
      expect(socialUrl("tiktok", input)).toBeNull();
    }
  });
});