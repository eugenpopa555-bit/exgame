import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { MonitorPlay } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { adminAds, adminSaveAds, type AdsAdminState } from '@/lib/ads.functions';
import { AD_PLACES, ENTRY_ADS, validAdSlot, validAdUnit, validPublisher } from '@/lib/ads';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

type Draft = { enabled: boolean; interstitialUnit: string; rewardedUnit: string; places: string[]; everyGames: string; gapMinutes: string; dailyCap: string; entryEnabled: boolean; entryCoins: string; entryInterstitial: boolean; webEnabled: boolean; webPublisherId: string; webSlotAfterGame: string };
const whole = (text: string, min: number, max: number): number | null => { const n = Number(text.trim()); return text.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : null; };

/** The owner switches Google ads on or off, picks the games they follow, how often, and the entry ads with coins. */
export function AdsAdmin() {
  const { lang } = useI18n();
  const { userId } = useAuth();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const read = useServerFn(adminAds);
  const save = useServerFn(adminSaveAds);
  const client = useQueryClient();
  const { data, isError } = useQuery({ queryKey: ['admin-ads', userId], queryFn: () => read(), enabled: !!userId, refetchInterval: 60_000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data && !draft) setDraft({ enabled: data.enabled, interstitialUnit: data.interstitialUnit, rewardedUnit: data.rewardedUnit, places: data.places, everyGames: String(data.everyGames), gapMinutes: String(Math.round(data.minGapSeconds / 60)), dailyCap: String(data.dailyCap), entryEnabled: data.entryEnabled, entryCoins: String(data.entryCoins), entryInterstitial: data.entryInterstitial, webEnabled: data.webEnabled, webPublisherId: data.webPublisherId, webSlotAfterGame: data.webSlotAfterGame });
  }, [data, draft]);
  const every = draft ? whole(draft.everyGames, 1, 20) : null, gap = draft ? whole(draft.gapMinutes, 1, 60) : null, cap = draft ? whole(draft.dailyCap, 0, 100) : null, coins = draft ? whole(draft.entryCoins, 0, 1000) : null;
  const unitOk = (unit: string) => unit.trim() === '' || validAdUnit(unit.trim());
  const publisherOk = (value: string) => value.trim() === '' || validPublisher(value.trim());
  const slotOk = (value: string) => value.trim() === '' || validAdSlot(value.trim());
  const ok = !!draft && every !== null && gap !== null && cap !== null && coins !== null && unitOk(draft.interstitialUnit) && unitOk(draft.rewardedUnit) && publisherOk(draft.webPublisherId) && slotOk(draft.webSlotAfterGame);
  const row = 'flex items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 p-3';
  const field = 'space-y-1 text-sm font-semibold';

  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><MonitorPlay className="size-6" /></span>
      <div><h2 className="text-xl">{L('Reclame Google AdMob', 'Реклама Google AdMob')}</h2><p className="text-sm text-muted-foreground">{L('Apar doar în aplicația Android nouă, pe tot ecranul. Niciodată în timpul jocului, la autentificare sau la plată.', 'Показываются только в новом Android-приложении, на весь экран. Никогда во время игры, входа или оплаты.')}</p></div>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">{L('Setările nu au putut fi citite.', 'Не удалось прочитать настройки.')}</p>}
    {draft && data && <>
      <div className={row}>
        <label htmlFor="admin-ads-on" className="font-semibold">{L('Reclamele sunt pornite', 'Реклама включена')}</label>
        <Switch id="admin-ads-on" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} />
      </div>
      <label className={`${field} block`}>{L('Cod reclamă după jocuri (Interstitial)', 'Код рекламы после игр (Interstitial)')}
        <Input value={draft.interstitialUnit} placeholder="ca-app-pub-…/…" aria-invalid={!unitOk(draft.interstitialUnit)} onChange={(event) => setDraft({ ...draft, interstitialUnit: event.target.value })} />
      </label>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{L('După ce jocuri apar', 'После каких игр показывать')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {AD_PLACES.map(([id, ro, ru]) => <label key={id} className="flex items-center gap-2 rounded-2xl border border-border p-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={draft.places.includes(id)} onChange={(event) => setDraft({ ...draft, places: event.target.checked ? [...draft.places, id] : draft.places.filter((place) => place !== id) })} />
            <span className="min-w-0 truncate">{L(ro, ru)}</span>
          </label>)}
        </div>
      </fieldset>
      <div className="grid grid-cols-3 gap-3">
        <label className={field}>{L('La câte jocuri', 'Раз в сколько игр')}<Input inputMode="numeric" value={draft.everyGames} aria-invalid={every === null} onChange={(event) => setDraft({ ...draft, everyGames: event.target.value })} /></label>
        <label className={field}>{L('Pauză (minute)', 'Пауза (минуты)')}<Input inputMode="numeric" value={draft.gapMinutes} aria-invalid={gap === null} onChange={(event) => setDraft({ ...draft, gapMinutes: event.target.value })} /></label>
        <label className={field}>{L('Maxim pe zi', 'Максимум в день')}<Input inputMode="numeric" value={draft.dailyCap} aria-invalid={cap === null} onChange={(event) => setDraft({ ...draft, dailyCap: event.target.value })} /></label>
      </div>
      <div className={row}>
        <label htmlFor="admin-ads-entry-video" className="font-semibold">{L('Reclamă la intrarea în aplicație', 'Реклама при входе в приложение')}</label>
        <Switch id="admin-ads-entry-video" checked={draft.entryInterstitial} onCheckedChange={(entryInterstitial) => setDraft({ ...draft, entryInterstitial })} />
      </div>
      <p className="text-sm text-muted-foreground">{L('O reclamă pe tot ecranul la fiecare deschidere a aplicației, după ecranele de intrare. Folosește același cod Interstitial; ca să fie video, bifează „Video” la acel bloc în AdMob.', 'Одна реклама на весь экран при каждом открытии приложения, после экранов входа. Использует тот же код Interstitial; чтобы это было видео, отметь «Видео» у этого блока в AdMob.')}</p>
      <div className={row}>
        <label htmlFor="admin-ads-entry" className="font-semibold">{L(`${ENTRY_ADS} reclame la intrare, cu monede`, `${ENTRY_ADS} рекламы при входе, с монетами`)}</label>
        <Switch id="admin-ads-entry" checked={draft.entryEnabled} onCheckedChange={(entryEnabled) => setDraft({ ...draft, entryEnabled })} />
      </div>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
        <label className={field}>{L('Cod reclamă cu recompensă (Rewarded)', 'Код рекламы с наградой (Rewarded)')}<Input value={draft.rewardedUnit} placeholder="ca-app-pub-…/…" aria-invalid={!unitOk(draft.rewardedUnit)} onChange={(event) => setDraft({ ...draft, rewardedUnit: event.target.value })} /></label>
        <label className={field}>{L('Monede', 'Монеты')}<Input inputMode="numeric" value={draft.entryCoins} aria-invalid={coins === null} onChange={(event) => setDraft({ ...draft, entryCoins: event.target.value })} /></label>
      </div>
      {draft.entryEnabled && draft.rewardedUnit.trim() === '' && <p className="text-sm text-muted-foreground">{L('Reclamele de la intrare pornesc după ce pui aici codul unui bloc AdMob de tip „Cu recompensă”.', 'Реклама при входе заработает после того, как ты вставишь сюда код блока AdMob типа «С вознаграждением».')}</p>}
      <div className={row}>
        <label htmlFor="admin-ads-web" className="font-semibold">{L('Reclame pe site (Google AdSense)', 'Реклама на сайте (Google AdSense)')}</label>
        <Switch id="admin-ads-web" checked={draft.webEnabled} onCheckedChange={(webEnabled) => setDraft({ ...draft, webEnabled })} />
      </div>
      <label className={`${field} block`}>{L('Cod publisher AdSense', 'Код publisher AdSense')}
        <Input value={draft.webPublisherId} placeholder="ca-pub-0000000000000000" aria-invalid={!publisherOk(draft.webPublisherId)} onChange={(event) => setDraft({ ...draft, webPublisherId: event.target.value })} />
      </label>
      <label className={`${field} block`}>{L('Cod bloc după jocuri', 'Код блока после игр')}
        <Input value={draft.webSlotAfterGame} placeholder="0000000000" aria-invalid={!slotOk(draft.webSlotAfterGame)} onChange={(event) => setDraft({ ...draft, webSlotAfterGame: event.target.value })} />
      </label>
      <p className="text-sm text-muted-foreground">{L('Codurile AdMob nu merg pe site: ele sunt doar pentru aplicația Android. Pentru exgame.app ai nevoie de un cont Google AdSense; până pui ambele coduri de aici, site-ul rămâne fără reclame.', 'Коды AdMob не работают на сайте: они только для Android-приложения. Для exgame.app нужен аккаунт Google AdSense; пока не вставишь оба кода, сайт остаётся без рекламы.')}</p>
      {!ok && <p role="alert" className="text-sm text-destructive">{L('Verifică numerele și codurile: un cod arată ca ca-app-pub-0000000000000000/0000000000.', 'Проверь числа и коды: код выглядит как ca-app-pub-0000000000000000/0000000000.')}</p>}
      <Button className="h-12 w-full rounded-full" disabled={busy || !ok} onClick={async () => {
        if (!ok || every === null || gap === null || cap === null || coins === null) return;
        setBusy(true);
        try {
          const saved: AdsAdminState = await save({ data: { enabled: draft.enabled, interstitialUnit: draft.interstitialUnit.trim(), rewardedUnit: draft.rewardedUnit.trim(), places: draft.places, everyGames: every, minGapSeconds: gap * 60, dailyCap: cap, entryEnabled: draft.entryEnabled, entryCoins: coins, entryInterstitial: draft.entryInterstitial, webEnabled: draft.webEnabled, webPublisherId: draft.webPublisherId.trim(), webSlotAfterGame: draft.webSlotAfterGame.trim() } });
          client.setQueryData(['admin-ads', userId], saved);
          toast.success(L('Setările reclamelor au fost salvate', 'Настройки рекламы сохранены'));
        } catch { toast.error(L('Nu s-a putut salva', 'Не удалось сохранить')); }
        finally { setBusy(false); }
      }}>{L('Salvează reclamele', 'Сохранить рекламу')}</Button>
      <p className="text-sm text-muted-foreground">{L('Azi', 'Сегодня')}: {data.today.rewards} {L('jucători au văzut reclamele de la intrare', 'игроков посмотрели рекламу при входе')} · {data.today.coins} {L('monede date', 'монет выдано')}</p>
    </>}
  </section>;
}
