let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Synthesizes a bright acoustic piano note with hammer attack and harmonic decay. */
export function playPianoNote(midi: number, muted = false): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const freq = midiToFreq(midi);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.32, now + 0.007);
  master.gain.exponentialRampToValueAtTime(0.11, now + 0.14);
  master.gain.exponentialRampToValueAtTime(0.0008, now + 0.78);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(freq * 6, 7500), now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.6, 520), now + 0.45);

  master.connect(filter);
  filter.connect(ctx.destination);

  const partials: Array<[number, OscillatorType, number]> = [
    [1, 'triangle', 0.72],
    [2, 'sine', 0.28],
    [3, 'sine', 0.1],
  ];
  for (const [mult, type, gainVal] of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * mult, now);
    g.gain.setValueAtTime(gainVal, now);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.8);
  }
}

export function playWrongNote(muted = false): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const freq of [138, 146]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }
}

export function playCrownFanfare(muted = false): void {
  if (muted) return;
  const notes = [72, 76, 79, 84];
  notes.forEach((n, i) => {
    window.setTimeout(() => playPianoNote(n, false), i * 85);
  });
}