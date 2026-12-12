import { describe, expect, it } from 'vitest';
import { createRenderBlend, ease } from '@/game/render-blend';
import { createRunner, replayRunner, stepRunner } from '@/game/runner/sim';

describe('high refresh rate picture blending', () => {
  it('shows the moment between two rule steps without changing the rules state', () => {
    const blend = createRenderBlend<{ x: number; tick: number; name: string }>(['x']);
    const s = { x: 10, tick: 1, name: 'a' };
    expect(blend.view(s, 0.5)).toBe(s);
    blend.mark(s); s.x = 20; s.tick = 2;
    const shown = blend.view(s, 0.25);
    expect(shown.x).toBe(12.5);
    expect(shown.tick).toBe(2);
    expect(s.x).toBe(20);
    expect(blend.view(s, 7).x).toBe(20);
    expect(blend.view(s, -1).x).toBe(10);
  });

  it('never blends a wrap, a respawn or a take-off, and shows the real state at rest', () => {
    const blend = createRenderBlend<{ x: number; air: number }>(['x', 'air'], 120, { air: 1.5 });
    const s = { x: 395, air: 0 };
    blend.mark(s); s.x = 5; s.air = 40;
    expect(blend.view(s, 0.5)).toEqual({ x: 5, air: 40 });
    blend.mark(s); s.air = 39;
    expect(blend.view(s, 0.5).air).toBe(39.5);
    blend.rest();
    expect(blend.view(s, 0.5)).toBe(s);
  });

  it('keeps easing equal per 1/60 s on 60, 120 and 144 Hz screens', () => {
    const run = (hz: number) => { let v = 0; for (let i = 0; i < hz; i++) v += (1 - v) * ease(0.3, 60 / hz); return v; };
    expect(run(120)).toBeCloseTo(run(60), 9);
    expect(run(144)).toBeCloseTo(run(60), 9);
  });

  it('leaves a recorded run identical: blending reads the state, the replay decides the score', () => {
    const blend = createRenderBlend<ReturnType<typeof createRunner>>(['distance', 'y']);
    const s = createRunner(1234);
    for (let i = 0; i < 300 && !s.dead; i++) { blend.mark(s); stepRunner(s, false, false); blend.view(s, 0.4); }
    const replay = replayRunner(1234, [], s.tick);
    expect(replay.score).toBe(s.score);
  });
});
