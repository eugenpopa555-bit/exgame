let audio: AudioContext | null = null;

function tone(freq: number, to: number, seconds: number, type: OscillatorType, volume: number, delay = 0) {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const start = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start(start); osc.stop(start + seconds + 0.02);
  } catch { /* sound is optional */ }
}

export type SwingSound = 'gem' | 'heart' | 'hook' | 'release' | 'crash' | 'fall' | 'fury' | 'calm' | 'smash' | 'break' | 'point' | 'over' | 'win';
export function swingSound(kind: SwingSound) {
  if (kind === 'gem') { tone(1180, 1580, 0.07, 'sine', 0.07); tone(1760, 2100, 0.08, 'sine', 0.04, 0.05); }
  else if (kind === 'heart') [660, 880, 1320].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.08, i * 0.07));
  else if (kind === 'hook') { tone(520, 1400, 0.09, 'sine', 0.06); tone(1400, 900, 0.1, 'triangle', 0.04, 0.07); }
  else if (kind === 'release') tone(700, 240, 0.16, 'sine', 0.045);
  else if (kind === 'crash') { tone(220, 50, 0.3, 'sawtooth', 0.09); tone(140, 40, 0.35, 'square', 0.06, 0.02); }
  else if (kind === 'fall') { tone(600, 60, 0.5, 'sawtooth', 0.08); tone(90, 40, 0.4, 'square', 0.06, 0.3); }
  else if (kind === 'fury') { tone(110, 880, 0.55, 'sawtooth', 0.09); [440, 554, 659, 880].forEach((f, i) => tone(f, f * 1.02, 0.2, 'square', 0.05, 0.25 + i * 0.08)); }
  else if (kind === 'calm') tone(880, 220, 0.4, 'triangle', 0.06);
  else if (kind === 'smash') { tone(300, 80, 0.14, 'square', 0.08); tone(1500, 500, 0.12, 'sawtooth', 0.04); }
  else if (kind === 'break') { tone(1600, 300, 0.2, 'square', 0.05); tone(900, 200, 0.22, 'sawtooth', 0.04, 0.04); }
  else if (kind === 'point') { tone(880, 880, 0.07, 'square', 0.04); tone(1320, 1320, 0.12, 'square', 0.04, 0.08); }
  else if (kind === 'over') [440, 370, 294, 220].forEach((f, i) => tone(f, f * 0.94, 0.24, 'triangle', 0.09, i * 0.16));
  else [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.09, i * 0.11));
}
export function closeSwingSound() { void audio?.close().catch(() => undefined); audio = null; }
