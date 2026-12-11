import { describe, expect, it } from "vitest";
import { isChatPhotoSwipe } from "@/lib/chat-photo-gesture";

describe("chat photo full-screen gesture", () => {
  it("accepts a deliberate drag to the left", () => {
    expect(isChatPhotoSwipe(-70, 8)).toBe(true);
  });

  it("accepts a deliberate drag to the right", () => {
    expect(isChatPhotoSwipe(70, -8)).toBe(true);
  });

  it("does not toggle for a tap or vertical scrolling", () => {
    expect(isChatPhotoSwipe(12, 4)).toBe(false);
    expect(isChatPhotoSwipe(60, 90)).toBe(false);
  });
});
