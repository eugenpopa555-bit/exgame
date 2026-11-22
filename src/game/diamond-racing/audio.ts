import type { RaceEvent } from './rules';

export interface RaceAudio {
  update: (speed: number, throttle: number) => void;
  event: (event: RaceEvent) => void;
  volumes: (engine: number, effects: number) => void;
  dispose: () => void;
}

/** Engine pitch is procedural; browsers create the mixer only after a player gesture. */
export function createRaceAudio(initialEngine = 0.45, initialEffects = 0.65): RaceAudio {
  const AudioContextClass = window.AudioContext;
  const context = new AudioContextClass();
  void context.resume();
  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();
  const engineBus = context.createGain();
  const effectsBus = context.createGain();
  master.gain.value = 0.75;
  limiter.threshold.value = -5;
  limiter.ratio.value = 8;
  engineBus.connect(master);
  effectsBus.connect(master);
  master.connect(limiter);
  limiter.connect(context.destination);

  const low = context.createOscillator();
  const high = context.createOscillator();
  const filter = context.createBiquadFilter();
  const engineGain = context.createGain();
  low.type = 'sawtooth';
  high.type = 'square';
  low.frequency.value = 48;
  high.frequency.value = 96;
  filter.type = 'lowpass';
  filter.frequency.value = 260;
  engineGain.gain.value = 0.035;
  low.connect(filter);
  high.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(engineBus);
  low.start();
  high.start();

  const volumes = (engine: number, effects: number) => {
    engineBus.gain.setTargetAtTime(engine, context.currentTime, 0.04);
    effectsBus.gain.setTargetAtTime(effects, context.currentTime, 0.04);
  };
  volumes(initialEngine, initialEffects);

  const tone = (frequency: number, duration: number, type: OscillatorType, volume: number, endFrequency = frequency) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), context.currentTime + duration);
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(effectsBus);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  };

  return {
    update(speed, throttle) {
      if (context.state === 'suspended') return;
      const rpm = 48 + speed * 3.4 + throttle * 16;
      low.frequency.setTargetAtTime(rpm, context.currentTime, 0.045);
      high.frequency.setTargetAtTime(rpm * 2.02, context.currentTime, 0.045);
      filter.frequency.setTargetAtTime(230 + speed * 22, context.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.022 + Math.min(speed / 1800, 0.025) + throttle * 0.012, context.currentTime, 0.05);
    },
    event(event) {
      if (context.state !== 'running') return;
      if (event === 'diamond') {
        tone(720, 0.16, 'sine', 0.12, 1320);
      } else if (event === 'collision') {
        tone(115, 0.28, 'sawtooth', 0.18, 38);
      } else if (event === 'explosion') {
        tone(95, .85, 'sawtooth', .28, 22);
        tone(58, .7, 'triangle', .22, 20);
      } else if (event === 'clock') {
        tone(880, .25, 'sine', .12, 1760);
      } else if (event === 'win') {
        tone(440, 0.55, 'triangle', 0.13, 880);
        window.setTimeout(() => tone(660, 0.45, 'triangle', 0.1, 990), 130);
      } else if (event === 'boost') {
        tone(220, 0.5, 'sawtooth', 0.14, 1400);
      } else if (event === 'magnet') {
        tone(520, 0.35, 'square', 0.08, 260);
        window.setTimeout(() => tone(260, 0.3, 'square', 0.07, 520), 120);
      } else if (event === 'lose') {
        tone(190, 0.6, 'triangle', 0.12, 75);
      }
    },
    volumes,
    dispose() {
      low.stop();
      high.stop();
      void context.close();
    },
  };
}
