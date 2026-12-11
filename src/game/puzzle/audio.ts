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

export type PuzzleSound = 'pick' | 'move' | 'lock' | 'turn' | 'done' | 'tick' | 'over' | 'win';
export function puzzleSound(kind: PuzzleSound) {
  if (kind === 'pick') tone(700, 900, 0.05, 'sine', 0.05);
  else if (kind === 'move') tone(420, 300, 0.08, 'triangle', 0.06);
  else if (kind === 'turn') tone(500, 800, 0.09, 'triangle', 0.05);
  else if (kind === 'lock') { tone(880, 1320, 0.08, 'sine', 0.07); tone(1760, 1980, 0.1, 'sine', 0.04, 0.06); }
  else if (kind === 'done') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.08, i * 0.08));
  else if (kind === 'tick') tone(1000, 1000, 0.04, 'square', 0.03);
  else if (kind === 'over') [440, 370, 294, 220].forEach((f, i) => tone(f, f * 0.94, 0.24, 'triangle', 0.09, i * 0.16));
  else [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.09, i * 0.11));
}
export function closePuzzleSound() { void audio?.close().catch(() => undefined); audio = null; }
