import { FLAME_TRACKING, type FlameTrackingFrame } from './flame-garment-tracking';

export type FlameGarmentBox = { x: number; y: number; w: number };
export type FlameGarmentBoxes = Record<'hat' | 'scarf' | 'slippers' | 'gloveLeft' | 'gloveRight', FlameGarmentBox>;

/** Interpolates the measured clip landmarks, so the garments use the exact same clock as the video. */
export function flameLandmarks(time: number): FlameTrackingFrame {
  const first = FLAME_TRACKING[0]!, last = FLAME_TRACKING[FLAME_TRACKING.length - 1]!;
  if (time <= first[0]) return first;
  if (time >= last[0]) return last;
  let low = 0, high = FLAME_TRACKING.length - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (FLAME_TRACKING[middle]![0] <= time) low = middle; else high = middle;
  }
  const a = FLAME_TRACKING[low]!, b = FLAME_TRACKING[high]!;
  const amount = (time - a[0]) / (b[0] - a[0]);
  return a.map((value, index) => value + (b[index]! - value) * amount) as unknown as FlameTrackingFrame;
}

/** Image squares in the original 720×720 clip coordinates. Gloves are clipped into independent left/right pieces by the view. */
export function flameGarmentBoxes(time: number): FlameGarmentBoxes {
  const [, x, y, gap, bottom, lx, ly, rx, ry] = flameLandmarks(time);
  const hat = gap * 2.2, scarf = gap * 1.6, slippers = gap * 1.7, gloves = gap * 1.7;
  return {
    hat: { x: x - hat / 2, y: y - 0.05 * gap - 0.9 * hat, w: hat },
    scarf: { x: x - scarf / 2, y: y + 1.55 * gap - 0.37 * scarf, w: scarf },
    // A close-up has no visible feet; hiding the shoes there prevents them floating over the face or hands.
    slippers: { x: x - slippers / 2, y: bottom - 0.58 * slippers, w: bottom - y < 1.5 * gap ? 0 : slippers },
    gloveLeft: { x: lx - 0.25 * gloves, y: ly - 0.51 * gloves, w: gloves },
    gloveRight: { x: rx - 0.75 * gloves, y: ry - 0.51 * gloves, w: gloves },
  };
}
