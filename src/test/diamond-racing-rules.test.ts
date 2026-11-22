import { describe, expect, it } from 'vitest';
import {
  BOOST_SECONDS,
  BOT_COUNT,
  CAR,
  DEFAULT_RACE_SETTINGS,
  DIAMOND_COUNT,
  MIN_PRIZE_DIAMONDS,
  RACE_SECONDS,
  TRACK_LENGTH,
  createCityLayout,
  createRaceState,
  finishPrize,
  mergeRaceInput,
  normalizeRaceSettings,
  pauseRace,
  resumeRace,
  startRace,
  stepRace,
} from '@/game/diamond-racing/rules';
import { tiltToSteer } from '@/game/diamond-racing/controls';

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

  it('places exactly 160 diamonds and six independent bots', () => {
    const state = createRaceState();
    expect(state.diamonds).toHaveLength(DIAMOND_COUNT);
    expect(state.bots).toHaveLength(BOT_COUNT);
    expect(new Set(state.bots.map(bot => bot.pace)).size).toBeGreaterThan(3);
  });

  it('collects a road diamond once and never above the course total', () => {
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

  it('allows all 160 road diamonds to be collected in one race', () => {
    const state = createRaceState();
    // Isolate pickup capacity from collisions; obstacle avoidance is tested separately.
    state.obstacles = []; state.bots = []; state.powerUps = []; state.grenades = [];
    startRace(state);
    for (const diamond of state.diamonds) {
      state.progress = diamond.progress;
      state.lateral = diamond.lateral;
      state.collisionCooldown = 0;
      step(state);
    }
    expect(state.collected).toBe(160);
    expect(state.diamonds.every(diamond => diamond.collected)).toBe(true);
  });

  it('awards exactly 100 collected diamonds after reaching the finish', () => {
    const state = createRaceState();
    startRace(state);
    state.collected = MIN_PRIZE_DIAMONDS;
    state.progress = TRACK_LENGTH - 0.01;
    state.speed = 30;
    step(state, gas);
    expect(state.phase).toBe('won');
    expect(finishPrize(state)).toBe(100);
  });

  it('awards zero at the finish with only 89 diamonds', () => {
    expect(finishPrize({ phase: 'won', collected: 89 })).toBe(0);
  });

  it('caps a finished result at 160 diamonds', () => {
    const state = createRaceState();
    state.phase = 'won';
    state.collected = 200;
    expect(finishPrize(state)).toBe(160);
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
      const hazards = [...state.obstacles.filter(o => !o.hit), ...state.grenades.filter(g => !g.taken)];
      const hazard = hazards.find(obstacle => obstacle.progress > state.progress && obstacle.progress - state.progress < 45 && Math.abs(obstacle.lateral - state.lateral) < 2.8);
      const target = hazard ? (hazard.lateral > 0 ? -3.8 : 3.8) : 0;
      step(state, { throttle: 1, brake: 0, steer: -Math.max(-1, Math.min(1, (target - state.lateral) * 0.22 - state.heading * 1.5)) });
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

  it('steers keyboard-right and clockwise touch right on screen, and left on screen', () => {
    const drive = (input: ReturnType<typeof mergeRaceInput>) => {
      const state = createRaceState();
      state.obstacles = [];
      state.bots = [];
      state.speed = 24;
      startRace(state);
      for (let index = 0; index < 18; index++) step(state, input);
      return state.lateral;
    };
    expect(drive(mergeRaceInput(new Set(['KeyD']), idle))).toBeLessThan(0);
    expect(drive(mergeRaceInput(new Set(), { ...idle, steer: 0.8 }))).toBeLessThan(0);
    expect(drive(mergeRaceInput(new Set(['KeyA']), idle))).toBeGreaterThan(0);
  });

  it('keeps city buildings on both sides from the start through beyond the finish', () => {
    const buildings = createCityLayout('medium');
    for (let start = 0; start < TRACK_LENGTH; start += 240) {
      for (const side of [-1, 1]) {
        expect(buildings.some(building => building.progress >= start && building.progress < start + 280 && Math.sign(building.lateral) === side)).toBe(true);
      }
    }
    expect(buildings.some(building => building.progress > TRACK_LENGTH && building.lateral < 0)).toBe(true);
    expect(buildings.some(building => building.progress > TRACK_LENGTH && building.lateral > 0)).toBe(true);
    expect(buildings.every(building => Math.abs(building.lateral) >= 18 && building.model >= 0 && building.model < 3)).toBe(true);
  });

  it('keeps steering on the selected side and validates saved settings', () => {
    expect(normalizeRaceSettings({ controls: 'right' }).controls).toBe('right');
    expect(normalizeRaceSettings({ sensitivity: 99, engineVolume: -2, quality: 'low' })).toEqual({ ...DEFAULT_RACE_SETTINGS, sensitivity: 1.6, engineVolume: 0, quality: 'low' });
  });

  it('lightning boost raises top speed above normal for 3 seconds', () => {
    const state = createRaceState();
    startRace(state);
    const bolt = state.powerUps.find(power => power.kind === 'boost')!;
    state.obstacles = []; state.bots = [];
    state.progress = bolt.progress; state.lateral = bolt.lateral; state.speed = 49;
    step(state, gas);
    expect(state.boostTime).toBeCloseTo(BOOST_SECONDS, 1);
    for (let i = 0; i < 120; i++) step(state, gas);
    expect(state.speed).toBeGreaterThan(CAR.topSpeed);
    for (let i = 0; i < 240; i++) step(state, gas);
    expect(state.boostTime).toBe(0);
  });

  it('magnet pulls nearby diamonds from other lanes for 2 seconds', () => {
    const state = createRaceState();
    startRace(state);
    state.obstacles = []; state.bots = [];
    const magnet = state.powerUps.find(power => power.kind === 'magnet')!;
    state.progress = magnet.progress; state.lateral = magnet.lateral;
    step(state);
    expect(state.magnetTime).toBeGreaterThan(1.9);
    const before = state.collected;
    for (let i = 0; i < 60; i++) step(state);
    expect(state.collected - before).toBeGreaterThan(1);
  });

  it('accepts tilt steering and maps a right tilt to right steer', () => {
    expect(normalizeRaceSettings({ steering: 'tilt' }).steering).toBe('tilt');
    expect(tiltToSteer(20, 90)).toBeGreaterThan(0.5);
    expect(tiltToSteer(20, 270)).toBeLessThan(-0.5);
    expect(tiltToSteer(1, 90)).toBe(0);
  });
});

describe('versus demo and rubber walls', () => {
  it('starts every racer on one row with separate lanes so gas accelerates cleanly', async () => {
    const { createRaceState, startRace, stepRace, versusGridPosition } = await import('@/game/diamond-racing/rules');
    const grid = Array.from({ length: 6 }, (_, index) => versusGridPosition(index));
    expect(new Set(grid.map(slot => slot.lateral)).size).toBe(6);
    expect(grid.every(slot => slot.progress === 0)).toBe(true);
    for (let a = 0; a < grid.length; a++) for (let b = a + 1; b < grid.length; b++) {
      expect(Math.abs(grid[a]!.lateral - grid[b]!.lateral)).toBeGreaterThanOrEqual(1.9);
    }
    const s = createRaceState('versus');
    Object.assign(s, grid[0]);
    s.bots = [{ id: 1, ...grid[1]!, speed: 0, targetLateral: grid[1]!.lateral, pace: 0, decisionIn: 1 }];
    startRace(s);
    for (let i = 0; i < 180; i++) stepRace(s, { throttle: 1, brake: 0, steer: 0 }, 1 / 60);
    expect(s.speed).toBeGreaterThan(25);
    expect(s.progress).toBeGreaterThan(40);
  });
  it('aligns the DIAMOND player and all six rivals on the same starting row', async () => {
    const { createRaceState } = await import('@/game/diamond-racing/rules');
    const state = createRaceState('diamond');
    expect(state.progress).toBe(0);
    expect(state.bots.every(bot => bot.progress === 0)).toBe(true);
    const lanes = [state.lateral, ...state.bots.map(bot => bot.lateral)];
    expect(new Set(lanes).size).toBe(7);
    expect(Math.max(...lanes) - Math.min(...lanes)).toBeCloseTo(11.52);
  });
  it('presents every car before one marshal wave and releases only at the end', async () => {
    const { INTRO_CAR_MS, INTRO_MARSHAL_MS, raceIntroMilliseconds, raceIntroStage } = await import('@/game/diamond-racing/rules');
    expect(raceIntroMilliseconds(2)).toBe(2 * INTRO_CAR_MS + INTRO_MARSHAL_MS);
    expect(raceIntroStage(0, 2)).toEqual({ stage: 'cars', index: 0 });
    expect(raceIntroStage(INTRO_CAR_MS, 2)).toEqual({ stage: 'cars', index: 1 });
    expect(raceIntroStage(2 * INTRO_CAR_MS, 2)).toEqual({ stage: 'marshal', index: 1 });
    expect(raceIntroStage(raceIntroMilliseconds(2) - 1, 2).stage).toBe('marshal');
    expect(raceIntroStage(raceIntroMilliseconds(2), 2).stage).toBe('done');
  });
  it('versus mode has no diamonds, magnets, obstacles or bots, only lightning boosts', async () => {
    const { createRaceState } = await import('@/game/diamond-racing/rules');
    const s = createRaceState('versus');
    expect(s.diamonds).toHaveLength(0);
    expect(s.obstacles).toHaveLength(0);
    expect(s.bots).toHaveLength(0);
    expect(s.powerUps.length).toBeGreaterThan(0);
    expect(s.powerUps.every(p => p.kind === 'boost')).toBe(true);
  });
  it('walls throw the car back toward the road instead of pinning it', async () => {
    const { createRaceState, startRace, stepRace, WALL_LIMIT } = await import('@/game/diamond-racing/rules');
    const s = createRaceState('versus');
    startRace(s);
    s.speed = 40;
    let maxAbs = 0;
    for (let i = 0; i < 240; i++) { stepRace(s, { throttle: 1, brake: 0, steer: -1 }, 1 / 60); maxAbs = Math.max(maxAbs, Math.abs(s.lateral)); }
    expect(maxAbs).toBeLessThanOrEqual(WALL_LIMIT);
    expect(s.speed).toBeGreaterThan(10);
  });
});
