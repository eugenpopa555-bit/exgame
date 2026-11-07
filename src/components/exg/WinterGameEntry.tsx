import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import { HOME_GAME_INTERVAL_MS } from '@/lib/lucky-wheel';
import shop from '@/assets/winter-home-shop-thick.jpg';
import gaming from '@/assets/winter-home-gaming-interior.png';

export function WinterGameEntry() {
  const { lang } = useI18n();
  const [game, setGame] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => { if (!document.hidden) setGame(v => !v); }, HOME_GAME_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [paused]);
  return <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
    <Link to={game ? '/gaming' : '/shop'} aria-label={game ? (lang === 'ru' ? 'Игры' : 'Gaming') : (lang === 'ru' ? 'Магазин алмазов' : 'Magazin diamante')} className="winter-shop-entry block transition-transform active:scale-[.98]">
      <img src={shop} alt="" width={1536} height={512} className="block h-auto w-full" />
      <img src={gaming} alt="" width={1536} height={512} className={`winter-entry-interior ${game ? 'opacity-100' : 'opacity-0'}`} />
      <span className="winter-entry-label" lang={lang}>{game ? <strong>{lang === 'ru' ? 'ИГРЫ' : 'GAMING'}</strong> : <><span>{lang === 'ru' ? 'МАГАЗИН' : 'MAGAZIN'}</span><strong>{lang === 'ru' ? 'АЛМАЗОВ' : 'DIAMANTE'}</strong></>}</span>
    </Link>
  </div>;
}