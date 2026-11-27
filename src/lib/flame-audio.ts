export type FlameCue = 'hello' | 'diamond' | 'curious' | 'dance' | 'cheer' | 'peek';

export interface FlameAudio {
  /** Starts the fire bed; safe to call repeatedly. */
  start: () => void;
  /** Fades the fire bed out and cancels pending cue sounds. */
  stop: () => void;
  cue: (cue: FlameCue) => void;
  dispose: () => void;
}

const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;

/** Procedural flame sounds; decoration only, scoped to the flame page and silent everywhere else. */
export function createFlameAudio(): FlameAudio | null {
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return null;
  const context = new AudioContextClass();
  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();
  const cues = context.createGain();
  master.gain.value = 0;
  limiter.threshold.value = -8;
  limiter.ratio.value = 6;
  cues.gain.value = 0.9;
  cues.connect(master);
  master.connect(limiter);
  limiter.connect(context.destination);

  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

  // Fire bed: filtered noise whose level flickers slowly.
  const bed = context.createBufferSource();
  const bedFilter = context.createBiquadFilter();
  const bedGain = context.createGain();
  const flicker = context.createOscillator();
  const flickerDepth = context.createGain();
  bed.buffer = noise;
  bed.loop = true;
  bedFilter.type = 'bandpass';
  bedFilter.frequency.value = 420;
  bedFilter.Q.value = 0.5;
  bedGain.gain.value = 0.11;
  flicker.frequency.value = 0.7;
  flickerDepth.gain.value = 0.04;
  flicker.connect(flickerDepth);
  flickerDepth.connect(bedGain.gain);
  bed.connect(bedFilter);
  bedFilter.connect(bedGain);
  bedGain.connect(master);
  bed.start();
  flicker.start();

  let running = false;
  let disposed = false;
  let crackleTimer: number | undefined;
  let live: AudioScheduledSourceNode[] = [];

  const track = (node: AudioScheduledSourceNode) => {
    live.push(node);
    node.onended = () => { live = live.filter(item => item !== node); };
  };
  const tone = (at: number, from: number, to: number, length: number, level: number, type: OscillatorType = 'sine') => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + Math.min(0.03, length / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain);
    gain.connect(cues);
    oscillator.start(at);
    oscillator.stop(at + length + 0.02);
    track(oscillator);
  };
  const burst = (at: number, length: number, level: number, from: number, to: number, q = 0.8) => {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + length * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(cues);
    source.start(at, Math.random() * 1.5);
    source.stop(at + length + 0.02);
    track(source);
  };
  const whoosh = (at: number, rising = true) => burst(at, 0.45, 0.22, rising ? 300 : 2200, rising ? 2200 : 300);
  const step = (at: number) => { tone(at, 190, 70, 0.14, 0.3); burst(at, 0.08, 0.1, 900, 400); };
  const sparkle = (at: number, count: number) => {
    const notes = [1568, 2093, 2637, 3136, 2349, 3520];
    for (let i = 0; i < count; i += 1) tone(at + i * 0.11, notes[i % notes.length] ?? 2093, notes[i % notes.length] ?? 2093, 0.5, 0.11, 'triangle');
  };
  const crackle = () => {
    if (!running) return;
    const at = context.currentTime;
    const pops = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i += 1) burst(at + Math.random() * 0.25, 0.03 + Math.random() * 0.04, 0.12 + Math.random() * 0.14, 2500 + Math.random() * 3000, 1200, 2);
    crackleTimer = window.setTimeout(crackle, 180 + Math.random() * 650);
  };

  const unlock = () => {
    if (disposed || !running) return;
    void context.resume().catch(() => undefined);
    if (context.state === 'running') removeUnlock();
  };
  const removeUnlock = () => UNLOCK_EVENTS.forEach(name => window.removeEventListener(name, unlock, true));
  const onState = () => { if (context.state === 'running') removeUnlock(); };
  context.addEventListener('statechange', onState);

  const silence = () => {
    window.clearTimeout(crackleTimer);
    live.forEach(node => { try { node.stop(); } catch { /* already ended */ } });
    live = [];
  };

  return {
    start() {
      if (disposed || running) return;
      running = true;
      // Browsers hold sound until the first touch; the tap or swipe that opens the flame page counts.
      UNLOCK_EVENTS.forEach(name => window.addEventListener(name, unlock, { capture: true, passive: true }));
      void context.resume().catch(() => undefined);
      const at = context.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(0.8, at + 0.4);
      crackle();
    },
    stop() {
      if (disposed || !running) return;
      running = false;
      removeUnlock();
      silence();
      const at = context.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(0, at + 0.15);
      window.setTimeout(() => { if (!running && !disposed) void context.suspend().catch(() => undefined); }, 220);
    },
    cue(name) {
      if (disposed || !running || context.state !== 'running') return;
      const at = context.currentTime + 0.05;
      if (name === 'hello') {
        whoosh(at);
        tone(at + 0.25, 520, 780, 0.16, 0.2, 'triangle');
        tone(at + 0.45, 780, 1040, 0.22, 0.2, 'triangle');
        whoosh(at + 1.1, false);
        whoosh(at + 1.7);
      } else if (name === 'diamond') {
        tone(at, 320, 900, 0.35, 0.14);
        sparkle(at + 0.4, 6);
        sparkle(at + 2.6, 4);
        sparkle(at + 5.2, 5);
      } else if (name === 'curious') {
        whoosh(at, false);
        tone(at + 0.3, 380, 620, 0.32, 0.18);
        tone(at + 1.6, 620, 440, 0.26, 0.14);
      } else if (name === 'dance') {
        for (let i = 0; i < 8; i += 1) {
          step(at + i * 0.42);
          tone(at + i * 0.42 + 0.21, i % 2 ? 660 : 880, i % 2 ? 880 : 660, 0.12, 0.1, 'square');
        }
        whoosh(at + 3.5);
      } else if (name === 'cheer') {
        whoosh(at);
        [523, 659, 784, 1047].forEach((note, i) => tone(at + 0.3 + i * 0.12, note, note, 0.4, 0.16, 'triangle'));
        step(at + 1.2);
        step(at + 1.6);
        whoosh(at + 2.2);
      } else {
        tone(at, 260, 1100, 0.3, 0.16);
        tone(at + 0.34, 1300, 1300, 0.08, 0.2, 'triangle');
        whoosh(at + 1.2, false);
        tone(at + 2.2, 900, 300, 0.28, 0.12);
      }
    },
    dispose() {
      if (disposed) return;
      running = false;
      disposed = true;
      removeUnlock();
      silence();
      context.removeEventListener('statechange', onState);
      void context.close().catch(() => undefined);
    },
  };
}
