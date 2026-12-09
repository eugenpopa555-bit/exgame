// FF SENSI: deterministic sensitivity recommendations. Nothing here is random and nothing is an official Garena formula.
export const SENS_KEYS = ['general', 'redDot', 'x2', 'x4', 'sniper', 'freeLook'] as const;
export type SensKey = (typeof SENS_KEYS)[number];
export type Style = 'oneTap' | 'drag' | 'rush' | 'longRange' | 'balanced';
export type Speed = 'fast' | 'medium' | 'slow';
export type Feedback = 'chest' | 'neck' | 'head' | 'over' | 'slow' | 'fast';
export const HUD_KEYS = ['fire', 'joystick', 'jump', 'crouch', 'scope', 'gloo'] as const;
export type HudKey = (typeof HUD_KEYS)[number];
export type HudButton = { x: number; y: number; size: number; opacity: number };
export type SensValues = Record<SensKey, number>;
export type Device = {
  brand: string; model: string; os: '' | 'android' | 'ios'; ram: string; cpu: string; screen: string;
  resolution: string; dpi: string; hz: string; fps: string; touch: string;
};
export type SensiData = {
  device: Device; fingers: 2 | 3 | 4 | 5; style: Style; speed: Speed; max: 100 | 200;
  values: SensValues; fireSize: number; fireOpacity: number; generated: boolean;
  history: { at: string; feedback: Feedback | 'fire'; values: SensValues; fireSize: number }[];
  hud: Record<HudKey, HudButton>;
};

// Known specifications only: refresh rate and screen size. RAM, chipset and DPI differ per variant, so the player types them.
type Phone = readonly [model: string, os: 'android' | 'ios', hz: number, screen: number];
export const PHONES: Record<string, readonly Phone[]> = {
  Apple: [['iPhone XR', 'ios', 60, 6.1], ['iPhone 11', 'ios', 60, 6.1], ['iPhone 12', 'ios', 60, 6.1], ['iPhone 13', 'ios', 60, 6.1], ['iPhone 13 Pro', 'ios', 120, 6.1], ['iPhone 13 Pro Max', 'ios', 120, 6.7], ['iPhone 14', 'ios', 60, 6.1], ['iPhone 14 Pro', 'ios', 120, 6.1], ['iPhone 14 Pro Max', 'ios', 120, 6.7], ['iPhone 15', 'ios', 60, 6.1], ['iPhone 15 Pro', 'ios', 120, 6.1], ['iPhone 15 Pro Max', 'ios', 120, 6.7], ['iPhone 16', 'ios', 60, 6.1], ['iPhone 16 Pro', 'ios', 120, 6.3], ['iPhone 16 Pro Max', 'ios', 120, 6.9]],
  Samsung: [['Galaxy A12', 'android', 60, 6.5], ['Galaxy A13', 'android', 60, 6.6], ['Galaxy A15', 'android', 90, 6.5], ['Galaxy A25 5G', 'android', 120, 6.5], ['Galaxy A34 5G', 'android', 120, 6.6], ['Galaxy A52', 'android', 90, 6.5], ['Galaxy A52s 5G', 'android', 120, 6.5], ['Galaxy A53 5G', 'android', 120, 6.5], ['Galaxy A54 5G', 'android', 120, 6.4], ['Galaxy A55 5G', 'android', 120, 6.6], ['Galaxy S21', 'android', 120, 6.2], ['Galaxy S22', 'android', 120, 6.1], ['Galaxy S23', 'android', 120, 6.1], ['Galaxy S23 Ultra', 'android', 120, 6.8], ['Galaxy S24', 'android', 120, 6.2], ['Galaxy S24 Ultra', 'android', 120, 6.8]],
  'ASUS ROG': [['ROG Phone 5', 'android', 144, 6.78], ['ROG Phone 6', 'android', 165, 6.78], ['ROG Phone 7', 'android', 165, 6.78], ['ROG Phone 8', 'android', 165, 6.78]],
  Xiaomi: [['Mi 11 Lite', 'android', 90, 6.55], ['Xiaomi 11T', 'android', 120, 6.67], ['Xiaomi 12T', 'android', 120, 6.67], ['Xiaomi 13T', 'android', 144, 6.67]],
  Redmi: [['Redmi 9A', 'android', 60, 6.53], ['Redmi 10', 'android', 90, 6.5], ['Redmi 12', 'android', 90, 6.79], ['Redmi 13C', 'android', 90, 6.74], ['Redmi Note 10', 'android', 60, 6.43], ['Redmi Note 10 Pro', 'android', 120, 6.67], ['Redmi Note 11', 'android', 90, 6.43], ['Redmi Note 12', 'android', 120, 6.67], ['Redmi Note 13', 'android', 120, 6.67], ['Redmi Note 13 Pro', 'android', 120, 6.67], ['Redmi Note 15', 'android', 120, 6.77]],
  POCO: [['POCO M3', 'android', 60, 6.53], ['POCO X3 NFC', 'android', 120, 6.67], ['POCO X3 Pro', 'android', 120, 6.67], ['POCO F3', 'android', 120, 6.67], ['POCO X5 Pro', 'android', 120, 6.67], ['POCO F5', 'android', 120, 6.67], ['POCO X6 Pro', 'android', 120, 6.67]],
  Infinix: [['Hot 30', 'android', 90, 6.78], ['Hot 40 Pro', 'android', 120, 6.78], ['Note 30', 'android', 120, 6.78], ['GT 10 Pro', 'android', 120, 6.67]],
  Realme: [['Realme 8', 'android', 60, 6.4], ['Realme C55', 'android', 90, 6.72], ['Realme 11 Pro', 'android', 120, 6.7], ['Realme GT Neo 3', 'android', 120, 6.7]],
  Honor: [['Honor X8', 'android', 90, 6.7], ['Honor X9a', 'android', 120, 6.67], ['Honor 90', 'android', 120, 6.7]],
  Huawei: [['P30 Lite', 'android', 60, 6.15], ['P40 Lite', 'android', 60, 6.4], ['nova 9', 'android', 120, 6.57]],
  Motorola: [['Moto G32', 'android', 90, 6.5], ['Moto G84', 'android', 120, 6.5], ['Edge 40', 'android', 144, 6.55]],
  OPPO: [['OPPO A54', 'android', 60, 6.51], ['OPPO Reno8', 'android', 90, 6.4], ['OPPO Reno10', 'android', 120, 6.7]],
};
export const BRANDS = Object.keys(PHONES);

/** Fills only the facts the list knows; every other field keeps what the player typed. */
export function pickPhone(device: Device, brand: string, model: string): Device {
  const phone = PHONES[brand]?.find((p) => p[0] === model);
  if (!phone) return { ...device, brand, model };
  return { ...device, brand, model, os: phone[1], hz: String(phone[2]), screen: String(phone[3]) };
}

// Starting profiles on the 0–200 scale, editable in one place.
const BASE: Record<Style, SensValues> = {
  oneTap: { general: 190, redDot: 180, x2: 170, x4: 160, sniper: 110, freeLook: 150 },
  drag: { general: 200, redDot: 190, x2: 176, x4: 164, sniper: 100, freeLook: 160 },
  rush: { general: 196, redDot: 186, x2: 168, x4: 150, sniper: 90, freeLook: 170 },
  longRange: { general: 170, redDot: 160, x2: 164, x4: 170, sniper: 130, freeLook: 130 },
  balanced: { general: 180, redDot: 170, x2: 160, x4: 150, sniper: 110, freeLook: 140 },
};
const SPEED: Record<Speed, number> = { fast: 1.06, medium: 1, slow: 0.88 };
const FINGERS: Record<number, number> = { 2: 1.03, 3: 1, 4: 0.98, 5: 0.96 };
/** Fire button size as players really set it in the game: small, 6 to 35. */
export const FIRE_MIN = 6, FIRE_MAX = 35;
const FIRE: Record<Style, number> = { oneTap: 10, drag: 22, rush: 16, longRange: 8, balanced: 14 };
const FIRE_FINGERS: Record<number, number> = { 2: 4, 3: 0, 4: -2, 5: -3 };
const num = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() !== '' && Number.isFinite(n) ? n : null; };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** All visible phone fields must be usable before an explicit generation or reset. */
export function incompletePhoneFields(device: Device): (keyof Device)[] {
  return (Object.keys(device) as (keyof Device)[]).filter((key) => {
    const value = device[key].trim();
    if (!value) return true;
    if (key === 'os') return value !== 'android' && value !== 'ios';
    if (key === 'model') return ['Alt model', 'Другая модель'].includes(value);
    if (key === 'resolution') return !/^[1-9]\d{2,4}\s*[x×х]\s*[1-9]\d{2,4}$/i.test(value);
    if (['ram', 'screen', 'dpi', 'hz', 'fps', 'touch'].includes(key)) {
      const n = num(value);
      return n === null || n <= 0;
    }
    return false;
  });
}

/** Reveal the completed prefix plus the next field, using the same validation as generation. */
export function revealedPhoneFields(name: string, device: Device): (keyof Device)[] {
  if (!name.trim()) return [];
  const order: (keyof Device)[] = ['brand', 'model', 'os', 'hz', 'fps', 'screen', 'ram', 'dpi', 'cpu', 'resolution', 'touch'];
  const missing = incompletePhoneFields(device);
  const next = order.findIndex((key) => missing.includes(key));
  return next < 0 ? order : order.slice(0, next + 1);
}

export function canGenerate(name: string, device: Device): boolean {
  return !!name.trim() && incompletePhoneFields(device).length === 0;
}

/** Recommendation from style, speed, fingers, frame rate and screen size. RAM and DPI are stored but never raise a value. */
export function generate(d: Pick<SensiData, 'device' | 'fingers' | 'style' | 'speed' | 'max'>): { values: SensValues; fireSize: number } {
  const fps = num(d.device.fps), screen = num(d.device.screen);
  let k = SPEED[d.speed] * (FINGERS[d.fingers] ?? 1);
  if (fps !== null) k *= fps <= 40 ? 1.04 : fps >= 120 ? 0.97 : fps >= 90 ? 0.98 : 1;
  if (screen !== null) k *= screen >= 6.7 ? 1.02 : screen <= 6 ? 0.97 : 1;
  const base = BASE[d.style];
  const values = {} as SensValues;
  for (const key of SENS_KEYS) values[key] = Math.round((clamp(base[key] * k, 0, 200) * d.max) / 200);
  // A bigger screen already makes the button physically bigger, so it needs fewer points; a small screen needs more.
  const screenFix = screen === null ? 0 : screen >= 6.7 ? -1 : screen <= 6 ? 2 : 0;
  return { values, fireSize: clamp(FIRE[d.style] + (FIRE_FINGERS[d.fingers] ?? 0) + screenFix, FIRE_MIN, FIRE_MAX) };
}

// Small progressive steps (2–5% of the current value). Crosshair too low raises, too high lowers.
const STEP: Record<Feedback, { keys: readonly SensKey[]; factor: number }> = {
  chest: { keys: ['general', 'redDot'], factor: 1.05 },
  neck: { keys: ['general', 'redDot'], factor: 1.025 },
  head: { keys: [], factor: 1 },
  over: { keys: ['general', 'redDot'], factor: 0.96 },
  slow: { keys: SENS_KEYS, factor: 1.04 },
  fast: { keys: SENS_KEYS, factor: 0.96 },
};
export function calibrate(values: SensValues, feedback: Feedback, max: number): SensValues {
  const { keys, factor } = STEP[feedback];
  const next = { ...values };
  for (const key of keys) {
    const moved = Math.round(values[key] * factor);
    const stepped = moved === values[key] && factor !== 1 ? values[key] + Math.sign(factor - 1) : moved;
    next[key] = clamp(stepped, 0, max);
  }
  return next;
}

export const defaultHud = (): Record<HudKey, HudButton> => ({
  fire: { x: 86, y: 58, size: 52, opacity: 100 }, joystick: { x: 15, y: 68, size: 70, opacity: 80 },
  jump: { x: 93, y: 78, size: 40, opacity: 90 }, crouch: { x: 80, y: 86, size: 36, opacity: 90 },
  scope: { x: 92, y: 36, size: 36, opacity: 90 }, gloo: { x: 73, y: 44, size: 38, opacity: 90 },
});
export const emptyDevice = (): Device => ({ brand: '', model: '', os: '', ram: '', cpu: '', screen: '', resolution: '', dpi: '', hz: '', fps: '', touch: '' });
export function defaultData(): SensiData {
  const seed = { device: emptyDevice(), fingers: 3 as const, style: 'balanced' as const, speed: 'medium' as const, max: 200 as const };
  return { ...seed, ...generate(seed), fireOpacity: 100, generated: false, history: [], hud: defaultHud() };
}

/** Rebuilds a saved profile defensively: anything missing or malformed falls back to the default. */
export function normalize(raw: unknown): SensiData {
  const base = defaultData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const dev = (r['device'] && typeof r['device'] === 'object' ? r['device'] : {}) as Record<string, unknown>;
  const device = { ...base.device };
  for (const key of Object.keys(device) as (keyof Device)[]) {
    const v = dev[key];
    if (typeof v === 'string') (device as Record<string, string>)[key] = v.slice(0, 60);
  }
  if (device.os !== 'android' && device.os !== 'ios') device.os = '';
  const max = r['max'] === 100 ? 100 : 200;
  const readValues = (v: unknown, fallback: SensValues) => {
    const src = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    const out = { ...fallback };
    for (const key of SENS_KEYS) { const n = src[key]; if (typeof n === 'number' && Number.isFinite(n)) out[key] = clamp(Math.round(n), 0, max); }
    return out;
  };
  const size = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), FIRE_MIN, FIRE_MAX) : fallback);
  const hud = defaultHud();
  const rawHud = (r['hud'] && typeof r['hud'] === 'object' ? r['hud'] : {}) as Record<string, unknown>;
  for (const key of HUD_KEYS) {
    const b = rawHud[key] as Record<string, unknown> | undefined;
    if (!b || typeof b !== 'object') continue;
    const n = (v: unknown, lo: number, hi: number, f: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v * 10) / 10, lo, hi) : f);
    hud[key] = { x: n(b['x'], 0, 100, hud[key].x), y: n(b['y'], 0, 100, hud[key].y), size: n(b['size'], 20, 100, hud[key].size), opacity: n(b['opacity'], 20, 100, hud[key].opacity) };
  }
  const feedbacks = ['chest', 'neck', 'head', 'over', 'slow', 'fast', 'fire'];
  const history = (Array.isArray(r['history']) ? r['history'] : []).slice(-20).flatMap((h) => {
    if (!h || typeof h !== 'object') return [];
    const e = h as Record<string, unknown>;
    if (typeof e['at'] !== 'string' || !feedbacks.includes(e['feedback'] as string)) return [];
    return [{ at: e['at'], feedback: e['feedback'] as Feedback | 'fire', values: readValues(e['values'], base.values), fireSize: size(e['fireSize'], base.fireSize) }];
  });
  return {
    device, max, history, hud,
    fingers: ([2, 3, 4, 5] as const).find((f) => f === r['fingers']) ?? 3,
    style: (['oneTap', 'drag', 'rush', 'longRange', 'balanced'] as const).find((s) => s === r['style']) ?? 'balanced',
    speed: (['fast', 'medium', 'slow'] as const).find((s) => s === r['speed']) ?? 'medium',
    values: readValues(r['values'], base.values), fireSize: size(r['fireSize'], base.fireSize),
    fireOpacity: typeof r['fireOpacity'] === 'number' && Number.isFinite(r['fireOpacity']) ? clamp(Math.round(r['fireOpacity']), 0, 100) : 100,
    generated: r['generated'] === true,
  };
}
