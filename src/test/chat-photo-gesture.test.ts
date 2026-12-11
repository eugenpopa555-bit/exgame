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

import { isSwipeReply, swipeReplyOffset, SWIPE_REPLY_MAX } from "@/lib/chat-photo-gesture";

describe("swipe a message to reply", () => {
  it("their message replies on a drag to the right only", () => {
    expect(isSwipeReply(70, 5, false)).toBe(true);
    expect(isSwipeReply(-70, 5, false)).toBe(false);
  });

  it("my message replies on a drag to the left only", () => {
    expect(isSwipeReply(-70, 5, true)).toBe(true);
    expect(isSwipeReply(70, 5, true)).toBe(false);
  });

  it("ignores short drags and scrolling", () => {
    expect(isSwipeReply(30, 0, false)).toBe(false);
    expect(isSwipeReply(60, 80, false)).toBe(false);
  });

  it("the message moves only in its own direction and stops", () => {
    expect(swipeReplyOffset(-40, false)).toBe(0);
    expect(swipeReplyOffset(40, false)).toBe(40);
    expect(swipeReplyOffset(-40, true)).toBe(-40);
    expect(swipeReplyOffset(-500, true)).toBe(-SWIPE_REPLY_MAX);
  });
});
