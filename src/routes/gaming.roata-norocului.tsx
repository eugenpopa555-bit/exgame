import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Snowflake, RotateCcw, Clock } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { GamePlayTracker } from '@/components/exg/GamePlayTracker';
import { BackButton } from '@/components/exg/BackButton';
import { WinterSnow } from '@/components/exg/WinterShop';
import { getWheelStatus, spinWheel } from '@/lib/lucky-wheel.functions';
import { getMyGameRewards } from '@/lib/game-rewards.functions';
import { WHEEL_SEGMENTS, remainingWheelMs, wheelTarget, type WheelState } from '@/lib/lucky-wheel';
import snowCap from '@/assets/winter-snow-cap.png';
import frostRing from '@/assets/lucky-frost-ring.png';
import blueIcicle from '@/assets/lucky-blue-icicle.png';
import { useWinter } from '@/lib/season-provider';
import { NewYearGarland } from '@/components/exg/NewYearDecor';
import { SandboxRewardTest } from '@/components/exg/SandboxRewardTest';

export const Route = createFileRoute('/gaming/roata-norocului')({
  head: () => ({ meta: [
    { title: 'Gaming — Roata norocului | EX GAMING' },
    { name: 'description', content: 'Roata EX GAMING: participare gratuită și urmărirea premiilor pentru conturile Free Fire eligibile.' },
    { property: 'og:title', content: 'Gaming — Roata norocului | EX GAMING' },
    { property: 'og:description', content: 'Roata norocului EX GAMING cu participare gratuită și starea livrării premiilor.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }, { property: 'og:image', content: 'https://exgame.app/__l5e/assets-v1/99910617-ab40-424b-84e4-6f2ffdfc8d93/lucky-wheel-game-cover.png' }, { name: 'twitter:image', content: 'https://exgame.app/__l5e/assets-v1/99910617-ab40-424b-84e4-6f2ffdfc8d93/lucky-wheel-game-cover.png' },
  ] }),
  component: TrackedGame,
});

function Gaming() {
  const winter = useWinter();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const { userId, ready } = useAuth();
  const read = useServerFn(getWheelStatus);
  const spin = useServerFn(spinWheel);
  const readRewards = useServerFn(getMyGameRewards);
  const rewards = useQuery({ queryKey: ['my-game-rewards', userId], queryFn: () => readRewards(), enabled: ready && !!userId, refetchInterval: 15000 });
  const client = useQueryClient();
  const key = ['lucky-wheel', userId];
  const status = useQuery({ queryKey: key, queryFn: () => read(), enabled: ready && !!userId, refetchOnWindowFocus: true });
  const [now, setNow] = useState(Date.now());
  const [rotation, setRotation] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WheelState | null>(null);
  const [error, setError] = useState(false);
  const pending = useRef<WheelState | null>(null);
  const locked = useRef(false);
  const completionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(timer); clearTimeout(completionTimer.current); };
  }, []);
  const serverOffset = status.data ? Date.parse(status.data.serverNow) - (status.dataUpdatedAt || now) : 0;
  const remaining = remainingWheelMs(status.data?.nextAt ?? null, now + serverOffset);
  const seconds = Math.ceil(remaining / 1000);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(v => String(v).padStart(2, '0')).join(':');
  const finish = () => {
    if (!pending.current) return;
    setResult(pending.current); pending.current = null;
    setBusy(false); locked.current = false;
    clearTimeout(completionTimer.current);
  };
  const start = async () => {
    if (locked.current || !userId || remaining > 0 || !status.data) return;
    locked.current = true; setBusy(true); setError(false); setResult(null);
    try {
      const response = await spin();
      client.setQueryData(key, response);
      if (!response.spun || response.segment === null) { setBusy(false); locked.current = false; return; }
      pending.current = response;
      setRotation(v => wheelTarget(v, response.segment ?? 0));
      completionTimer.current = setTimeout(finish, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 50 : 6200);
    } catch { setError(true); setBusy(false); locked.current = false; void client.invalidateQueries({ queryKey: key }); }
  };
  return <main className="winter-shop lucky-page relative isolate min-h-dvh px-4 pb-28 pt-3">
    {winter && <WinterSnow />}
    <div className="relative z-10 mx-auto max-w-xl">
      <header className="winter-garland-header relative flex items-center gap-3 py-2"><NewYearGarland /><BackButton to="/gaming" /><h1 className="winter-heading flex-1 text-center text-2xl italic">{L('GAMING', 'ИГРЫ')}</h1>{winter && <Snowflake className="text-secondary" aria-hidden="true" />}</header>
      <div className="mt-5 text-center"><p className="text-xs text-secondary">{winter ? 'EX GAMING · WINTERLANDS' : 'EX GAMING'}</p><h2 className="mt-2 font-display text-2xl">{L('ROATA NOROCULUI', 'КОЛЕСО УДАЧИ')}</h2></div>
      <p role="note" className="mt-4 border-l-2 border-gold bg-gold/10 px-3 py-3 text-sm text-foreground">{status.data?.prizesAvailable ? L('Participare gratuită. Premiile se livrează conturilor CIS verificate, în limita bugetului zilnic EX GAMING. Livrările pot rămâne în așteptare.', 'Участие бесплатно. Призы отправляются проверенным аккаунтам CIS в пределах дневного бюджета EX GAMING. Доставка может ожидать обработки.') : L('Mod demonstrativ: livrarea premiilor este oprită. Rotirea nu livrează diamante.', 'Демо-режим: доставка призов отключена. Вращение не начисляет алмазы.')}</p>
      <div className="lucky-stage mt-8">
        {winter ? <img className="lucky-pointer" src={blueIcicle} alt="" width={165} height={1107} aria-hidden="true" /> : <span className="normal-wheel-pointer" aria-hidden="true" />}
        <div className="lucky-rim">
          <div className="lucky-wheel" ref={node => { if (node) node.style.setProperty('--wheel-rotation', `${rotation}deg`); }} onTransitionEnd={finish}>
            {WHEEL_SEGMENTS.map((diamonds, i) => <div key={i} className="lucky-segment" style={{ '--segment-angle': `${i * 45 + 22.5}deg` } as CSSProperties}>
              {diamonds ? <strong className="lucky-prize">{diamonds} <span aria-hidden="true">💎</span></strong> : <><RotateCcw aria-hidden="true" /><span>{L('Mai', 'Ещё')}<br />{L('încearcă', 'попытка')}</span></>}
            </div>)}
          </div>
          {winter && <img className="lucky-frost-ring" src={frostRing} alt="" width={1024} height={1024} aria-hidden="true" />}
          <div className="lucky-hub" aria-hidden="true">{winter ? <Snowflake /> : <RotateCcw />}</div>
        </div>
      </div>
      <div className="mt-7 flex flex-col items-center gap-3">
        {!userId && ready ? <Button asChild className="lucky-start"><Link to="/auth" search={{ next: '/gaming/roata-norocului' }}>{L('Autentifică-te', 'Войти')}</Link></Button> : <Button className="lucky-start" disabled={busy || !status.data || remaining > 0 || !ready} onClick={start}>{winter && <img src={snowCap} alt="" width={1536} height={512} aria-hidden="true" />}{busy ? L('SE ÎNVÂRTE…', 'ВРАЩАЕТСЯ…') : 'START'}</Button>}
        <p className="flex items-center gap-2 text-sm text-secondary"><Clock className="h-4 w-4" />{remaining > 0 ? `${L('Următoarea rotire', 'Следующее вращение')}: ${time}` : L('1 rotire gratuită / 24 ore', '1 бесплатное вращение / 24 часа')}</p>
      </div>
      <div className="mt-5 min-h-20 text-center" aria-live="polite">
        {result && <><p className="font-display text-xl text-gold">{result.diamonds ? `${result.prizesAvailable ? L('Premiu', 'Приз') : L('Rezultat demo', 'Демо-результат')}: ${result.diamonds} 💎` : L('Mai încearcă mâine!', 'Попробуй завтра!')}</p><p className="mt-2 text-sm text-muted-foreground">{result.prizesAvailable && result.diamonds ? L('EX GAMING verifică livrarea. Câștigul nu înseamnă că diamantele au fost deja trimise.', 'EX GAMING проверяет доставку. Выигрыш не означает, что алмазы уже отправлены.') : L('Nu s-au acordat diamante.', 'Алмазы не начислены.')}</p></>}
        {(error || status.isError) && <><p role="alert" className="text-sm text-destructive">{L('Roata nu este disponibilă momentan. Încearcă din nou.', 'Колесо временно недоступно. Попробуй снова.')}</p><Button variant="ghost" size="sm" onClick={() => void status.refetch()}>{L('Reîncearcă', 'Повторить')}</Button></>}
        {status.isLoading && userId && <p role="status">{L('Se verifică rotirea…', 'Проверяем вращение…')}</p>}
      </div>
      {ready && userId && <SandboxRewardTest userId={userId} />}
      {!!rewards.data?.length && <section className="mt-6 border-t border-border pt-4"><h3 className="font-display">{L('Premiile mele', 'Мои призы')}</h3>{rewards.data.map(item => <div key={item.id} className="flex justify-between gap-3 border-b border-border py-3 text-sm"><span>{item.diamonds} 💎</span><span>{item.status === 'delivered' ? L('Livrat', 'Доставлено') : item.status === 'failed' ? L('Livrare nereușită', 'Доставка не удалась') : item.status === 'review' ? L('În verificare EX GAMING', 'Проверка EX GAMING') : L('În așteptare', 'Ожидает доставки')}</span></div>)}</section>}
    </div>
  </main>;
}
function TrackedGame() {
  return <><GamePlayTracker game="lucky-wheel" /><GameClosedNotice game="lucky-wheel" /><Gaming /></>;
}
