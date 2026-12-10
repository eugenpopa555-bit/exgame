import { describe, expect, it } from 'vitest';
import { fitScale, fitsPhone, fitViewport, keyboardOpen, SCREEN_FIT_SCRIPT } from '@/lib/screen-fit';

describe('stable phone layout', () => {
  it('leaves ordinary phone widths untouched', () => {
    for (const width of [360, 393, 412, 430, 448]) expect(fitScale(width)).toBe(1);
  });
  it('keeps the phone layout for every Smallest width the owner listed', () => {
    for (const width of [450, 500, 600, 720, 800, 960]) {
      const layout = width / fitScale(width);
      expect(Math.round(layout)).toBe(430);
    }
  });
  it('widens the layout to 360 on very small or enlarged displays', () => {
    expect(Math.round(320 / fitScale(320))).toBe(360);
    expect(Math.round(280 / fitScale(280))).toBe(360);
  });
  it('ignores impossible screen sizes', () => {
    expect(fitScale(0)).toBe(1);
    expect(fitScale(Number.NaN)).toBe(1);
    expect(fitScale(4000)).toBe(1);
  });
  it('applies to phones only', () => {
    expect(fitsPhone('Mozilla/5.0 (Linux; Android 14; Redmi Note 15) AppleWebKit/537.36 Mobile')).toBe(true);
    expect(fitsPhone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(true);
    expect(fitsPhone('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130')).toBe(false);
    expect(fitsPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605')).toBe(false);
  });
  it('locks the scale and keeps keyboard and safe-area behaviour', () => {
    const content = fitViewport(2.2326);
    expect(content).toContain('initial-scale=2.2326, minimum-scale=2.2326, maximum-scale=2.2326');
    expect(content).not.toContain('width=');
    expect(content).toContain('interactive-widget=resizes-content');
    expect(SCREEN_FIT_SCRIPT).toContain('data-screen-fit');
  });
  it('reports the keyboard only while typing with a clearly shorter screen', () => {
    expect(keyboardOpen(true, 500, 860)).toBe(true);
    expect(keyboardOpen(false, 500, 860)).toBe(false);
    expect(keyboardOpen(true, 800, 860)).toBe(false);
  });
});
