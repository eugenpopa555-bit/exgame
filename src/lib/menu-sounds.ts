/** Original procedural sounds for the Home menu: quiet, short, and only on the player's own gestures. */
const KEY = 'exg-menu-sounds';
export const MENU_SOUNDS_EVENT = 'exg-menu-sounds';

export function menuSoundsEnabled(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setMenuSounds(on: boolean): void {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* applies to this visit */ }
  if (!on) suspendMenuSounds();
  window.dispatchEvent(new Event(MENU_SOUNDS_EVENT));
}

let context: AudioContext | null = null;
let output: GainNode | null = null;
let noise: AudioBuffer | null = null;
let lastTick = 0;

function audio(): { c: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined' || !menuSoundsEnabled() || !window.AudioContext) return null;
  if (!context) {
    context = new window.AudioContext({ latencyHint: 'interactive' });
    output = context.createGain();
    output.gain.value = 0.16;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    output.connect(limiter);
    limiter.connect(context.destination);
    noise = context.createBuffer(1, Math.floor(context.sampleRate * 0.5), context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state === 'suspended') void context.resume();
  return { c: context, out: output! };
}

function tone(from: number, to: number, seconds: number, type: OscillatorType, level: number, delay = 0) {
  const a = audio(); if (!a) return;
  const t = a.c.currentTime + delay;
  const osc = a.c.createOscillator(), gain = a.c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + seconds);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain); gain.connect(a.out);
  osc.start(t); osc.stop(t + seconds + 0.02);
}

function sweep(from: number, to: number, seconds: number, level: number, delay = 0) {
  const a = audio(); if (!a || !noise) return;
  const t = a.c.currentTime + delay;
  const src = a.c.createBufferSource(), band = a.c.createBiquadFilter(), gain = a.c.createGain();
  src.buffer = noise; band.type = 'bandpass'; band.Q.value = 1.4;
  band.frequency.setValueAtTime(from, t);
  band.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + seconds * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(band); band.connect(gain); gain.connect(a.out);
  src.start(t); src.stop(t + seconds + 0.02);
}

export const menuSounds = {
  open() { sweep(320, 3600, 0.34, 0.9); tone(220, 660, 0.3, 'sine', 0.25); },
  close() { sweep(2800, 300, 0.26, 0.6); tone(620, 240, 0.24, 'sine', 0.22); },
  /** Digital ratchet while the player turns the ring; pitch follows finger speed. */
  ratchet(speed: number) {
    const now = performance.now();
    if (now - lastTick < 30) return;
    lastTick = now;
    const pitch = 900 + Math.min(1, Math.abs(speed) / 6) * 1500;
    tone(pitch, pitch * 0.7, 0.028, 'square', 0.1);
  },
  /** An icon passes through the centre. */
  click() { tone(1750, 1150, 0.05, 'triangle', 0.5); tone(3400, 2600, 0.03, 'sine', 0.18); },
  select() { tone(660, 990, 0.09, 'triangle', 0.5); tone(990, 1480, 0.14, 'sine', 0.4, 0.07); },
};

/** Stop spending battery once the menu is closed or Home is left. */
export function suspendMenuSounds(): void {
  if (context && context.state === 'running') void context.suspend();
}

/** Original sounds of the daily ticket cube and the ticket exchange; they follow the same on/off switch and play only after the player's own tap. */
export const cubeSounds = {
  /** A blow on the ice: a dull knock, a sharp crack and a few splinters; each blow sounds heavier. */
  hit(count: number) {
    tone(170 - count * 18, 46, 0.2, 'sine', 0.75 + count * 0.08);
    sweep(5200, 1500, 0.09, 1);
    sweep(7800, 3000, 0.16, 0.5, 0.02);
    for (let i = 0; i < 2 + count; i++) { const f = 2600 + Math.random() * 3600; tone(f, f * 0.82, 0.05, 'triangle', 0.16, 0.03 + i * 0.035 + Math.random() * 0.02); }
  },
  /** The ice gives way: a deep break, then a rain of glassy pieces. */
  shatter() {
    tone(150, 36, 0.5, 'sine', 0.9); sweep(6400, 700, 0.55, 1); sweep(9000, 2400, 0.8, 0.5, 0.08);
    for (let i = 0; i < 16; i++) { const f = 2100 + Math.random() * 5200; tone(f, f * 0.9, 0.07 + Math.random() * 0.08, 'triangle', 0.2, 0.05 + i * 0.045 + Math.random() * 0.03); }
  },
  /** One crystal ticket lands; each next one rings a little higher. */
  ticket(index: number) {
    const pitch = 1047 * Math.pow(1.122, index);
    tone(pitch, pitch * 1.01, 0.26, 'sine', 0.5); tone(pitch * 2, pitch * 2.02, 0.2, 'triangle', 0.22, 0.02); tone(pitch * 3, pitch * 2.9, 0.12, 'sine', 0.1, 0.03);
  },
  /** A short fanfare for more than one ticket. */
  win(count: number) { [784, 988, 1175, 1568, 1976].slice(0, Math.max(2, count)).forEach((f, i) => tone(f, f, 0.24, 'triangle', 0.34, i * 0.09)); },
  /** Tickets turn into diamonds. */
  exchange() { [1319, 1568, 2093, 2637].forEach((f, i) => { tone(f, f * 1.01, 0.2, 'sine', 0.4, i * 0.07); tone(f * 2, f * 2, 0.1, 'triangle', 0.14, i * 0.07 + 0.01); }); sweep(2400, 6400, 0.4, 0.4, 0.1); },
  tap() { tone(820, 1240, 0.07, 'triangle', 0.4); },
};

/** Original sounds of the daily reaction training; same on/off switch as the menu. */
export const reactSounds = {
  /** The screen goes dark. */
  dark() { sweep(1800, 180, 0.6, 0.7); tone(110, 46, 0.6, 'sine', 0.5); },
  title() { tone(98, 49, 0.7, 'sine', 0.8); sweep(300, 5200, 0.5, 0.6); tone(392, 392, 0.35, 'triangle', 0.3, 0.1); tone(587, 587, 0.45, 'triangle', 0.3, 0.22); },
  appear() { tone(1500, 2200, 0.05, 'sine', 0.22); },
  /** A caught coin rings higher the faster it was caught. */
  grab(ms: number) { const pitch = 1175 + Math.max(0, 700 - ms); tone(pitch, pitch * 1.5, 0.12, 'triangle', 0.5); tone(pitch * 2, pitch * 2.02, 0.16, 'sine', 0.22, 0.03); },
  miss() { tone(240, 120, 0.22, 'sawtooth', 0.22); },
  /** Two eyes open in the dark and catch fire. */
  eyes() { tone(62, 48, 1.6, 'sawtooth', 0.26); tone(93, 70, 1.4, 'sine', 0.5, 0.1); sweep(400, 3200, 0.5, 0.5, 0.35); tone(1480, 740, 0.5, 'sine', 0.16, 0.4); },
  /** A coin drops through the neck and lands on glass or on other coins. */
  clink(index: number) { const f = 2100 + (index % 4) * 190; tone(f, f * 0.98, 0.16, 'sine', 0.42); tone(f * 1.52, f * 1.5, 0.22, 'triangle', 0.2, 0.012); tone(f * 0.5, f * 0.46, 0.07, 'square', 0.1, 0.05); sweep(5200, 2600, 0.06, 0.25, 0.05); },
  result(good: boolean) { (good ? [784, 988, 1175, 1568] : [523, 494, 440]).forEach((f, i) => tone(f, f, 0.26, 'triangle', 0.34, i * 0.1)); },
};

/** The coin bank page: coins rattle when the bank is shaken, an empty bank only knocks. */
export const bankSounds = {
  open() { [0, 1, 2].forEach((i) => reactSounds.clink(i)); },
  rattle(count: number) { for (let i = 0; i < Math.max(1, count); i += 1) { const f = 1900 + ((i * 7) % 5) * 210; tone(f, f * 0.97, 0.14, 'sine', 0.3, i * 0.055); tone(f * 1.5, f * 1.5, 0.18, 'triangle', 0.14, i * 0.055 + 0.01); } },
  empty() { tone(260, 150, 0.16, 'sine', 0.5); tone(700, 520, 0.08, 'triangle', 0.16, 0.01); },
  /** A stake is chosen at draughts. */
  pick() { tone(1650, 1980, 0.08, 'triangle', 0.35); },
};

/** Daily missions: a card slides in, its bar charges and empties, and the claimed coins ring into the bank. */
export const missionSounds = {
  card(index: number) { const f = 520 + (index % 4) * 90; sweep(700, 4200, 0.28, 0.45); tone(f, f * 1.5, 0.2, 'triangle', 0.36, 0.05); tone(f / 2, f / 2.2, 0.3, 'sine', 0.4, 0.02); },
  charge() { tone(220, 1320, 1.2, 'sawtooth', 0.12); tone(440, 2640, 1.2, 'sine', 0.16); sweep(900, 6200, 1.2, 0.28); },
  drain() { tone(1320, 240, 0.6, 'sine', 0.18); sweep(5200, 700, 0.6, 0.22); },
  ready() { [988, 1319, 1568].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.3, i * 0.08)); },
  locked() { tone(210, 150, 0.16, 'square', 0.14); },
  claim() { [784, 988, 1175, 1568, 1976].forEach((f, i) => { tone(f, f * 1.01, 0.24, 'triangle', 0.36, i * 0.07); tone(f * 2, f * 2, 0.12, 'sine', 0.12, i * 0.07 + 0.01); }); sweep(1800, 7200, 0.5, 0.4, 0.12); },
};

/** The daily entry reel: a press, one tick per passing symbol that slows with the reel, the stop and the outcome. Same on/off switch as the menu. */
export const spinSounds = {
  /** Played inside the tap itself, which is also what lets the phone start sound for the ticks that follow. */
  press() { tone(520, 980, 0.1, 'triangle', 0.5); sweep(500, 4200, 0.3, 0.6, 0.02); },
  /** All ticks are scheduled once, ahead of time, so nothing runs while the reel is moving. */
  reel(times: readonly number[], ms: number) {
    const last = Math.max(1, times.length - 1);
    times.forEach((at, i) => { const pitch = 1900 - (i / last) * 800; tone(pitch, pitch * 0.72, 0.035, 'square', 0.16, at / 1000); tone(pitch * 2, pitch * 1.6, 0.02, 'sine', 0.1, at / 1000); });
    tone(190, 70, 0.22, 'sine', 0.7, ms / 1000); tone(1320, 1320, 0.12, 'triangle', 0.3, ms / 1000);
  },
  win(diamonds: number) {
    const notes = diamonds >= 10 ? [784, 988, 1175, 1568, 1976, 2349] : diamonds >= 5 ? [784, 988, 1175, 1568] : [988, 1319, 1568];
    notes.forEach((f, i) => { tone(f, f * 1.01, 0.26, 'triangle', 0.36, i * 0.08); tone(f * 2, f * 2, 0.14, 'sine', 0.14, i * 0.08 + 0.01); });
    sweep(2200, 7600, 0.5, 0.4, 0.1);
  },
  none() { [392, 330, 262].forEach((f, i) => tone(f, f * 0.94, 0.3, 'triangle', 0.32, i * 0.16)); },
  box() { tone(140, 52, 0.4, 'sine', 0.8); [659, 880, 1109].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.3, 0.12 + i * 0.09)); },
  boxOpen() {
    tone(160, 40, 0.5, 'sine', 0.9); sweep(5200, 600, 0.5, 0.9); sweep(900, 6400, 0.9, 0.35, 0.25);
    for (let i = 0; i < 10; i += 1) { const f = 1400 + Math.random() * 3200; tone(f, f * 0.85, 0.08, 'triangle', 0.18, 0.04 + i * 0.05); }
  },
  card() { [1047, 1319, 1568, 2093].forEach((f, i) => { tone(f, f * 1.01, 0.3, 'sine', 0.36, i * 0.09); tone(f * 2, f * 2, 0.16, 'triangle', 0.12, i * 0.09 + 0.01); }); },
};
