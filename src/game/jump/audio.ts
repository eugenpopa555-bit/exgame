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

export type JumpSound = 'bounce' | 'spring' | 'second' | 'stomp' | 'crumble' | 'point' | 'fall' | 'soak' | 'win';
export function jumpSound(kind: JumpSound) {
  if (kind === 'bounce') tone(300, 620, 0.1, 'sine', 0.08);
  else if (kind === 'spring') { tone(260, 1200, 0.22, 'square', 0.05); tone(520, 1500, 0.2, 'sine', 0.05, 0.03); }
  else if (kind === 'second') { tone(520, 1040, 0.13, 'triangle', 0.09); tone(780, 1400, 0.1, 'sine', 0.05, 0.05); }
  else if (kind === 'stomp') { tone(700, 180, 0.14, 'square', 0.06); tone(1100, 1500, 0.1, 'sine', 0.05, 0.06); }
  else if (kind === 'crumble') tone(180, 60, 0.18, 'sawtooth', 0.06);
  else if (kind === 'point') { tone(880, 880, 0.07, 'square', 0.04); tone(1320, 1320, 0.12, 'square', 0.04, 0.08); }
  else if (kind === 'fall') tone(520, 70, 0.6, 'sine', 0.1);
  else if (kind === 'soak') { tone(900, 90, 0.4, 'sawtooth', 0.05); tone(200, 50, 0.5, 'square', 0.05, 0.05); }
  else [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.09, i * 0.11));
}
export function closeJumpSound() { void audio?.close().catch(() => undefined); audio = null; }
