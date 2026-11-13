import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import { HOME_GAME_INTERVAL_MS } from '@/lib/lucky-wheel';
import shop from '@/assets/winter-home-shop-thick.jpg';
import gaming from '@/assets/winter-home-small-interior.png';
import { useWinter } from '@/lib/season-provider';
import diamonds from '@/assets/shop-diamonds.jpg';
import { Gamepad2 } from 'lucide-react';
import { useWheelWinners } from '@/hooks/use-wheel-winners';

export function WinterGameEntry() {
  const { lang } = useI18n();
  const winter = useWinter();
  const [game, setGame] = useState(false);
  const [paused, setPaused] = useState(false);
  const { unseen } = useWheelWinners();
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => { if (!document.hidden) setGame(v => !v); }, HOME_GAME_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [paused]);
  return <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
    <Link to={unseen > 0 || game ? '/gaming' : '/shop'} aria-label={game ? (lang === 'ru' ? 'Игры' : 'Gaming') : (lang === 'ru' ? 'Магазин алмазов' : 'Magazin diamante')} className="winter-shop-entry relative block transition-transform active:scale-[.98]">
      {unseen > 0 && <span className="absolute right-2 top-2 z-20 h-3.5 w-3.5 rounded-full border-2 border-background bg-destructive shadow-lg" aria-label={lang === 'ru' ? 'Новые победители' : 'Câștigători noi'} />}
      {winter ? <><img src={shop} alt="" width={1536} height={512} className="block h-auto w-full" /><img src={gaming} alt="" width={1536} height={512} className={`winter-entry-interior ${game ? 'opacity-100' : 'opacity-0'}`} /></> : game ? <Gamepad2 className="h-16 w-16 text-secondary" /> : <img src={diamonds} alt="" className="h-16 w-16 object-cover" />}
      <span className="winter-entry-label" lang={lang}>{game ? <strong>{lang === 'ru' ? 'ИГРЫ' : 'GAMING'}</strong> : <><span>{lang === 'ru' ? 'МАГАЗИН' : 'MAGAZIN'}</span><strong>{lang === 'ru' ? 'АЛМАЗОВ' : 'DIAMANTE'}</strong></>}</span>
    </Link>
  </div>;
}