import { describe, expect, it } from "vitest";
import { socialShareData, socialShareUrl } from "@/lib/social-share";

const id = "12345678-1234-1234-1234-123456789abc";
describe("external post sharing", () => {
  it("attaches a JPEG frame and the exact video destination, including a text fallback", () => {
    const data = socialShareData("postare", id, "data:image/jpeg;base64,/9j/AA==");
    expect(data.url).toBe(`https://exgame.app/stiri/postare/${id}`);
    expect(data.text).toContain(data.url);
    expect(data.files?.[0]?.type).toBe("image/jpeg");
    expect(data.files?.[0]?.size).toBe(4);
  });
  it("keeps the exact story destination without exposing a storage URL", () => {
    expect(socialShareData("story", id).url).toBe(`https://exgame.app/stiri/story/${id}`);
    expect(socialShareData("story", id).files).toBeUndefined();
    expect(() => socialShareUrl("postare", "../profil")).toThrow();
  });
});