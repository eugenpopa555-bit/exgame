/** One playback owner: viewport, page visibility and intentional pauses never compete. */
export function manageSocialPlayback(video: HTMLVideoElement, container: HTMLElement, isPaused: () => boolean, open: boolean) {
  let visible = false;
  let disposed = false;
  let pending = false;
  const allowed = () => !disposed && visible && !document.hidden && !isPaused() && !video.ended;
  async function sync() {
    if (!allowed()) { video.pause(); return; }
    if (pending || !video.paused) return;
    pending = true;
    try {
      await video.play();
    } catch (error) {
      // AbortError is normal when scrolling or holding a story during a pending play.
      if (error instanceof DOMException && error.name === "NotAllowedError" && allowed()) {
        video.muted = true;
        try { await video.play(); } catch { /* canplay or the next gesture retries */ }
      }
    } finally {
      pending = false;
      if (!allowed()) video.pause();
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting && entry.intersectionRatio >= (open ? 0.5 : 0.15);
    if (visible && video.preload !== "auto") video.preload = "auto";
    void sync();
  }, { threshold: [0, 0.15, 0.5] });
  observer.observe(container);
  const recover = () => { void sync(); };
  const gesture = () => {
    if (!allowed()) return;
    video.muted = false;
    void sync();
  };
  document.addEventListener("visibilitychange", recover);
  document.addEventListener("pointerup", gesture);
  video.addEventListener("canplay", recover);
  video.addEventListener("pause", recover);
  // Safari may pause after buffering/backgrounding without sending another canplay.
  const timer = window.setInterval(recover, 2000);
  return {
    sync: recover,
    dispose() {
      disposed = true;
      observer.disconnect();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", recover);
      document.removeEventListener("pointerup", gesture);
      video.removeEventListener("canplay", recover);
      video.removeEventListener("pause", recover);
      video.pause();
    },
  };
}