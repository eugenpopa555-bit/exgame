import { afterEach, describe, expect, it, vi } from "vitest";
import { manageSocialPlayback } from "@/lib/social-playback";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup(open = false) {
  let intersection: IntersectionObserverCallback = () => {};
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: IntersectionObserverCallback) { intersection = callback; }
    observe() {}
    disconnect() {}
  });
  const video = document.createElement("video");
  let paused = true;
  let intent = false;
  let hidden = false;
  Object.defineProperty(video, "paused", { get: () => paused });
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  const play = vi.spyOn(video, "play").mockImplementation(async () => { paused = false; });
  vi.spyOn(video, "pause").mockImplementation(() => { paused = true; });
  const controller = manageSocialPlayback(video, document.createElement("div"), () => intent, open);
  return { video, play, controller,
    visible: (ratio: number) => intersection([{ isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], {} as IntersectionObserver),
    intent: (value: boolean) => { intent = value; controller.sync(); },
    hidden: (value: boolean) => { hidden = value; document.dispatchEvent(new Event("visibilitychange")); },
  };
}

describe("social playback recovery", () => {
  it("plays a tall feed preview even when only 40% fits on screen", async () => {
    const s = setup(); s.visible(0.4); await Promise.resolve();
    expect(s.play).toHaveBeenCalledTimes(1);
    expect(s.video.preload).toBe("auto");
    s.controller.dispose();
  });
  it("does not play an offscreen reel and resumes after returning to it", async () => {
    const s = setup(true); s.visible(0.4); expect(s.play).not.toHaveBeenCalled();
    s.visible(1); await Promise.resolve(); s.visible(0);
    expect(s.video.paused).toBe(true);
    s.visible(1); await Promise.resolve(); expect(s.play).toHaveBeenCalledTimes(2);
    s.controller.dispose();
  });
  it("keeps a held story paused through canplay and resumes on release", async () => {
    const s = setup(true); s.visible(1); await Promise.resolve();
    s.intent(true); s.video.dispatchEvent(new Event("canplay"));
    expect(s.video.paused).toBe(true); expect(s.play).toHaveBeenCalledTimes(1);
    s.intent(false); await Promise.resolve(); expect(s.video.paused).toBe(false);
    s.controller.dispose();
  });
  it("resumes after the app returns from the background", async () => {
    const s = setup(true); s.visible(1); await Promise.resolve();
    s.hidden(true); expect(s.video.paused).toBe(true);
    s.hidden(false); await Promise.resolve(); expect(s.play).toHaveBeenCalledTimes(2);
    s.controller.dispose();
  });
  it("recovers an unexpected Safari pause but releases all listeners on exit", async () => {
    const s = setup(true); s.visible(1); await Promise.resolve();
    s.video.pause(); s.video.dispatchEvent(new Event("pause")); await Promise.resolve();
    expect(s.play).toHaveBeenCalledTimes(2);
    s.controller.dispose(); s.video.dispatchEvent(new Event("canplay"));
    expect(s.play).toHaveBeenCalledTimes(2);
  });
});