import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Device } from '@/lib/sensi';

export const DETECTABLE_KEYS = ['brand', 'model', 'os', 'hz', 'screen', 'ram', 'dpi', 'cpu', 'resolution'] as const;
export type DetectableKey = (typeof DETECTABLE_KEYS)[number];
export type DeviceDetection = {
  device: Partial<Device>;
  source: 'android' | 'browser';
  osVersion: string;
  nativeRevision: number | null;
};

type PhoneInfoPlugin = { detect(): Promise<Record<string, unknown>> };
const PhoneInfo = registerPlugin<PhoneInfoPlugin>('PhoneInfo');

/** Only hardware facts exposed by Android/browser APIs; game FPS and touch sampling are never guessed. */
export function sanitizeDetectedDevice(raw: unknown): Partial<Device> {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const out: Partial<Device> = {};
  for (const key of DETECTABLE_KEYS) {
    const value = source[key];
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const text = String(value).trim().slice(0, 60);
    if (!text) continue;
    if (key === 'os') {
      if (text === 'android' || text === 'ios') out.os = text;
      continue;
    }
    if (key === 'resolution') {
      if (/^[1-9]\d{2,4}\s*[x×х]\s*[1-9]\d{2,4}$/i.test(text)) out.resolution = text.replace(/\s*[xх]\s*/i, '×');
      continue;
    }
    if (['hz', 'screen', 'ram', 'dpi'].includes(key)) {
      const n = Number(text.replace(',', '.'));
      const max = key === 'hz' ? 360 : key === 'screen' ? 20 : key === 'ram' ? 1024 : 2000;
      if (Number.isFinite(n) && n > 0 && n <= max) out[key] = text;
      continue;
    }
    out[key] = key === 'brand' ? canonicalBrand(text, String(source['model'] ?? '')) : text;
  }
  return out;
}

/** Normalizes manufacturers to the existing catalog without pretending an unknown model is a catalog model. */
export function canonicalBrand(raw: string, model = ''): string {
  const brand = raw.trim().slice(0, 60);
  if (/^Redmi\b/i.test(model.trim())) return 'Redmi';
  if (/^POCO\b/i.test(model.trim())) return 'POCO';
  const key = brand.toLowerCase().replace(/[^a-z0-9]/g, '');
  const known: Record<string, string> = {
    samsung: 'Samsung', xiaomi: 'Xiaomi', redmi: 'Redmi', poco: 'POCO', realme: 'Realme',
    honor: 'Honor', huawei: 'Huawei', motorola: 'Motorola', oppo: 'OPPO', infinix: 'Infinix',
    apple: 'Apple', google: 'Google', oneplus: 'OnePlus', nothing: 'Nothing', sony: 'Sony', vivo: 'Vivo',
  };
  if (key === 'asus' || key === 'asusrog') return /rog/i.test(model) ? 'ASUS ROG' : 'ASUS';
  return known[key] ?? brand;
}

export function inferBrand(model: string): string {
  const value = model.trim();
  if (/^(SM-|Galaxy)/i.test(value)) return 'Samsung';
  if (/^Pixel\b/i.test(value)) return 'Google';
  if (/^Redmi\b/i.test(value)) return 'Redmi';
  if (/^POCO\b/i.test(value)) return 'POCO';
  if (/^moto\b/i.test(value)) return 'Motorola';
  if (/^ONEPLUS\b/i.test(value)) return 'OnePlus';
  return '';
}

/** Legacy APKs exposed logical system DPI and current Hz, not physical DPI and maximum Hz. */
export function sanitizeNativeDevice(raw: unknown): Partial<Device> {
  const out = sanitizeDetectedDevice(raw);
  const revision = raw && typeof raw === 'object' ? Number((raw as Record<string, unknown>)['readerVersion']) : 0;
  if (revision !== 2) { delete out.dpi; delete out.hz; }
  return out;
}

/** Android WebView/Chrome usually includes the build model, but recent versions may expose only the useless "K". */
export function parseAndroidUserAgent(ua: string): { model: string; osVersion: string } {
  const inside = ua.match(/\(([^)]*)\)/)?.[1];
  if (!inside) return { model: '', osVersion: '' };
  const parts = inside.split(';').map((part) => part.trim());
  const index = parts.findIndex((part) => /^Android\b/i.test(part));
  if (index < 0) return { model: '', osVersion: '' };
  const osVersion = parts[index]?.replace(/^Android\s*/i, '').trim() ?? '';
  const candidates = parts.slice(index + 1).filter((part) =>
    part && part !== 'K' && !/^(en[-_]|[a-z]{2}[-_][a-z]{2}$|wv$|mobile$|linux\b)/i.test(part));
  return { model: (candidates.at(-1) ?? '').slice(0, 60), osVersion: osVersion.slice(0, 20) };
}

const REFRESH_RATES = [60, 90, 120, 144, 165] as const;
export function nearestRefreshRate(samples: readonly number[]): string {
  if (samples.length < 8) return '';
  const sorted = [...samples].filter((n) => n >= 4 && n <= 50).sort((a, b) => a - b);
  if (sorted.length < 8) return '';
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  if (!median) return '';
  const measured = 1000 / median;
  const nearest = REFRESH_RATES.reduce((best, rate) => Math.abs(rate - measured) < Math.abs(best - measured) ? rate : best, REFRESH_RATES[0]);
  return Math.abs(nearest - measured) / nearest <= 0.08 ? String(nearest) : '';
}

async function measureBrowserRefreshRate(): Promise<string> {
  if (typeof requestAnimationFrame !== 'function' || document.visibilityState === 'hidden') return '';
  return new Promise((resolve) => {
    const intervals: number[] = [];
    let previous = 0;
    const started = performance.now();
    const frame = (now: number) => {
      if (previous) intervals.push(now - previous);
      previous = now;
      if (intervals.length >= 32 || now - started > 1400 || document.visibilityState === 'hidden') {
        resolve(nearestRefreshRate(intervals.slice(2)));
        return;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

type BrowserNavigator = Navigator & {
  deviceMemory?: number;
  userAgentData?: {
    getHighEntropyValues?(hints: string[]): Promise<{ model?: string; platform?: string; platformVersion?: string }>;
  };
};

async function detectBrowser(): Promise<DeviceDetection> {
  const nav = navigator as BrowserNavigator;
  const ua = nav.userAgent ?? '';
  let hints: { model?: string; platform?: string; platformVersion?: string } = {};
  try { hints = await nav.userAgentData?.getHighEntropyValues?.(['model', 'platform', 'platformVersion']) ?? {}; } catch { /* Browser denied optional hints. */ }
  const android = parseAndroidUserAgent(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const model = (hints.model?.trim() || android.model).slice(0, 60);
  const raw: Record<string, string> = {};
  if (model && !/^(iPhone|iPad|K)$/i.test(model)) {
    raw['model'] = model;
    const brand = inferBrand(model);
    if (brand) raw['brand'] = brand;
  }
  if (android.osVersion || hints.platform === 'Android') raw['os'] = 'android';
  else if (ios) raw['os'] = 'ios';

  // devicePixelRatio is logical display density, not the physical DPI requested by FF SENSI.
  const ratio = window.devicePixelRatio;
  const width = Math.round(window.screen.width * ratio);
  const height = Math.round(window.screen.height * ratio);
  if (width > 0 && height > 0 && Math.max(width, height) <= 10000) raw['resolution'] = `${Math.max(width, height)}×${Math.min(width, height)}`;
  if (raw['os'] === 'android' && typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0) raw['ram'] = String(nav.deviceMemory);
  raw['hz'] = await measureBrowserRefreshRate();
  return { device: sanitizeDetectedDevice(raw), source: 'browser', osVersion: (hints.platformVersion || android.osVersion).slice(0, 20), nativeRevision: null };
}

/** Uses the native Android reader when present; older APKs and ordinary browsers use their limited browser signals. */
export async function detectPhone(): Promise<DeviceDetection> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('PhoneInfo')) {
    try {
      const raw = await PhoneInfo.detect();
      return {
        device: sanitizeNativeDevice(raw),
        source: 'android',
        osVersion: typeof raw['osVersion'] === 'string' ? raw['osVersion'].slice(0, 20) : '',
        nativeRevision: typeof raw['readerVersion'] === 'number' ? raw['readerVersion'] : null,
      };
    } catch { /* Fall back to the limited WebView signals if the native reader fails. */ }
  }
  return detectBrowser();
}
