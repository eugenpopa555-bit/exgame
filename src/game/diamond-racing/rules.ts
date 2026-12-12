export const RACE_SECONDS = 60;
export const TRACK_LENGTH = 1500;
export const ROAD_HALF_WIDTH = 6.5;
export const DIAMOND_COUNT = 160;
export const MIN_PRIZE_DIAMONDS = 100;
export const BOOST_SECONDS = 3;
export const MAGNET_SECONDS = 2;
export const BOOST = { topSpeed: 70, acceleration: 34 } as const;
export const MAGNET = { reachAhead: 34, reachBehind: 6, pull: 46 } as const;
export const BOT_COUNT = 6;
export const FENCE_REVEAL_METERS = 24;
export const FENCE_KNOCKBACK_METERS = 8;
export const RECOVERY_CLOCK_COUNT = 2;
export const RECOVERY_CLOCK_SECONDS = 2;
export const EXPLOSION_SECONDS = 1;
export type RaceCar = 'coupe' | 'sedan';

export const CAR = {
  acceleration: 15,
  brake: 29,
  drag: 0.19,
  topSpeed: 49,
  steeringRate: 5.5,
  maxHeading: 0.48,
  offRoadDrag: 2.8,
} as const;

export type RacePhase = 'ready' | 'running' | 'paused' | 'won' | 'lost';
export type RaceEvent = 'diamond' | 'collision' | 'win' | 'lose' | 'boost' | 'magnet' | 'explosion' | 'clock';
export type PowerKind = 'boost' | 'magnet';
export interface Grenade { progress: number; lateral: number; taken: boolean }
export interface RecoveryClock { progress: number; lateral: number; taken: boolean }

export interface PowerUp {
  kind: PowerKind;
  progress: number;
  lateral: number;
  taken: boolean;
}

export interface RaceInput {
  throttle: number;
  brake: number;
  steer: number;
}

export interface BotState {
  id: number;
  progress: number;
  lateral: number;
  speed: number;
  targetLateral: number;
  pace: number;
  decisionIn: number;
}

export interface Obstacle {
  progress: number;
  lateral: number;
  surprise?: boolean;
  revealed?: boolean;
  hit?: boolean;
}

export interface Diamond {
  progress: number;
  lateral: number;
  collected: boolean;
  missed?: boolean;
}

export type RaceMode = 'diamond' | 'versus';
export const VERSUS_SECONDS = 150;

/** Every racer starts on the same straight line, with enough lateral space to accelerate cleanly. */
export function versusGridPosition(index: number, total = 6) {
  const slot = Math.max(0, Math.floor(index));
  const count = Math.max(1, Math.floor(total));
  return { progress: 0, lateral: (slot - (count - 1) / 2) * 1.92 };
}

export const INTRO_CAR_MS = 700;
export const INTRO_MARSHAL_MS = 1800;
export interface RaceCinematicRacer { id: string; name: string; progress: number; lateral: number }
export interface RaceCinematic { startedAt: number; racers: RaceCinematicRacer[] }
export type RaceIntroStage = { stage: 'cars' | 'marshal' | 'done'; index: number };

export function raceIntroMilliseconds(racerCount: number) {
  return Math.max(1, Math.floor(racerCount)) * INTRO_CAR_MS + INTRO_MARSHAL_MS;
}

export function raceIntroStage(elapsedMs: number, racerCount: number): RaceIntroStage {
  const count = Math.max(1, Math.floor(racerCount));
  if (elapsedMs >= raceIntroMilliseconds(count)) return { stage: 'done', index: count - 1 };
  if (elapsedMs >= count * INTRO_CAR_MS) return { stage: 'marshal', index: count - 1 };
  return { stage: 'cars', index: Math.max(0, Math.min(count - 1, Math.floor(Math.max(0, elapsedMs) / INTRO_CAR_MS))) };
}

export interface RaceState {
  extreme?: boolean;
  mode: RaceMode;
  wallBounce: number;
  phase: RacePhase;
  timeLeft: number;
  progress: number;
  lateral: number;
  speed: number;
  heading: number;
  steer: number;
  collected: number;
  collisionCooldown: number;
  diamonds: Diamond[];
  powerUps: PowerUp[];
  boostTime: number;
  magnetTime: number;
  obstacles: Obstacle[];
  bots: BotState[];
  events: RaceEvent[];
  furthestProgress: number;
  grenades: Grenade[];
  recoveryClocks: RecoveryClock[];
  recoveryUnlocked: boolean;
  explosionTime: number;
  carGeneration: number;
  car: RaceCar;
}

export interface RaceSettings {
  controls: 'left' | 'right';
  steering: 'wheel' | 'arrows' | 'tilt';
  sensitivity: number;
  engineVolume: number;
  effectsVolume: number;
  quality: 'low' | 'medium' | 'high';
}

export interface CityBuilding {
  progress: number;
  lateral: number;
  scale: number;
  turn: number;
  model: number;
  district: number;
}

/** Paired commercial buildings cover the whole course; districts enable useful frustum culling. */
export function createCityLayout(quality: RaceSettings['quality']): CityBuilding[] {
  const spacing = quality === 'low' ? 116 : quality === 'high' ? 68 : 84;
  const buildings: CityBuilding[] = [];
  let index = 0;
  for (let progress = 28; progress <= TRACK_LENGTH + 112; progress += spacing) {
    for (const side of [-1, 1]) {
      const staggeredProgress = progress + (side > 0 ? spacing * 0.38 : 0);
      buildings.push({
        progress: staggeredProgress,
        lateral: side * (18 + index % 3 * 2.1),
        scale: 4.25 + index % 4 * 0.32,
        turn: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        model: index % 3,
        district: Math.floor(staggeredProgress / 240),
      });
      index += 1;
    }
  }
  return buildings;
}

export const DEFAULT_RACE_SETTINGS: RaceSettings = {
  controls: 'left',
  steering: 'wheel',
  sensitivity: 1,
  engineVolume: 0.45,
  effectsVolume: 0.65,
  quality: 'medium',
};

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const approach = (value: number, target: number, amount: number) => value < target
  ? Math.min(value + amount, target)
  : Math.max(value - amount, target);

/** Track-local coordinates: progress follows +Z, lateral follows the road's right vector. */
export function trackX(progress: number) {
  return Math.sin(progress / 118) * 13 + Math.sin(progress / 43) * 4.5;
}

export function trackYaw(progress: number) {
  const slope = 13 / 118 * Math.cos(progress / 118) + 4.5 / 43 * Math.cos(progress / 43);
  return Math.atan(slope);
}

export function trackPosition(progress: number, lateral = 0) {
  const yaw = trackYaw(progress);
  return {
    x: trackX(progress) + Math.cos(yaw) * lateral,
    y: 0,
    z: progress - Math.sin(yaw) * lateral,
    yaw,
  };
}

export function createCourse(random: () => number = Math.random) {
  const obstacles: Obstacle[] = Array.from({ length: 13 }, (_, index) => ({
    progress: 155 + index * 101,
    lateral: [-3.6, 0, 3.6, -1.8, 1.8][index % 5] ?? 0,
  }));
  for (let index = 0; index < 6; index++) obstacles.push({
    progress: 235 + index * 205 + clamp(random(), 0, 1) * 65,
    lateral: 0,
    surprise: true, revealed: false, hit: false,
  });
  // Zig-zag lines across all lanes: collecting everything needs constant precise steering.
  const lanes = [-4.4, -2.2, 0, 2.2, 4.4];
  const diamonds: Diamond[] = Array.from({ length: DIAMOND_COUNT }, (_, index) => {
    const progress = 50 + index * 8.85;
    const lane = lanes[(index * 3 + Math.floor(index / 6) * 2) % 5]!;
    return { progress, lateral: lane, collected: false };
  });
  const powerUps: PowerUp[] = [];
  for (let index = 0; index < 7; index++) powerUps.push({ kind: 'boost', progress: 120 + index * 200, lateral: [0, -3.2, 3.2, -1.6, 1.6, 0, -3.2][index]!, taken: false });
  for (let index = 0; index < 5; index++) powerUps.push({ kind: 'magnet', progress: 215 + index * 270, lateral: [3, -3, 1.5, -1.5, 0][index]!, taken: false });
  return { obstacles, diamonds, powerUps };
}

/** Small seeded generator (integer maths only) so the server can rebuild the same course. */
export function seededRandom(seed: number) {
  let value = seed | 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places the hidden fences of a fresh solo race from the seed the server issued for it. */
export function seedCourse(state: RaceState, seed: number, rulesVersion = 0) {
  state.extreme = state.mode === 'diamond' && rulesVersion === 2;
  if (state.extreme) {
    for (const diamond of state.diamonds) diamond.lateral *= 1.15;
    state.obstacles.push(...Array.from({ length: 8 }, (_, i) => ({ progress: 185 + i * 155, lateral: i % 2 ? -3.5 : 3.5 })));
  }
  const random = seededRandom(seed);
  let index = 0;
  for (const obstacle of state.obstacles) {
    if (!obstacle.surprise) continue;
    obstacle.progress = 235 + index * 205 + random() * 65;
    index += 1;
  }
}

// Verified races are replayed on the server, so the physics may only use arithmetic that every
// JavaScript engine rounds identically: no Math.sin/cos/hypot. The heading stays within ±0.5 rad,
// where these short series are exact to about 1e-12.
const sinSmall = (x: number) => { const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110))))); };
const cosSmall = (x: number) => { const q = x * x; return 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56 * (1 - q / 90)))); };

export function createRaceState(mode: RaceMode = 'diamond'): RaceState {
  const course = createCourse();
  const versus = mode === 'versus';
  const startingGrid = Array.from({ length: 7 }, (_, index) => versusGridPosition(index, 7));
  const playerStart = startingGrid[3]!;
  const botStarts = startingGrid.filter((_, index) => index !== 3);
  return {
    mode,
    wallBounce: 0,
    phase: 'ready',
    timeLeft: versus ? VERSUS_SECONDS : RACE_SECONDS,
    progress: playerStart.progress,
    lateral: playerStart.lateral,
    speed: 0,
    heading: 0,
    steer: 0,
    collected: 0,
    collisionCooldown: 0,
    // Versus: a pure race between real players with only lightning boosts on the road.
    diamonds: versus ? [] : course.diamonds,
    powerUps: versus ? course.powerUps.filter(power => power.kind === 'boost') : course.powerUps,
    boostTime: 0,
    magnetTime: 0,
    obstacles: versus ? [] : course.obstacles,
    bots: versus ? [] : Array.from({ length: BOT_COUNT }, (_, id) => ({
      id,
      progress: botStarts[id]!.progress,
      lateral: botStarts[id]!.lateral,
      speed: 0,
      targetLateral: botStarts[id]!.lateral,
      pace: [35, 38, 32, 40, 34, 37][id]!,
      decisionIn: 0.3 + id * 0.17,
    })),
    events: [],
    furthestProgress: 0,
    grenades: versus ? [] : Array.from({ length: 4 }, (_, index) => ({ progress: 350 + index * 290, lateral: [-2.2, 2.2, 0, -3.2][index] ?? 0, taken: false })),
    recoveryClocks: [],
    recoveryUnlocked: false,
    explosionTime: 0,
    carGeneration: 0,
    car: 'coupe',
  };
}

export function startRace(state: RaceState) {
  if (state.phase === 'ready') state.phase = 'running';
}

export function pauseRace(state: RaceState) {
  if (state.phase === 'running') state.phase = 'paused';
}

export function resumeRace(state: RaceState) {
  if (state.phase === 'paused') state.phase = 'running';
}

export function finishPrize(state: Pick<RaceState, 'phase' | 'collected'>) {
  return state.phase === 'won' && state.collected >= MIN_PRIZE_DIAMONDS
    ? clamp(Math.floor(state.collected), 0, DIAMOND_COUNT)
    : 0;
}

function collide(state: RaceState, speedFactor = 0.46) {
  if (state.collisionCooldown > 0) return;
  state.speed *= speedFactor;
  state.collisionCooldown = 0.65;
  state.events.push('collision');
}

function updateBots(state: RaceState, dt: number) {
  for (const bot of state.bots) {
    if (bot.progress >= TRACK_LENGTH) {
      bot.speed = approach(bot.speed, 0, CAR.brake * dt);
      continue;
    }
    bot.decisionIn -= dt;
    if (bot.decisionIn <= 0) {
      bot.decisionIn = 0.35 + (bot.id % 3) * 0.13;
      const hazard = state.obstacles.find(obstacle => obstacle.progress > bot.progress && obstacle.progress - bot.progress < 34 && Math.abs(obstacle.lateral - bot.targetLateral) < 1.7);
      if (hazard) {
        const lanes = [-3.8, -1.9, 0, 1.9, 3.8];
        bot.targetLateral = lanes[(lanes.indexOf(hazard.lateral) + 2 + bot.id) % lanes.length] ?? 0;
      } else if (Math.abs(state.progress - bot.progress) < 18 && Math.abs(state.lateral - bot.targetLateral) < 1.7) {
        bot.targetLateral = clamp(bot.targetLateral + (bot.id % 2 ? 2 : -2), -4.2, 4.2);
      }
    }
    const nextHazard = state.obstacles.some(obstacle => obstacle.progress > bot.progress && obstacle.progress - bot.progress < 16 && Math.abs(obstacle.lateral - bot.lateral) < 1.4);
    const desiredSpeed = nextHazard ? bot.pace * 0.58 : bot.pace;
    bot.speed = approach(bot.speed, desiredSpeed, (desiredSpeed > bot.speed ? 9 : 18) * dt);
    bot.lateral = approach(bot.lateral, bot.targetLateral, (2.2 + bot.id * 0.08) * dt);
    bot.progress += bot.speed * dt;
    for (const obstacle of state.obstacles) {
      if (Math.abs(obstacle.progress - bot.progress) < 2.5 && Math.abs(obstacle.lateral - bot.lateral) < 1.55) {
        bot.speed *= 0.55;
        bot.progress -= 1.5;
        bot.targetLateral = clamp(bot.targetLateral + (bot.id % 2 ? 2.5 : -2.5), -4.2, 4.2);
      }
    }
  }
}

function checkPlayerCollisions(state: RaceState) {
  for (const obstacle of state.obstacles) {
    if (obstacle.surprise && (!obstacle.revealed || obstacle.hit)) continue;
    if (state.collisionCooldown <= 0 && Math.abs(obstacle.progress - state.progress) < 2.7 && Math.abs(obstacle.lateral - state.lateral) < (obstacle.surprise ? 2.5 : 1.7)) {
      collide(state, 0.4);
      state.lateral += state.lateral <= obstacle.lateral ? -0.7 : 0.7;
      state.progress = Math.max(0, state.progress - (obstacle.surprise ? FENCE_KNOCKBACK_METERS : 1.5));
      if (obstacle.surprise) obstacle.hit = true;
    }
  }
  for (const bot of state.bots) {
    if (Math.abs(bot.progress - state.progress) < 3.5 && Math.abs(bot.lateral - state.lateral) < 1.85) {
      collide(state, 0.55);
      bot.speed *= 0.82;
      state.lateral += state.lateral <= bot.lateral ? -0.55 : 0.55;
      bot.targetLateral = clamp(bot.targetLateral + (bot.id % 2 ? 1.5 : -1.5), -4.2, 4.2);
    }
  }
}

function takePowerUps(state: RaceState) {
  for (const power of state.powerUps) {
    if (!power.taken && Math.abs(power.progress - state.progress) < 2.8 && Math.abs(power.lateral - state.lateral) < 1.6) {
      power.taken = true;
      if (power.kind === 'boost') state.boostTime = state.extreme ? 2 : BOOST_SECONDS;
      else state.magnetTime = state.extreme ? 1.1 : MAGNET_SECONDS;
      state.events.push(power.kind);
    }
  }
}

function takeHazards(state: RaceState) {
  for (const grenade of state.grenades) {
    if (grenade.taken || Math.abs(grenade.progress - state.progress) >= 3 || Math.abs(grenade.lateral - state.lateral) >= 1.5) continue;
    grenade.taken = true;
    state.explosionTime = EXPLOSION_SECONDS;
    state.speed = 0;
    state.boostTime = state.magnetTime = 0;
    if (!state.recoveryUnlocked) {
      state.recoveryUnlocked = true;
      state.recoveryClocks = Array.from({ length: RECOVERY_CLOCK_COUNT }, (_, index) => ({ progress: 75 + index * 100, lateral: 0, taken: false }));
    }
    state.events.push('explosion');
    return true;
  }
  for (const clock of state.recoveryClocks) {
    if (!clock.taken && Math.abs(clock.progress - state.progress) < 3 && Math.abs(clock.lateral - state.lateral) < 1.6) {
      clock.taken = true;
      state.timeLeft += RECOVERY_CLOCK_SECONDS;
      state.events.push('clock');
    }
  }
  return false;
}

function collectDiamonds(state: RaceState, dt: number) {
  for (const diamond of state.diamonds) {
    if (diamond.collected || diamond.missed) continue;
    const ahead = diamond.progress - state.progress;
    if (state.magnetTime > 0 && ahead < (state.extreme ? 22 : MAGNET.reachAhead) && ahead > -MAGNET.reachBehind) {
      // Pull the diamond toward the car so the attraction is visible.
      const dp = ahead, dl = diamond.lateral - state.lateral;
      const dist = Math.sqrt(dp * dp + dl * dl) || 1;
      const move = Math.min(dist, (MAGNET.pull + state.speed) * dt);
      diamond.progress -= dp / dist * move;
      diamond.lateral -= dl / dist * move;
    }
    if (!diamond.collected && Math.abs(diamond.progress - state.progress) < 3 && Math.abs(diamond.lateral - state.lateral) < (state.extreme ? 1.05 : 1.45)) {
      diamond.collected = true;
      state.collected += 1;
      state.events.push('diamond');
    }
  }
}

export const WALL_LIMIT = ROAD_HALF_WIDTH + 0.4;

/** Rubber side walls: hitting one throws the car back toward the road instead of letting it stick. */
export function bounceOffWalls(state: RaceState) {
  if (Math.abs(state.lateral) <= WALL_LIMIT) return false;
  const side = Math.sign(state.lateral);
  state.lateral = side * (WALL_LIMIT - 0.25);
  // Mirror the heading inward and hold it briefly so the steering cannot pin the car to the wall.
  state.heading = -side * Math.max(Math.abs(state.heading) * 0.8, 0.22);
  state.wallBounce = 0.45;
  state.speed *= 0.95;
  if (state.collisionCooldown <= 0) { state.events.push('collision'); state.collisionCooldown = 0.3; }
  return true;
}

export function stepRace(state: RaceState, input: RaceInput, delta: number) {
  state.events = [];
  if (state.phase !== 'running') return state.events;
  const dt = clamp(delta, 0, 0.05);
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.explosionTime > 0) {
    state.explosionTime = Math.max(0, state.explosionTime - dt);
    if (state.explosionTime <= 0) {
      state.progress = state.lateral = state.speed = state.heading = state.steer = 0;
      state.carGeneration += 1;
      state.collisionCooldown = 1;
    }
    if (state.timeLeft <= 0) { state.phase = 'lost'; state.events.push('lose'); }
    return state.events;
  }
  state.collisionCooldown = Math.max(0, state.collisionCooldown - dt);
  state.steer = approach(state.steer, clamp(input.steer, -1, 1), dt * 7);
  // The chase camera looks along +Z, so human-right steering follows negative track lateral.
  const targetHeading = -state.steer * CAR.maxHeading;
  state.wallBounce = Math.max(0, state.wallBounce - dt);
  if (state.wallBounce <= 0) state.heading = approach(state.heading, targetHeading, CAR.steeringRate * dt * CAR.maxHeading);

  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  state.speed += throttle * CAR.acceleration * dt;
  state.speed -= brake * CAR.brake * dt;
  state.speed -= CAR.drag * state.speed * dt;
  if (Math.abs(state.lateral) > ROAD_HALF_WIDTH) state.speed -= CAR.offRoadDrag * state.speed * dt;
  if (state.boostTime > 0) {
    state.boostTime = Math.max(0, state.boostTime - dt);
    state.speed += BOOST.acceleration * dt;
    state.speed = clamp(state.speed, 0, BOOST.topSpeed);
  } else {
    // After a boost the car eases back down instead of snapping to normal top speed.
    state.speed = state.speed > CAR.topSpeed ? Math.max(CAR.topSpeed, state.speed - 18 * dt) : clamp(state.speed, 0, CAR.topSpeed);
  }
  state.magnetTime = Math.max(0, state.magnetTime - dt);

  state.progress += cosSmall(state.heading) * state.speed * dt;
  state.lateral += sinSmall(state.heading) * state.speed * dt;
  bounceOffWalls(state);

  // A high-water mark survives every collision. Passed gems never return after a shove.
  state.furthestProgress = Math.max(state.furthestProgress, state.progress);
  for (const diamond of state.diamonds) {
    if (!diamond.collected && diamond.progress < state.furthestProgress - 3) diamond.missed = true;
  }
  for (const obstacle of state.obstacles) {
    if (obstacle.surprise && state.phase === 'running' && obstacle.progress - state.furthestProgress <= FENCE_REVEAL_METERS) obstacle.revealed = true;
  }

  if (state.mode !== 'versus') updateBots(state, dt);
  checkPlayerCollisions(state);
  if (takeHazards(state)) return state.events;
  takePowerUps(state);
  collectDiamonds(state, dt);

  if (state.progress >= TRACK_LENGTH) {
    state.progress = TRACK_LENGTH;
    state.phase = 'won';
    state.speed = 0;
    state.events.push('win');
  } else if (state.timeLeft <= 0) {
    state.phase = 'lost';
    state.speed = 0;
    state.events.push('lose');
  }
  return state.events;
}

export function normalizeRaceSettings(value: Partial<RaceSettings> | null | undefined): RaceSettings {
  return {
    controls: value?.controls === 'right' ? 'right' : 'left',
    steering: value?.steering === 'arrows' || value?.steering === 'tilt' ? value.steering : 'wheel',
    sensitivity: clamp(Number(value?.sensitivity) || 1, 0.55, 1.6),
    engineVolume: clamp(Number.isFinite(value?.engineVolume) ? Number(value?.engineVolume) : 0.45, 0, 1),
    effectsVolume: clamp(Number.isFinite(value?.effectsVolume) ? Number(value?.effectsVolume) : 0.65, 0, 1),
    quality: value?.quality === 'low' || value?.quality === 'high' ? value.quality : 'medium',
  };
}

export function mergeRaceInput(keys: ReadonlySet<string>, touch: RaceInput, sensitivity = 1): RaceInput {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const keyboardSteer = (right ? 1 : 0) - (left ? 1 : 0);
  return {
    throttle: Math.max(keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0, touch.throttle),
    brake: Math.max(keys.has('ArrowDown') || keys.has('KeyS') || keys.has('Space') ? 1 : 0, touch.brake),
    steer: clamp(Math.abs(touch.steer) > 0.01 ? touch.steer * sensitivity : keyboardSteer * sensitivity, -1, 1),
  };
}
