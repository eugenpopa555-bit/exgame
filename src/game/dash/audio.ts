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

export type DashSound = 'gem' | 'heart' | 'jump' | 'crash' | 'lane' | 'point' | 'over' | 'win';
export function dashSound(kind: DashSound) {
  if (kind === 'gem') { tone(1180, 1580, 0.07, 'sine', 0.07); tone(1760, 2100, 0.08, 'sine', 0.04, 0.05); }
  else if (kind === 'heart') [660, 880, 1320].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.08, i * 0.07));
  else if (kind === 'jump') tone(320, 760, 0.16, 'triangle', 0.08);
  else if (kind === 'crash') { tone(220, 50, 0.3, 'sawtooth', 0.09); tone(140, 40, 0.35, 'square', 0.06, 0.02); }
  else if (kind === 'lane') tone(520, 380, 0.06, 'sine', 0.035);
  else if (kind === 'point') { tone(880, 880, 0.07, 'square', 0.04); tone(1320, 1320, 0.12, 'square', 0.04, 0.08); }
  else if (kind === 'over') [440, 370, 294, 220].forEach((f, i) => tone(f, f * 0.94, 0.24, 'triangle', 0.09, i * 0.16));
  else [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.09, i * 0.11));
}
export function closeDashSound() { void audio?.close().catch(() => undefined); audio = null; }
