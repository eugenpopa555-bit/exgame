import { describe, expect, it } from 'vitest';
import {
  BOT_COUNT,
  DEFAULT_RACE_SETTINGS,
  DIAMOND_COUNT,
  RACE_SECONDS,
  TRACK_LENGTH,
  createRaceState,
  finishPrize,
  mergeRaceInput,
  normalizeRaceSettings,
  pauseRace,
  resumeRace,
  startRace,
  stepRace,
} from '@/game/diamond-racing/rules';

const idle = { throttle: 0, brake: 0, steer: 0 };
const gas = { throttle: 1, brake: 0, steer: 0 };
const step = (state: ReturnType<typeof createRaceState>, input = idle) => stepRace(state, input, 1 / 60);

describe('EX Diamond Racing rules', () => {
  it('runs exactly 60 seconds and gives zero when time expires before finish', () => {
    const state = createRaceState();
    startRace(state);
    for (let i = 0; i < RACE_SECONDS * 60 + 2; i++) step(state);
    expect(state.phase).toBe('lost');
    expect(state.timeLeft).toBe(0);
    expect(finishPrize(state)).toBe(0);
  });

  it('places exactly 100 diamonds and six independent bots', () => {
    const state = createRaceState();
    expect(state.diamonds).toHaveLength(DIAMOND_COUNT);
    expect(state.bots).toHaveLength(BOT_COUNT);
    expect(new Set(state.bots.map(bot => bot.pace)).size).toBeGreaterThan(3);
  });

  it('collects a road diamond once and never above 100', () => {
    const state = createRaceState();
    startRace(state);
    const diamond = state.diamonds[0]!;
    state.progress = diamond.progress;
    state.lateral = diamond.lateral;
    step(state);
    step(state);
    expect(state.collected).toBe(1);
    expect(state.diamonds[0]?.collected).toBe(true);
  });

  it('allows all 100 road diamonds to be collected in one race', () => {
    const state = createRaceState();
    startRace(state);
    for (const diamond of state.diamonds) {
      state.progress = diamond.progress;
      state.lateral = diamond.lateral;
      state.collisionCooldown = 0;
      step(state);
    }
    expect(state.collected).toBe(100);
    expect(state.diamonds.every(diamond => diamond.collected)).toBe(true);
  });

  it('awards collected diamonds only after reaching the finish', () => {
    const state = createRaceState();
    startRace(state);
    state.collected = 73;
    state.progress = TRACK_LENGTH - 0.01;
    state.speed = 30;
    step(state, gas);
    expect(state.phase).toBe('won');
    expect(finishPrize(state)).toBe(73);
  });

  it('caps a finished result at 100 diamonds', () => {
    const state = createRaceState();
    state.phase = 'won';
    state.collected = 140;
    expect(finishPrize(state)).toBe(100);
  });

  it('pauses and resumes the exact timer, speed and progress', () => {
    const state = createRaceState();
    startRace(state);
    for (let i = 0; i < 120; i++) step(state, gas);
    const snapshot = { time: state.timeLeft, speed: state.speed, progress: state.progress };
    pauseRace(state);
    for (let i = 0; i < 600; i++) step(state, gas);
    expect(state.timeLeft).toBe(snapshot.time);
    expect(state.speed).toBe(snapshot.speed);
    expect(state.progress).toBe(snapshot.progress);
    resumeRace(state);
    step(state, gas);
    expect(state.timeLeft).toBeLessThan(snapshot.time);
    expect(state.progress).toBeGreaterThan(snapshot.progress);
  });

  it('accelerates with gas and brakes to a stop', () => {
    const state = createRaceState();
    state.obstacles = [];
    state.bots = [];
    startRace(state);
    for (let i = 0; i < 180; i++) step(state, gas);
    expect(state.speed).toBeGreaterThan(25);
    for (let i = 0; i < 180; i++) step(state, { throttle: 0, brake: 1, steer: 0 });
    expect(state.speed).toBe(0);
  });

  it('reduces speed on a physical obstacle collision', () => {
    const state = createRaceState();
    startRace(state);
    const obstacle = state.obstacles[0]!;
    state.progress = obstacle.progress;
    state.lateral = obstacle.lateral;
    state.speed = 35;
    step(state);
    expect(state.speed).toBeLessThan(20);
    expect(state.events).toContain('collision');
  });

  it('reduces speed on contact with a bot', () => {
    const state = createRaceState();
    startRace(state);
    const bot = state.bots[0]!;
    state.progress = bot.progress;
    state.lateral = bot.lateral;
    state.speed = 30;
    step(state);
    expect(state.speed).toBeLessThan(20);
    expect(state.events).toContain('collision');
  });

  it('makes a finish possible inside the limit with skilled driving', () => {
    const state = createRaceState();
    startRace(state);
    for (let i = 0; i < RACE_SECONDS * 60 && state.phase === 'running'; i++) {
      const hazard = state.obstacles.find(obstacle => obstacle.progress > state.progress && obstacle.progress - state.progress < 35 && Math.abs(obstacle.lateral - state.lateral) < 2);
      const target = hazard ? (hazard.lateral > 0 ? -3.8 : 3.8) : 0;
      step(state, { throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, (target - state.lateral) * 0.22 - state.heading * 1.5)) });
    }
    expect(state.phase).toBe('won');
    expect(state.timeLeft).toBeGreaterThan(0);
  });

  it('maps keyboard and simultaneous touch controls consistently', () => {
    const input = mergeRaceInput(new Set(['ArrowLeft', 'ArrowUp']), { throttle: 1, brake: 1, steer: 0.5 }, 1);
    expect(input.throttle).toBe(1);
    expect(input.brake).toBe(1);
    expect(input.steer).toBe(0.5);
    expect(mergeRaceInput(new Set(['KeyA']), idle).steer).toBe(-1);
    expect(mergeRaceInput(new Set(['KeyD']), idle).steer).toBe(1);
  });

  it('keeps steering on the selected side and validates saved settings', () => {
    expect(normalizeRaceSettings({ controls: 'right' }).controls).toBe('right');
    expect(normalizeRaceSettings({ sensitivity: 99, engineVolume: -2, quality: 'low' })).toEqual({ ...DEFAULT_RACE_SETTINGS, sensitivity: 1.6, engineVolume: 0, quality: 'low' });
  });
});
