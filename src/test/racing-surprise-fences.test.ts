import { describe, expect, it } from 'vitest';
import { createCourse, createRaceState, startRace, stepRace } from '@/game/diamond-racing/rules';

const idle = { throttle: 0, brake: 0, steer: 0 };
function race() {
  const state = createRaceState();
  state.bots = []; state.powerUps = [];
  state.obstacles = [{ progress: 300, lateral: 0, surprise: true, revealed: false, hit: false }];
  startRace(state);
  return state;
}
describe('surprise fences and one-way diamonds', () => {
  it('hides the fence until the car is close, then keeps it revealed after a shove', () => {
    const state = race();
    state.progress = 275;
    stepRace(state, idle, 0);
    expect(state.obstacles[0]?.revealed).toBe(false);
    state.progress = 276;
    stepRace(state, idle, 0);
    expect(state.obstacles[0]?.revealed).toBe(true);
    state.progress = 260;
    stepRace(state, idle, 0);
    expect(state.obstacles[0]?.revealed).toBe(true);
  });
  it('shoves the car backwards eight metres once and reduces speed', () => {
    const state = race();
    state.progress = 300; state.speed = 35;
    stepRace(state, idle, 0);
    expect(state.progress).toBe(292);
    expect(state.speed).toBe(14);
    expect(state.events).toContain('collision');
    state.progress = 300; state.lateral = 0; state.collisionCooldown = 0;
    stepRace(state, idle, 0);
    expect(state.progress).toBe(300);
  });
  it('removes missed diamonds behind the impact and cannot collect them on the return', () => {
    const state = race();
    state.diamonds = [{ progress: 292, lateral: 0, collected: false }, { progress: 280, lateral: 0, collected: true }];
    state.collected = 1; state.progress = 300;
    stepRace(state, idle, 0);
    expect(state.diamonds[0]?.missed).toBe(true);
    expect(state.collected).toBe(1);
    state.lateral = 0; state.magnetTime = 2;
    stepRace(state, idle, 0.05);
    expect(state.collected).toBe(1);
    expect(state.diamonds[1]?.collected).toBe(true);
  });
  it('varies center-fence positions between courses but leaves side passages', () => {
    const low = createCourse(() => 0).obstacles.filter(o => o.surprise);
    const high = createCourse(() => 1).obstacles.filter(o => o.surprise);
    expect(low).toHaveLength(6);
    expect(low[0]?.progress).not.toBe(high[0]?.progress);
    expect(high.every(o => Math.abs(o.lateral) <= 1)).toBe(true);
  });
});