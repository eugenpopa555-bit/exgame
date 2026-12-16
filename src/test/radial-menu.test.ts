import { beforeEach, describe, expect, it } from 'vitest';
import { RADIAL_IDS, arcGeometry, centerIndex, isTap, releaseTarget, slotLook, slotOffset } from '@/lib/radial-menu';
import { guideDone, markGuideDone, resetGuideMemory } from '@/lib/guide-seen';
import { menuSoundsEnabled, setMenuSounds } from '@/lib/menu-sounds';

const n = RADIAL_IDS.length;

describe('semicircular Home menu', () => {
  it('holds the moved functions, the ticket exchange and the EX AI entry', () => {
    expect([...RADIAL_IDS]).toEqual(['shop', 'gaming', 'sensi', 'calendar', 'flame', 'posts', 'wallet', 'tickets', 'bank', 'album', 'music', 'ai']);
  });
  it('shows exactly three icons at rest, whatever the rotation', () => {
    for (const position of [0, 3, 6, 7, -2, 40]) {
      const visible = RADIAL_IDS.filter((_, i) => slotLook(slotOffset(i, position, n)).opacity > 0);
      expect(visible).toHaveLength(3);
    }
  });
  it('is endless in both directions: the icon leaving one end returns at the other', () => {
    expect(centerIndex(n, n)).toBe(0);
    expect(centerIndex(-1, n)).toBe(n - 1);
    expect(slotOffset(n - 1, 0, n)).toBe(-1);
    expect(slotOffset(0, n - 1, n)).toBe(1);
  });
  it('makes the centre icon larger than the ends', () => {
    expect(slotLook(0).scale).toBeGreaterThan(slotLook(1).scale);
    expect(slotLook(-1).scale).toBe(slotLook(1).scale);
  });
  it('settles on an icon after a swipe, further for a faster finger, bounded', () => {
    expect(releaseTarget(2.2, 0)).toBe(2);
    expect(releaseTarget(2.2, 6)).toBeGreaterThan(releaseTarget(2.2, 2));
    expect(releaseTarget(0, -6)).toBeLessThan(0);
    expect(releaseTarget(0, 500)).toBe(3);
  });
  it('tells a press from a rotation gesture', () => {
    expect(isTap(2, 3)).toBe(true);
    expect(isTap(0, 14)).toBe(false);
  });
  it('runs from the top-right corner to the bottom-right corner, curving left', () => {
    const g = arcGeometry(390, 844);
    const top = g.point(-g.maxAngle), mid = g.point(0), bottom = g.point(g.maxAngle);
    expect(top.x).toBeCloseTo(390, 0); expect(top.y).toBeCloseTo(0, 0);
    expect(bottom.x).toBeCloseTo(390, 0); expect(bottom.y).toBeCloseTo(844, 0);
    expect(mid.x).toBeLessThan(390 - 100); expect(mid.x).toBeGreaterThan(390 / 2);
  });
});

describe('guide acknowledgements', () => {
  beforeEach(() => { localStorage.clear(); resetGuideMemory(); });
  it('stays acknowledged after the app is reopened, separately per guide', () => {
    expect(guideDone('guide-a')).toBe(false);
    markGuideDone('guide-a');
    resetGuideMemory(); // a new app start
    expect(guideDone('guide-a')).toBe(true);
    expect(guideDone('guide-b')).toBe(false);
  });
  it('keeps confirmations saved before this change', () => {
    localStorage.setItem('exg-swipe-guide-off', '1');
    expect(guideDone('exg-swipe-guide-off', '1')).toBe(true);
  });
  it('returns after the installation data is wiped', () => {
    markGuideDone('guide-a'); localStorage.clear(); resetGuideMemory();
    expect(guideDone('guide-a')).toBe(false);
  });
});

describe('menu sound setting', () => {
  beforeEach(() => localStorage.clear());
  it('is on by default and can be switched off and on', () => {
    expect(menuSoundsEnabled()).toBe(true);
    setMenuSounds(false); expect(menuSoundsEnabled()).toBe(false);
    setMenuSounds(true); expect(menuSoundsEnabled()).toBe(true);
  });
});

describe('movable Home launcher', () => {
  it('starts at the middle of the right edge and keeps the place it was dropped at', async () => {
    const { LAUNCHER_SPOT_DEFAULT, launcherPixels, launcherSpot } = await import('@/lib/radial-menu');
    const start = launcherPixels(LAUNCHER_SPOT_DEFAULT, 430, 900, 52);
    expect(start.x).toBe(430 - 8 - 52);
    const dropped = launcherSpot(120, 300, 430, 900, 52);
    expect(launcherPixels(dropped, 430, 900, 52)).toEqual({ x: 120, y: 300 });
  });
  it('never leaves the screen, the header or the bottom navigation area', async () => {
    const { launcherPixels, launcherSpot } = await import('@/lib/radial-menu');
    const far = launcherPixels(launcherSpot(-500, 5000, 430, 900, 52), 430, 900, 52);
    expect(far).toEqual({ x: 8, y: 900 - 96 - 52 });
    const top = launcherPixels(launcherSpot(9999, -40, 430, 900, 52), 430, 900, 52);
    expect(top).toEqual({ x: 430 - 8 - 52, y: 64 });
  });
  it('ignores a damaged saved place', async () => {
    const { parseLauncherSpot } = await import('@/lib/radial-menu');
    expect(parseLauncherSpot('{"x":"a"}')).toBeNull();
    expect(parseLauncherSpot('nope')).toBeNull();
    expect(parseLauncherSpot('{"x":4,"y":-2}')).toEqual({ x: 1, y: 0 });
  });
});
