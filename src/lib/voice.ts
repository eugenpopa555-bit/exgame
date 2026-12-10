/** Voice message rules shared by the recorder, the bubble and tests. The database repeats the limits. */
export const VOICE_MAX_MS = 180_000;
export const VOICE_MIN_MS = 700;
export const VOICE_BARS = 40;

export type VoiceType = { probe: string; mime: "audio/mp4" | "audio/webm"; ext: "m4a" | "weba" };
// AAC in MP4 plays on every phone, so it wins whenever the recorder offers it.
const TYPES: VoiceType[] = [
  { probe: "audio/mp4;codecs=mp4a.40.2", mime: "audio/mp4", ext: "m4a" },
  { probe: "audio/webm;codecs=opus", mime: "audio/webm", ext: "weba" },
  { probe: "audio/mp4", mime: "audio/mp4", ext: "m4a" },
  { probe: "audio/webm", mime: "audio/webm", ext: "weba" },
];

export function voiceType(supports: (type: string) => boolean): VoiceType | null {
  return TYPES.find((t) => supports(t.probe)) ?? null;
}

export function isChatVoice(path: string | null | undefined) {
  return !!path && /\.(m4a|weba)$/i.test(path);
}

function resample(values: number[], count: number) {
  const n = values.length;
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * n) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * n) / count));
    return Math.max(...values.slice(from, to));
  });
}

/** Loudness samples (0..1) become one hex digit per bar, scaled to the loudest moment; silence stays flat. */
export function voiceWave(levels: number[], bars = VOICE_BARS): string {
  const clean = levels.filter((v) => Number.isFinite(v)).map((v) => Math.min(1, Math.max(0, v)));
  const top = Math.max(0, ...clean);
  if (!clean.length || top < 0.02) return "1".repeat(bars);
  return resample(clean, bars).map((v) => Math.min(15, Math.max(1, Math.round(Math.sqrt(v / top) * 15))).toString(16)).join("");
}

/** Bar heights (0..1) for a saved wave; a missing or damaged wave draws a flat line. */
export function waveBars(wave: string | null | undefined, count = VOICE_BARS): number[] {
  const ok = !!wave && /^[0-9a-f]{8,64}$/.test(wave);
  const values = ok ? [...wave!].map((c) => parseInt(c, 16) / 15) : Array<number>(VOICE_BARS).fill(1 / 15);
  return resample(values, Math.max(1, count));
}

/** Short recordings draw a short wave, long ones the full width. */
export function waveCount(ms: number | null | undefined) {
  return Math.round(14 + (VOICE_BARS - 14) * Math.min(1, Math.max(0, ms ?? 0) / 20_000));
}
