import { describe, expect, it } from "vitest";
import { CHAT_VIDEO_MAX, chatStamp, chatVideoType, emojiOnly, isChatVideo, mediaClock, needsStamp } from "@/lib/chat-media";

describe("chat media rules", () => {
  it("accepts phone videos up to 100 MB as mp4, mov or webm only", () => {
    expect(CHAT_VIDEO_MAX).toBe(100 * 1024 * 1024);
    expect(chatVideoType({ type: "video/mp4", name: "a.mp4" })).toEqual({ mime: "video/mp4", ext: "mp4" });
    expect(chatVideoType({ type: "", name: "IMG_0001.MOV" })).toEqual({ mime: "video/quicktime", ext: "mov" });
    expect(chatVideoType({ type: "video/x-msvideo", name: "a.avi" })).toBeNull();
    expect(chatVideoType({ type: "image/jpeg", name: "a.jpg" })).toBeNull();
  });
  it("tells videos from photos by the stored path", () => {
    expect(isChatVideo("dm/a/b/c.mov")).toBe(true);
    expect(isChatVideo("dm/a/b/c.jpg")).toBe(false);
    expect(isChatVideo(null)).toBe(false);
  });
  it("shows a time only on a new day or after an hour", () => {
    expect(needsStamp(null, "2026-12-01T08:00:00")).toBe(true);
    expect(needsStamp("2026-12-01T08:00:00", "2026-12-01T08:30:00")).toBe(false);
    expect(needsStamp("2026-12-01T08:00:00", "2026-12-01T09:30:00")).toBe(true);
    expect(needsStamp("2026-11-30T23:50:00", "2026-12-01T00:05:00")).toBe(true);
  });
  it("labels yesterday and older days", () => {
    const now = new Date(2026, 11, 1, 12, 0);
    expect(chatStamp(new Date(2026, 11, 1, 8, 49).toISOString(), false, now)).toBe("08:49");
    expect(chatStamp(new Date(2026, 10, 30, 8, 33).toISOString(), false, now)).toBe("IERI, 08:33");
    expect(chatStamp(new Date(2026, 10, 16, 8, 33).toISOString(), false, now)).toMatch(/^16 NOV\.?, 08:33$/);
  });
  it("enlarges only short emoji-only messages", () => {
    expect(emojiOnly("😂")).toBe(true);
    expect(emojiOnly("🔥🔥🔥")).toBe(true);
    expect(emojiOnly("🔥🔥🔥🔥")).toBe(false);
    expect(emojiOnly("ok 😂")).toBe(false);
    expect(emojiOnly("!")).toBe(false);
    expect(emojiOnly("12")).toBe(false);
  });
  it("formats the remaining time", () => {
    expect(mediaClock(72)).toBe("1:12");
    expect(mediaClock(NaN)).toBe("0:00");
  });
});
