import { afterEach, describe, expect, it, vi } from 'vitest';
import { startVisibleFrames, writeHudProgress, writeHudText } from '@/game/render-loop';
import { createAdaptiveRenderRatio } from '@/game/render-quality';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('render-only optimizations', () => {
  it('cancels the frame on hide, starts only one frame on return and stops on disposal', () => {
    let hidden = false, id = 0;
    const queue = new Map<number, FrameRequestCallback>();
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { queue.set(++id, cb); return id; });
    vi.stubGlobal('cancelAnimationFrame', (n: number) => queue.delete(n));
    const draw = vi.fn(), reset = vi.fn();
    const stop = startVisibleFrames(draw, reset);
    try {
      expect(queue.size).toBe(1);
      const first = queue.get(id)!; queue.delete(id); first(16);
      expect(draw).toHaveBeenCalledTimes(1); expect(queue.size).toBe(1);
      hidden = true; document.dispatchEvent(new Event('visibilitychange'));
      expect(queue.size).toBe(0); expect(reset).toHaveBeenCalledTimes(1);
      hidden = false; document.dispatchEvent(new Event('visibilitychange'));
      expect(queue.size).toBe(1); expect(reset).toHaveBeenCalledTimes(2);
    } finally { stop(); }
    expect(queue.size).toBe(0);
  });
  it('writes only changed HUD text and progress, clamping the display range', () => {
    const label = document.createElement('span'), bar = document.createElement('div');
    writeHudText(label, '5'); const child = label.firstChild;
    writeHudText(label, '5'); expect(label.firstChild).toBe(child);
    writeHudText(label, '6'); expect(label.textContent).toBe('6');
    writeHudProgress(bar, 'width', 125); expect(bar.style.width).toBe('100%');
    writeHudProgress(bar, 'width', -5); expect(bar.style.width).toBe('0%');
    writeHudProgress(bar, 'height', 33.333); expect(bar.style.height).toBe('33.33%');
  });
  it('supports an adaptive 2D canvas using the same controller as WebGL', () => {
    let pixels = 0;
    const ratio = createAdaptiveRenderRatio({ setPixelRatio: (r) => { pixels = r * r; } }, 3);
    expect(pixels).toBe(2.25);
    for (let i = 0; i <= 40; i++) ratio.frame(i * 35);
    expect(ratio.ratio()).toBe(1.25);
    expect(pixels).toBe(1.5625);
  });
});
