/** A deliberate horizontal drag toggles the photo's full-screen state; scrolling does not. */
export function isChatPhotoSwipe(dx: number, dy: number) {
  return Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.25;
}
