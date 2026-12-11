import { describe, expect, it } from 'vitest';
import { fitHeld, fitScale, fitsPhone, fitViewport, keyboardOpen, SCREEN_FIT_SCRIPT } from '@/lib/screen-fit';

describe('stable phone layout', () => {
  it('leaves the band the design was drawn for untouched', () => {
    for (const width of [412, 414, 428, 430]) expect(fitScale(width)).toBe(1);
  });
  it('keeps the phone layout for every Smallest width the owner listed', () => {
    for (const width of [450, 500, 600, 720, 800, 960]) {
      const layout = width / fitScale(width);
      expect(Math.round(layout)).toBe(430);
    }
  });
  it('gives narrower phones the same layout instead of a squeezed one', () => {
    for (const width of [280, 320, 360, 375, 393]) expect(Math.round(width / fitScale(width))).toBe(412);
  });
  it('still scales at extreme developer DPI values', () => {
    expect(Math.round(1500 / fitScale(1500))).toBe(430);
    expect(Math.round(2400 / fitScale(2400))).toBe(430);
    expect(Math.round(160 / fitScale(160))).toBe(412);
  });
  it('ignores impossible screen sizes', () => {
    expect(fitScale(0)).toBe(1);
    expect(fitScale(Number.NaN)).toBe(1);
    expect(fitScale(20000)).toBe(1);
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
  it('names the layout width on Android so a WebView cannot merely zoom in', () => {
    expect(fitViewport(0.8738, 412)).toMatch(/^width=412, initial-scale=0\.8738, /);
  });
  it('falls back to the plain layout when the asked width was not applied', () => {
    expect(fitHeld(412, 412)).toBe(true);
    expect(fitHeld(429, 430)).toBe(true);
    expect(fitHeld(360, 412)).toBe(false);
    expect(fitHeld(900, 430)).toBe(false);
  });
  it('reports the keyboard only while typing with a clearly shorter screen', () => {
    expect(keyboardOpen(true, 500, 860)).toBe(true);
    expect(keyboardOpen(false, 500, 860)).toBe(false);
    expect(keyboardOpen(true, 800, 860)).toBe(false);
  });
});
