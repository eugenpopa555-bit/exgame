import { beforeEach, describe, expect, it } from 'vitest';
import { RADIAL_IDS, arcGeometry, centerIndex, isTap, releaseTarget, slotLook, slotOffset } from '@/lib/radial-menu';
import { guideDone, markGuideDone, resetGuideMemory } from '@/lib/guide-seen';
import { menuSoundsEnabled, setMenuSounds } from '@/lib/menu-sounds';

const n = RADIAL_IDS.length;

describe('semicircular Home menu', () => {
  it('holds the seven moved functions', () => {
    expect([...RADIAL_IDS]).toEqual(['shop', 'gaming', 'sensi', 'calendar', 'posts', 'wallet', 'music']);
  });
  it('shows exactly three icons at rest, whatever the rotation', () => {
    for (const position of [0, 3, 6, 7, -2, 40]) {
      const visible = RADIAL_IDS.filter((_, i) => slotLook(slotOffset(i, position, n)).opacity > 0);
      expect(visible).toHaveLength(3);
    }
  });
  it('is endless in both directions: the icon leaving one end returns at the other', () => {
    expect(centerIndex(7, n)).toBe(0);
    expect(centerIndex(-1, n)).toBe(6);
    expect(slotOffset(6, 0, n)).toBe(-1);
    expect(slotOffset(0, 6, n)).toBe(1);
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
