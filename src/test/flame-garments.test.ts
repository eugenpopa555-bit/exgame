import { expect, it } from 'vitest';
import { flameGarmentBoxes, flameLandmarks } from '@/lib/flame-garments';
import { FLAME_TRACKING } from '@/lib/flame-garment-tracking';

it('every measured clip pose produces finite garment boxes', () => {
  for (const frame of FLAME_TRACKING) for (const [name, box] of Object.entries(flameGarmentBoxes(frame[0]))) {
    expect(Number.isFinite(box.x) && Number.isFinite(box.y)).toBe(true);
    expect(box.w).toBeGreaterThanOrEqual(0);
    if (name !== 'slippers') expect(box.w).toBeGreaterThan(0);
  }
});

it('garments follow the changing face and feet instead of staying at fixed screen positions', () => {
  const early = flameGarmentBoxes(2), later = flameGarmentBoxes(22);
  expect(early.hat).not.toEqual(later.hat);
  expect(early.slippers).not.toEqual(later.slippers);
  expect(early.gloveLeft).not.toEqual(later.gloveLeft);
});

it('each mitten stays centred on its own tracked hand', () => {
  const time = 10, frame = flameLandmarks(time), boxes = flameGarmentBoxes(time);
  expect(boxes.gloveLeft.x + boxes.gloveLeft.w * 0.25).toBeCloseTo(frame[5]);
  expect(boxes.gloveLeft.y + boxes.gloveLeft.w * 0.51).toBeCloseTo(frame[6]);
  expect(boxes.gloveRight.x + boxes.gloveRight.w * 0.75).toBeCloseTo(frame[7]);
  expect(boxes.gloveRight.y + boxes.gloveRight.w * 0.51).toBeCloseTo(frame[8]);
});

it('poses between measurements interpolate and the loop ends on its last measured pose', () => {
  const a = FLAME_TRACKING[0]!, b = FLAME_TRACKING[1]!;
  const middle = flameLandmarks((a[0] + b[0]) / 2);
  expect(middle[1]).toBeCloseTo((a[1] + b[1]) / 2);
  expect(flameLandmarks(999)).toEqual(FLAME_TRACKING[FLAME_TRACKING.length - 1]);
});
