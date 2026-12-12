import { clamp, createRaceState, finishPrize, seedCourse, startRace, stepRace, type RaceInput, type RacePhase } from './rules';

/**
 * A solo DIAMOND race is recorded as one whole number per drawn frame and replayed on the server
 * from the seed it issued, so the diamonds a player is paid are never a number sent by the browser.
 * The browser steps the race with exactly the rounded values stored in the frame.
 */
export const RACE_DT_UNITS = 10000; // one unit = 0.1 ms
export const RACE_MAX_DT = 500; // 0.05 s, the largest step the rules accept
export const RACE_MAX_FRAMES = 24000;
const STEER = 256;
const BRAKE = 32768;
const TIME = 4194304;

const level = (value: number, min: number) => Number.isFinite(value) ? Math.round(clamp(value, min, 1) * 100) : 0;

export function packRaceFrame(delta: number, input: RaceInput) {
  const time = Number.isFinite(delta) ? Math.round(clamp(delta, 0, RACE_MAX_DT / RACE_DT_UNITS) * RACE_DT_UNITS) : 0;
  return time * TIME + level(input.throttle, 0) * BRAKE + level(input.brake, 0) * STEER + level(input.steer, -1) + 100;
}

export function readRaceFrame(frame: number) {
  const time = Math.floor(frame / TIME);
  const throttle = Math.floor(frame / BRAKE) % 128;
  const brake = Math.floor(frame / STEER) % 128;
  const steer = frame % STEER;
  return { time, dt: time / RACE_DT_UNITS, input: { throttle: throttle / 100, brake: brake / 100, steer: (steer - 100) / 100 } satisfies RaceInput, valid: Number.isInteger(frame) && time >= 1 && time <= RACE_MAX_DT && throttle <= 100 && brake <= 100 && steer <= 200 };
}

export function validRaceFrames(frames: readonly number[]) {
  return frames.length <= RACE_MAX_FRAMES && frames.every(frame => readRaceFrame(frame).valid);
}

export type RaceReplay = { phase: RacePhase; collected: number; prize: number; ms: number };

export function replayRace(seed: number, frames: readonly number[], rulesVersion = 0): RaceReplay {
  const state = createRaceState('diamond');
  seedCourse(state, seed, rulesVersion);
  startRace(state);
  let units = 0;
  for (const frame of frames) {
    if (state.phase !== 'running') break;
    const step = readRaceFrame(frame);
    stepRace(state, step.input, step.dt);
    units += step.time;
  }
  return { phase: state.phase, collected: state.collected, prize: finishPrize(state), ms: Math.ceil(units / 10) };
}
