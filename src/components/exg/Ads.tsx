import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGamePath } from '@/lib/feedback';
import { coinBankKey } from '@/lib/use-coin-bank';
import { useEntryCover } from '@/lib/perf-engine';
import { claimAdEntry } from '@/lib/ads.functions';
import {
  AD_MIN_PLAY_MS, ENTRY_ADS, adBlockedPath, adDay, adPlace, adsNative, configureAds, countGame, countShown, entryAdDue, interstitialDue,
  openAdPrivacy, preloadAd, readCounters, saveCounters, showAd, validAdSlot, validAdUnit, validPublisher, webAdsDue, type AdSettings, type AdsReady,
} from '@/lib/ads';
import { AdsenseSlot } from '@/lib/adsense';
import { Button } from '@/components/ui/button';

/** True only inside an installed Android app that contains the ad engine; decided after the page is in the browser. */
function useAdsNative(): boolean {
  const [native, setNative] = useState(false);
  useEffect(() => { setNative(adsNative()); }, []);
  return native;
}

export function useAdSettings(enabled: boolean) {
  return useQuery({
    queryKey: ['ad-settings'], enabled, staleTime: 10 * 60_000, retry: false,
    queryFn: async (): Promise<AdSettings | null> => {
      const { data, error } = await supabase.from('ad_settings').select('enabled, interstitial_unit, rewarded_unit, places, every_games, min_gap_seconds, daily_cap, entry_enabled, entry_coins, entry_interstitial, web_enabled, web_publisher_id, web_slot_after_game').eq('id', 1).maybeSingle();
      if (error || !data) return null;
      return { enabled: data.enabled, interstitialUnit: data.interstitial_unit, rewardedUnit: data.rewarded_unit, places: data.places, everyGames: data.every_games, minGapSeconds: data.min_gap_seconds, dailyCap: data.daily_cap, entryEnabled: data.entry_enabled, entryCoins: data.entry_coins, entryInterstitial: data.entry_interstitial, webEnabled: data.web_enabled, webPublisherId: data.web_publisher_id, webSlotAfterGame: data.web_slot_after_game };
    },
  });
}

/** Consent and the ad engine start once, on a calm screen: never over a game, sign-in or the shop. */
function useAdsReady(settings: AdSettings | null | undefined, allowed: boolean): AdsReady | null {
  const [ready, setReady] = useState<AdsReady | null>(null);
  const interstitialUnit = settings?.interstitialUnit, rewardedUnit = settings?.rewardedUnit, on = !!settings?.enabled && allowed;
  useEffect(() => {
    if (!on || interstitialUnit === undefined || rewardedUnit === undefined) return;
    let live = true;
    void configureAds({ interstitialUnit, rewardedUnit }).then((result) => { if (live) setReady(result); });
    return () => { live = false; };
  }, [on, interstitialUnit, rewardedUnit]);
  return ready;
}

/** One entry ad per opening of the app, however often the screens re-render. */
let entryAdTried = false;

/** After a finished game, where and as often as the owner chose, one full-screen ad; none available means nothing happens. */
export function AdsHost() {
  const { userId, isAdmin } = useAuth();
  const native = useAdsNative();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const settings = useAdSettings(native && !!userId).data;
  const calm = !!userId && !adBlockedPath(path);
  const ready = useAdsReady(settings, native && calm);
  const entered = useRef<{ place: string; at: number } | null>(null);
  const canAsk = !!ready?.ready && !!settings?.enabled;

  // Fetched ahead while the player is in menus, in an idle moment, so a game never shares its frames with it.
  useEffect(() => {
    if (!canAsk || !calm) return;
    const idle = window.requestIdleCallback ? window.requestIdleCallback(() => { void preloadAd('interstitial'); }, { timeout: 4000 }) : window.setTimeout(() => { void preloadAd('interstitial'); }, 1500);
    return () => { if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else window.clearTimeout(idle); };
  }, [canAsk, calm, path]);

  useEffect(() => {
    const place = adPlace(path);
    if (place) { if (entered.current?.place !== place) entered.current = { place, at: Date.now() }; return; }
    const was = entered.current;
    entered.current = null;
    if (!was || !settings || !canAsk) return;
    const now = Date.now(), playedMs = now - was.at;
    if (playedMs < AD_MIN_PLAY_MS) return;
    const day = adDay();
    const counters = countGame(readCounters(day), day);
    saveCounters(counters);
    if (!interstitialDue({ settings, counters, place: was.place, playedMs, toPath: path, now, signedIn: !!userId })) return;
    void showAd('interstitial').then((result) => { if (result.shown) saveCounters(countShown(counters, Date.now())); });
  }, [path, settings, canAsk, userId]);

  // The entry ad waits until the daily entry screens are gone and the player is in a menu, then shows once.
  useEffect(() => {
    if (!canAsk || !settings?.entryInterstitial || !userId || isAdmin || entryAdTried) return;
    let live = true, checks = 0;
    const timer = window.setInterval(() => {
      checks += 1;
      if (checks > 300) { window.clearInterval(timer); return; }
      const due = () => entryAdDue({ settings, counters: readCounters(adDay()), path: window.location.pathname, now: Date.now(), signedIn: true, admin: false, tried: entryAdTried, covered: document.documentElement.hasAttribute('data-entry-cover') });
      if (!due()) return;
      window.clearInterval(timer);
      entryAdTried = true;
      void preloadAd('interstitial').then((loaded) => {
        // The player may have opened a game or the shop while the ad was being fetched.
        if (!loaded || !live || adBlockedPath(window.location.pathname) || document.documentElement.hasAttribute('data-entry-cover')) return;
        return showAd('interstitial').then((result) => {
          if (!result.shown) return;
          saveCounters({ ...readCounters(adDay()), lastAt: Date.now(), shown: readCounters(adDay()).shown + 1 });
          void preloadAd('interstitial');
        });
      });
    }, 1000);
    return () => { live = false; window.clearInterval(timer); };
  }, [canAsk, settings, userId, isAdmin]);
  return null;
}

/** Once a day, before the app: two full ads, then the coins fall into the bank. Leaving the app starts the two again. */
export function AdEntryGate() {
  const { userId, profile, isAdmin } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const native = useAdsNative();
  const client = useQueryClient();
  const claim = useServerFn(claimAdEntry);
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  // The owner asked that administrators never get the entry screens.
  const player = native && !!userId && !!profile && !isAdmin;
  const settings = useAdSettings(native && !!userId).data;
  const day = adDay();
  const doneKey = ['ad-entry', userId, day] as const;
  const done = useQuery({
    queryKey: doneKey, enabled: player, staleTime: Infinity, retry: false,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.from('ad_entry_rewards').select('day').eq('user_id', userId ?? '').eq('day', day).maybeSingle();
      if (error) throw new Error(error.message);
      return !!data;
    },
  });
  const [passed, setPassed] = useState(false);
  const [watched, setWatched] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  useEffect(() => { setPassed(false); setWatched(0); setBusy(false); setHint(false); }, [userId]);

  const wanted = player && !!settings?.enabled && settings.entryEnabled && done.data === false && !passed;
  const ready = useAdsReady(settings, wanted && !inGame);
  const usable = wanted && !!ready?.ready && (ready.test || validAdUnit(settings.rewardedUnit));
  // No consent, no ad unit or an engine that did not start: the player enters normally.
  useEffect(() => { if (wanted && ready && !usable) setPassed(true); }, [wanted, ready, usable]);
  useEffect(() => { if (usable) void preloadAd('rewarded'); }, [usable]);
  const open = usable && (!inGame || watched > 0);
  useEntryCover(open);
  if (!open || !settings) return null;

  const coins = settings.entryCoins;
  const pay = async () => {
    try {
      const result = await claim();
      client.setQueryData(doneKey, true);
      void client.invalidateQueries({ queryKey: coinBankKey(userId) });
      if (result.paid) toast.success(L(`+${result.coins} monede în bancă`, `+${result.coins} монет в банк`));
    } catch { toast.error(L('Monedele nu au putut fi puse în bancă. Apasă din nou.', 'Монеты не удалось положить в банк. Нажми ещё раз.')); }
  };
  const press = async () => {
    if (busy) return;
    setBusy(true); setHint(false);
    try {
      if (watched >= ENTRY_ADS) { await pay(); return; }
      const result = (await preloadAd('rewarded')) ? await showAd('rewarded') : { shown: false, earned: false };
      if (!result.shown) { toast(L('Acum nu sunt reclame disponibile. Poți intra.', 'Сейчас нет доступной рекламы. Можно входить.')); setPassed(true); return; }
      if (!result.earned) { setHint(true); void preloadAd('rewarded'); return; }
      const next = watched + 1;
      setWatched(next);
      if (next >= ENTRY_ADS) await pay(); else void preloadAd('rewarded');
    } finally { setBusy(false); }
  };

  return createPortal(<div className="ad-gate" role="dialog" aria-modal="true" aria-label={L('Reclame de intrare', 'Реклама при входе')}>
    <div className="ad-gate-card">
      <p className="ad-gate-coins" aria-hidden>+{coins}</p>
      <h2>{L(`Vezi ${ENTRY_ADS} reclame și primești ${coins} monede`, `Посмотри ${ENTRY_ADS} рекламы и получи ${coins} монет`)}</h2>
      <p>{L('Monedele intră în bancă după a doua reclamă văzută până la capăt.', 'Монеты попадут в банк после второй рекламы, досмотренной до конца.')}</p>
      <div className="ad-gate-steps" role="img" aria-label={`${Math.min(watched, ENTRY_ADS)} / ${ENTRY_ADS}`}>
        {Array.from({ length: ENTRY_ADS }, (_, index) => <span key={index} data-on={index < watched} />)}
      </div>
      {hint && <p role="alert" className="ad-gate-hint">{L('Reclama trebuie văzută până la capăt.', 'Рекламу нужно досмотреть до конца.')}</p>}
      <Button className="h-12 w-full rounded-full text-base" disabled={busy} onClick={press}>
        {busy ? L('Se încarcă…', 'Загрузка…') : watched >= ENTRY_ADS ? L(`Primește ${coins} monede`, `Получить ${coins} монет`) : L(`Pornește reclama ${watched + 1} din ${ENTRY_ADS}`, `Запустить рекламу ${watched + 1} из ${ENTRY_ADS}`)}
      </Button>
    </div>
  </div>, document.body);
}

/**
 * After a finished game on the website: one AdSense block, in the same places and as often as the owner allows.
 * A missing code, a blocked request or an empty ad leaves the page untouched.
 */
export function AdsWebHost() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const native = useAdsNative();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const settings = useAdSettings(!native && !!userId).data;
  const [show, setShow] = useState(false);
  const [closed, setClosed] = useState(false);
  const entered = useRef<{ place: string; at: number } | null>(null);
  const usable = !!settings?.webEnabled && validPublisher(settings.webPublisherId) && validAdSlot(settings.webSlotAfterGame);

  useEffect(() => {
    const place = adPlace(path);
    if (place) {
      if (entered.current?.place !== place) entered.current = { place, at: Date.now() };
      setShow(false);
      return;
    }
    const was = entered.current;
    entered.current = null;
    if (!was || !settings || !usable || closed) return;
    const now = Date.now(), playedMs = now - was.at;
    if (playedMs < AD_MIN_PLAY_MS) return;
    const day = adDay();
    const counters = countGame(readCounters(day), day);
    saveCounters(counters);
    if (!webAdsDue({ settings, counters, place: was.place, playedMs, toPath: path, now, signedIn: !!userId })) return;
    saveCounters(countShown(counters, now));
    setShow(true);
  }, [path, settings, usable, closed, userId]);

  if (!show || !settings) return null;
  return createPortal(<div className="ad-web" role="complementary" aria-label={L('Reclamă', 'Реклама')}>
    <button type="button" className="ad-web-close" aria-label={L('Închide', 'Закрыть')} onClick={() => { setShow(false); setClosed(true); }}>×</button>
    <AdsenseSlot publisher={settings.webPublisherId} slot={settings.webSlotAfterGame} />
  </div>, document.body);
}

/** Settings row required by Google where a player may change the advertising consent later. */
export function AdPrivacySetting() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const native = useAdsNative();
  const settings = useAdSettings(native && !!userId).data;
  const ready = useAdsReady(settings, native && !!userId);
  if (!ready?.privacyOptions) return null;
  return <div className="flex items-center justify-between px-5 py-3 text-sm">
    {lang === 'ru' ? 'Согласие на рекламу' : 'Acordul pentru reclame'}
    <Button variant="outline" size="sm" onClick={() => { void openAdPrivacy(); }}>{lang === 'ru' ? 'Открыть' : 'Deschide'}</Button>
  </div>;
}
