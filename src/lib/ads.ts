import { Capacitor, registerPlugin } from '@capacitor/core';

/** Google AdMob runs only inside the installed Android app; a browser and older installed apps never show ads. */
export type AdKind = 'interstitial' | 'rewarded';
export type AdSettings = {
  enabled: boolean; interstitialUnit: string; rewardedUnit: string; places: string[];
  everyGames: number; minGapSeconds: number; dailyCap: number; entryEnabled: boolean; entryCoins: number; entryInterstitial: boolean;
  webEnabled: boolean; webPublisherId: string; webSlotAfterGame: string;
};
export type AdCounters = { day: string; shown: number; games: number; lastAt: number };

/** Games after which a full-screen ad may follow; the owner picks among them in Admin. */
export const AD_PLACES = [
  ['roata-norocului', 'Roata norocului', 'Колесо удачи'], ['dame', 'Dame', 'Шашки'], ['diamond-racing', 'Diamond Racing', 'Diamond Racing'],
  ['race-room', 'Curse cu prieteni', 'Гонки с друзьями'], ['ex-runner', 'EX Runner', 'EX Runner'], ['ex-jump', 'EX Flame Jump', 'EX Flame Jump'],
  ['ex-dash', 'EX Penguin Dash', 'EX Penguin Dash'], ['ex-swing', 'EX Dragon Swing', 'EX Dragon Swing'], ['ex-puzzle', 'EX Puzzle', 'EX Puzzle'],
  ['piano-tiles', 'Piano Tiles', 'Piano Tiles'], ['combat-3d', 'Combat 3D', 'Combat 3D'], ['last-zone', 'Last Zone', 'Last Zone'], ['retakes-io', 'Retakes', 'Retakes'],
] as const;
export const AD_PLACE_IDS: readonly string[] = AD_PLACES.map(([id]) => id);
/** Entry ads needed for the coins. */
export const ENTRY_ADS = 2;
/** A visit shorter than this is not a played game. */
export const AD_MIN_PLAY_MS = 20_000;

const UNIT = /^ca-app-pub-\d{16}\/\d{10}$/;
export function validAdUnit(unit: string): boolean { return UNIT.test(unit); }

/** An AdSense publisher code (ca-pub- + 16 digits) serves the website; an AdMob code never does. */
export function validPublisher(publisher: string): boolean { return /^ca-pub-\d{16}$/.test(publisher); }
/** An AdSense ad slot is a plain number; the owner copies it from the AdSense block they created. */
export function validAdSlot(slot: string): boolean { return /^\d{10,20}$/.test(slot); }

/** '/gaming/dame' → 'dame'; null outside a game. */
export function adPlace(path: string): string | null {
  const match = /^\/gaming\/([^/]+)/.exec(path);
  return match?.[1] ?? null;
}

/** Sign-in, password and payment screens never get an ad on top. */
export function adBlockedPath(path: string): boolean {
  return path.startsWith('/auth') || path.startsWith('/reset-password') || path.startsWith('/shop') || path.startsWith('/gaming/');
}

export function freshCounters(day: string): AdCounters { return { day, shown: 0, games: 0, lastAt: 0 }; }

/** One more finished game on this device; a new day starts the counts again. */
export function countGame(counters: AdCounters | null, day: string): AdCounters {
  const base = counters && counters.day === day ? counters : freshCounters(day);
  return { ...base, games: base.games + 1 };
}
export function countShown(counters: AdCounters, now: number): AdCounters { return { ...counters, shown: counters.shown + 1, games: 0, lastAt: now }; }

/** A full-screen ad follows a finished game only where, and as often as, the owner allows. */
export function interstitialDue(input: { settings: AdSettings; counters: AdCounters; place: string | null; playedMs: number; toPath: string; now: number; signedIn: boolean }): boolean {
  const { settings, counters } = input;
  if (!settings.enabled || !input.signedIn || !input.place) return false;
  if (!settings.places.includes(input.place)) return false;
  if (input.playedMs < AD_MIN_PLAY_MS || adBlockedPath(input.toPath)) return false;
  if (counters.shown >= settings.dailyCap) return false;
  if (counters.games < settings.everyGames) return false;
  return !counters.lastAt || input.now - counters.lastAt >= settings.minGapSeconds * 1000;
}

/**
 * One full-screen ad per opening of the Android app, once the entry screens are gone.
 * Administrators skip it like every entry screen; the pause and the daily maximum still hold.
 */
export function entryAdDue(input: { settings: AdSettings; counters: AdCounters; path: string; now: number; signedIn: boolean; admin: boolean; tried: boolean; covered: boolean }): boolean {
  const { settings, counters } = input;
  if (!settings.enabled || !settings.entryInterstitial || !input.signedIn || input.admin || input.tried || input.covered) return false;
  if (adBlockedPath(input.path) || counters.shown >= settings.dailyCap) return false;
  return !counters.lastAt || input.now - counters.lastAt >= settings.minGapSeconds * 1000;
}

/** The same after-game rule for the website: the owner's web switch decides, not the Android one. */
export function webAdsDue(input: Parameters<typeof interstitialDue>[0]): boolean {
  return interstitialDue({ ...input, settings: { ...input.settings, enabled: input.settings.webEnabled } });
}

const KEY = 'exg-ad-counters';
export function readCounters(day: string): AdCounters {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<AdCounters> | null;
    if (saved && saved.day === day && Number.isFinite(saved.shown) && Number.isFinite(saved.games) && Number.isFinite(saved.lastAt)) return { day, shown: Number(saved.shown), games: Number(saved.games), lastAt: Number(saved.lastAt) };
  } catch { /* counted from zero */ }
  return freshCounters(day);
}
export function saveCounters(counters: AdCounters): void { try { localStorage.setItem(KEY, JSON.stringify(counters)); } catch { /* kept for this visit only */ } }
export const adDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(new Date());

type AdsPlugin = {
  configure(options: { interstitialUnit: string; rewardedUnit: string }): Promise<{ ready: boolean; test: boolean; privacyOptions: boolean }>;
  preload(options: { kind: AdKind }): Promise<{ loaded: boolean }>;
  show(options: { kind: AdKind }): Promise<{ shown: boolean; earned: boolean }>;
  privacyOptions(): Promise<void>;
};
const Ads = registerPlugin<AdsPlugin>('Ads');
export function adsNative(): boolean { try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Ads'); } catch { return false; } }

export type AdsReady = { ready: boolean; test: boolean; privacyOptions: boolean };
let configured: { key: string; result: Promise<AdsReady> } | null = null;
const NOT_READY: AdsReady = { ready: false, test: false, privacyOptions: false };

/** Asks for the advertising consent where the law requires it, then starts the ad engine once. Never throws. */
export function configureAds(settings: Pick<AdSettings, 'interstitialUnit' | 'rewardedUnit'>): Promise<AdsReady> {
  if (!adsNative()) return Promise.resolve(NOT_READY);
  const key = `${settings.interstitialUnit}|${settings.rewardedUnit}`;
  if (configured?.key === key) return configured.result;
  const result = Ads.configure({ interstitialUnit: settings.interstitialUnit, rewardedUnit: settings.rewardedUnit }).catch(() => NOT_READY);
  configured = { key, result };
  return result;
}

const within = <T,>(work: Promise<T>, ms: number, fallback: T): Promise<T> => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(fallback), ms);
  work.then((value) => { clearTimeout(timer); resolve(value); }, () => { clearTimeout(timer); resolve(fallback); });
});

/** Fetches an ad ahead of time; false when none is available. Never throws and never waits longer than `ms`. */
export function preloadAd(kind: AdKind, ms = 12_000): Promise<boolean> {
  if (!adsNative()) return Promise.resolve(false);
  return within(Ads.preload({ kind }).then((r) => r.loaded), ms, false);
}

/** Shows a fetched ad and resolves when it is closed; `shown: false` when there was none, so the player simply continues. */
export function showAd(kind: AdKind): Promise<{ shown: boolean; earned: boolean }> {
  if (!adsNative()) return Promise.resolve({ shown: false, earned: false });
  return Ads.show({ kind }).catch(() => ({ shown: false, earned: false }));
}
export function openAdPrivacy(): Promise<void> { return adsNative() ? Ads.privacyOptions().catch(() => undefined) : Promise.resolve(); }
