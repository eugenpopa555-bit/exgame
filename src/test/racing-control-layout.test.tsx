import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ControlEditor, useControlLayout } from '@/game/diamond-racing/control-editor';
import { CONTROL_LAYOUT_KEY, controlBox, defaultControlLayout, normalizeControlLayout } from '@/game/diamond-racing/control-layout';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
describe('custom racing controls', () => {
  it('retains moved centers and independent sizes through stored layout', () => {
    const layout = defaultControlLayout();
    layout.throttle = { x: .6, y: .5, scale: 1.5, opacity: .8 };
    const restored = normalizeControlLayout(JSON.parse(JSON.stringify(layout)));
    expect(restored.throttle).toEqual({ x: .6, y: .5, scale: 1.5, opacity: .8 });
    expect(restored.brake.scale).toBe(1);
  });
  it('keeps resized controls on screen at both landscape sizes', () => {
    for (const [width, height] of [[844, 390], [430, 332]]) {
      if (!width || !height) throw new Error('Missing viewport');
      const box = controlBox('steer', { x: 1, y: 0, scale: 1.8, opacity: 1 }, width, height);
      expect(box.left + box.width).toBeLessThanOrEqual(width - 8 + 1e-8);
      expect(box.top).toBeGreaterThanOrEqual(8 - 1e-8);
    }
  });
  it('saves only on confirmation and restores the saved size after reopening', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    let restoredScale = 0;
    function Harness() {
      const { layout, save } = useControlLayout();
      restoredScale = layout.steer.scale;
      return <ControlEditor layout={layout} steering="wheel" lang="ro" onSave={save} onCancel={() => {}} />;
    }
    const rendered = render(<Harness />);
    fireEvent.change(screen.getByRole('slider', { name: 'Mărime' }), { target: { value: '150' } });
    expect(localStorage.getItem(CONTROL_LAYOUT_KEY)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'SALVEAZĂ' }));
    expect(normalizeControlLayout(JSON.parse(localStorage.getItem(CONTROL_LAYOUT_KEY) ?? 'null')).steer.scale).toBe(1.5);
    rendered.unmount();
    render(<Harness />);
    expect(restoredScale).toBe(1.5);
  });
});