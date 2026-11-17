import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import shopCard from '@/assets/home-card-shop.jpg';
import gamingCard from '@/assets/home-card-gaming.jpg';
import { useWheelWinners } from '@/hooks/use-wheel-winners';

/** Home entry: two swipeable promo cards (Diamond shop / Gaming) with dot indicators. */
export function WinterGameEntry() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { unseen } = useWheelWinners();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const cards = [
    { to: '/shop' as const, img: shopCard, title: 'FREE FIRE', kicker: ru ? 'МАГАЗИН АЛМАЗОВ' : 'MAGAZIN DIAMANTE', tag: ru ? 'Алмазы по доступной цене' : 'Diamante la un preț accesibil' },
    { to: '/gaming' as const, img: gamingCard, title: 'GAMING', kicker: ru ? 'ИГРЫ EX' : 'JOCURI EX', tag: ru ? 'Играй и выигрывай призы' : 'Joacă și câștigă premii', badge: unseen > 0 },
  ];
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => { if (!document.hidden) go((index + 1) % cards.length); }, 4500);
    return () => clearInterval(t);
  }, [index, paused]);
  const hold = () => setPaused(true);
  const release = () => setTimeout(() => setPaused(false), 6000);
  const onScroll = () => { const el = track.current; if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth)); };
  const go = (i: number) => { const el = track.current; el?.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };
  return <div className="home-cards">
    <div ref={track} onScroll={onScroll} onPointerDown={hold} onPointerUp={release} onTouchStart={hold} onTouchEnd={release} className="home-cards-track" aria-roledescription="carousel">
      {cards.map((c, i) => <Link tabIndex={i === index ? 0 : -1} key={c.to} to={c.to} className="home-card" aria-label={c.kicker} aria-hidden={i !== index}>
        <img src={c.img} alt="" width={1536} height={896} draggable={false} />
        {c.badge && <span className="absolute right-3 top-3 z-20 h-3.5 w-3.5 rounded-full border-2 border-background bg-destructive" aria-label={ru ? 'Новые победители' : 'Câștigători noi'} />}
        <span className="home-card-text">
          <small>{c.kicker}</small>
          <strong>{c.title}</strong>
          <em>{c.tag}</em>
          <span className="home-card-cta">{c.to === '/shop' ? (ru ? 'Купить алмазы' : 'Cumpără diamante') : (ru ? 'Играть' : 'Joacă acum')}<ChevronRight className="h-4 w-4" /></span>
        </span>
      </Link>)}
    </div>
    <div className="home-cards-dots">
      {cards.map((c, i) => <button key={c.to} type="button" onClick={() => go(i)} aria-label={c.kicker} aria-current={i === index} className={i === index ? 'is-active' : ''} />)}
    </div>
  </div>;
}
