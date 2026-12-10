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

export type RunnerSound = 'jump' | 'point' | 'crash' | 'win';
export function runnerSound(kind: RunnerSound) {
  if (kind === 'jump') tone(420, 760, 0.11, 'square', 0.05);
  else if (kind === 'point') { tone(880, 880, 0.07, 'square', 0.05); tone(1320, 1320, 0.12, 'square', 0.05, 0.08); }
  else if (kind === 'crash') { tone(220, 50, 0.35, 'sawtooth', 0.09); tone(110, 40, 0.4, 'square', 0.06, 0.03); }
  else [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.09, i * 0.11));
}
export function closeRunnerSound() { void audio?.close().catch(() => undefined); audio = null; }
