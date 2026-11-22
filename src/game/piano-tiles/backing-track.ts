// Real audio backing track for artist songs in EX Piano Tiles.
// A single shared <audio> element plays the song under the falling tiles;
// the game controls it through these helpers so taps still play piano notes on top.

let track: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let mutedState = false;

function ensureTrack(url: string): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!track) {
    track = new Audio();
    track.loop = true;
    track.preload = 'auto';
  }
  if (currentUrl !== url) {
    track.src = url;
    currentUrl = url;
  }
  track.muted = mutedState;
  return track;
}

/** Starts (or resumes) the backing track from the beginning of the round. */
export function startBackingTrack(url: string, restart = true): void {
  const el = ensureTrack(url);
  if (!el) return;
  if (restart) el.currentTime = 0;
  void el.play().catch(() => {});
}

/** Pauses the backing track, keeping its position (used during celebrations). */
export function pauseBackingTrack(): void {
  track?.pause();
}

/** Stops the backing track completely (round reset, loss, leaving the game). */
export function stopBackingTrack(): void {
  if (!track) return;
  track.pause();
  track.currentTime = 0;
}

export function setBackingTrackMuted(muted: boolean): void {
  mutedState = muted;
  if (track) track.muted = muted;
}
