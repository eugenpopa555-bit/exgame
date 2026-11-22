import type { SongStyle } from './songs';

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

/** Plays a track note: acoustic piano for classical, or synth lead + 808 sub-bass + beat for modern tracks. */
export function playTrackNote(
  midi: number,
  style: SongStyle,
  stepIndex: number,
  bassMidi?: number,
  muted = false
): void {
  if (muted) return;
  if (style === 'classical') {
    playPianoNote(midi, false);
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Bright modern synth/piano lead
  playPianoNote(midi, false);

  // Punchy 808 / sub-bass layer
  const subFreq = midiToFreq(bassMidi ?? Math.max(33, midi - 24));
  const bassOsc = ctx.createOscillator();
  const bassGain = ctx.createGain();
  bassOsc.type = style === 'phonk' ? 'triangle' : 'sine';
  bassOsc.frequency.setValueAtTime(subFreq * 1.15, now);
  bassOsc.frequency.exponentialRampToValueAtTime(subFreq, now + 0.04);
  bassGain.gain.setValueAtTime(0.001, now);
  bassGain.gain.linearRampToValueAtTime(style === 'phonk' ? 0.42 : 0.36, now + 0.01);
  bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
  bassOsc.connect(bassGain);
  bassGain.connect(ctx.destination);
  bassOsc.start(now);
  bassOsc.stop(now + 0.44);

  // Beat pulse: kick on even steps, crisp hi-hat on odd steps
  if (stepIndex % 2 === 0) {
    const kickOsc = ctx.createOscillator();
    const kickGain = ctx.createGain();
    kickOsc.type = 'sine';
    kickOsc.frequency.setValueAtTime(145, now);
    kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    kickGain.gain.setValueAtTime(0.38, now);
    kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    kickOsc.connect(kickGain);
    kickGain.connect(ctx.destination);
    kickOsc.start(now);
    kickOsc.stop(now + 0.15);
  } else {
    const hatLen = Math.ceil(ctx.sampleRate * 0.045);
    const hatBuf = ctx.createBuffer(1, hatLen, ctx.sampleRate);
    const data = hatBuf.getChannelData(0);
    for (let i = 0; i < hatLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));
    }
    const hatSrc = ctx.createBufferSource();
    hatSrc.buffer = hatBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const hatGain = ctx.createGain();
    hatGain.gain.value = 0.11;
    hatSrc.connect(hp);
    hp.connect(hatGain);
    hatGain.connect(ctx.destination);
    hatSrc.onended = () => { hatSrc.disconnect(); hp.disconnect(); hatGain.disconnect(); };
    hatSrc.start(now);
  }
}

/** Crisp tone for 3 · 2 · 1 countdown steps. */
export function playCountdownTick(step: number, muted = false): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(step === 1 ? 880 : 620, now);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.22, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.2);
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

/** A short crowd of staggered handclaps; shares the gesture-unlocked piano context. */
export function playApplause(muted = false): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime;
  for (let i = 0; i < 72; i++) {
    const duration = 0.065 + Math.random() * 0.055;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let j = 0; j < samples.length; j++) {
      samples[j] = (Math.random() * 2 - 1) * Math.exp(-j / (ctx.sampleRate * 0.018));
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + Math.random() * 1700;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    const offset = i / 36 + Math.random() * 0.05;
    gain.gain.value = (0.16 + Math.random() * 0.1) * Math.min(1, (2.2 - offset) / 0.45);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(start + offset);
  }
}