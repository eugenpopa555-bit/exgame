import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Flame, MoveHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useI18n } from '@/lib/i18n';
import { ACTIVITY_FLAME_DELAY, activityJourneyGuideKey, activitySwipePage } from '@/lib/activity-journey';
import flame from '@/assets/activity-flame.png';
import greeting from '@/assets/activity-flame-waving-full.mp4.asset.json';

export function ActivityJourney({ children, userId, streak, loaded, onBack }: {
  children: ReactNode; userId: string | null; streak: number; loaded: boolean; onBack: () => void;
}) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const [page, setPage] = useState(0);
  const [guide, setGuide] = useState(false);
  const [skip, setSkip] = useState(false);
  const interacted = useRef(false);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const key = activityJourneyGuideKey(userId ?? '');
  const video = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update(); preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const sync = () => {
      const player = video.current;
      if (!player) return;
      if (page !== 1 || guide || reducedMotion || document.visibilityState !== 'visible') player.pause();
      else void player.play().catch(() => setVideoFailed(true));
    };
    sync(); document.addEventListener('visibilitychange', sync);
    return () => { document.removeEventListener('visibilitychange', sync); video.current?.pause(); };
  }, [page, guide, reducedMotion]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (interacted.current) return;
      setPage(1);
      try { setGuide(localStorage.getItem(key) !== 'done'); } catch { setGuide(true); }
    }, ACTIVITY_FLAME_DELAY);
    return () => window.clearTimeout(timer);
  }, [key]);
  const go = (next: number) => { interacted.current = true; setPage(next); };
  return <div className="activity-journey fixed inset-0 z-[65] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label={L('Calendar de activitate', 'Календарь активности')}>
    <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
      <Button variant="outline" size="icon" aria-label={L('Înapoi', 'Назад')} onClick={() => page === 1 ? go(0) : onBack()}><ArrowLeft /></Button>
      <h1 className="min-w-0 flex-1 text-lg">{page === 0 ? L('Calendar de activitate', 'Календарь активности') : L('Flacăra ta', 'Твоё пламя')}</h1>
      <Button variant="ghost" size="icon" aria-label={page === 0 ? L('Vezi flacăra', 'Открыть пламя') : L('Vezi calendarul', 'Открыть календарь')} onClick={() => go(page === 0 ? 1 : 0)}>{page === 0 ? <Flame className="text-gold" /> : <CalendarDays />}</Button>
    </header>
    <div className="activity-journey-viewport min-h-0 flex-1 overflow-hidden"
      onPointerDown={e => { if (!guide && e.isPrimary) pointer.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={e => { const start = pointer.current; pointer.current = null; if (!start || guide) return; const next = activitySwipePage(page, e.clientX - start.x, e.clientY - start.y); if (next !== page) go(next); }}
      onPointerCancel={() => { pointer.current = null; }}>
      <div className={`activity-journey-track ${page === 1 ? 'activity-journey-flame' : ''}`}>
        <section className="activity-journey-page" inert={page !== 0} aria-hidden={page !== 0}>{children}</section>
        <section className="activity-journey-page activity-flame-page" inert={page !== 1} aria-hidden={page !== 1}>
          <div className="activity-flame-content">
            <p className="text-xl font-display">{L('Salut! 👋', 'Привет! 👋')}</p>
            <div className="activity-flame-mascot">
              {reducedMotion || videoFailed ? <img src={flame} alt={L('Flacără prietenoasă care salută', 'Дружелюбное пламя приветствует тебя')} width={1024} height={1024} draggable={false} /> : <video ref={video} src={greeting.url} poster={flame} muted loop playsInline preload="auto" disablePictureInPicture aria-label={L('Flacăra sare și salută cu mâna', 'Пламя прыгает и машет рукой')} onError={() => setVideoFailed(true)} />}
            </div>
            {loaded ? <><strong className="activity-flame-count font-display text-gold">{streak}</strong><p className="text-base text-muted-foreground">{streak === 1 ? L('zi activă consecutivă', 'активный день подряд') : L('zile active consecutive', 'активных дней подряд')}</p><div className="activity-flame-milestones" aria-label={L('Progres spre 7 zile', 'Прогресс до 7 дней')}>{Array.from({ length: 7 }, (_, i) => <span key={i} className={i < streak ? 'activity-flame-day-done' : ''}>{i + 1}</span>)}</div></> : <p className="text-muted-foreground">{L('Se verifică activitatea…', 'Проверяем активность…')}</p>}
            <Button variant="ghost" onClick={() => go(0)} className="gap-2"><CalendarDays className="h-4 w-4" />{L('Calendarul meu', 'Мой календарь')}<ArrowLeft className="h-4 w-4" /></Button>
          </div>
        </section>
      </div>
    </div>
    <footer className="flex shrink-0 items-center justify-center gap-4 border-t border-border pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3">
      {[0, 1].map(i => <Button key={i} variant="ghost" size="icon" aria-label={i === 0 ? L('Calendar', 'Календарь') : L('Flacără', 'Пламя')} aria-pressed={page === i} onClick={() => go(i)} className="h-7 w-7"><span className={`activity-journey-dot ${page === i ? 'activity-journey-dot-active' : ''}`} /></Button>)}
    </footer>
    {guide && <div className="activity-journey-guide" role="dialog" aria-modal="true" aria-label={L('Ghid glisare', 'Подсказка перелистывания')}><div className="w-full max-w-sm space-y-5 rounded-lg border border-border bg-background p-5 text-center">
      <MoveHorizontal className="social-swipe-hand mx-auto h-10 w-10 text-gold" />
      <h2 className="text-lg">{L('Calendar ↔ Flacăra ta', 'Календарь ↔ Твоё пламя')}</h2>
      <p className="text-sm text-muted-foreground">{L('Trage spre stânga pentru flacără și spre dreapta pentru calendar. Poți schimba pagina și apăsând punctele de jos.', 'Проведи влево к пламени, вправо — к календарю. Можно также нажать на точки внизу.')}</p>
      <label className="flex items-center justify-center gap-2 text-sm"><Checkbox checked={skip} onCheckedChange={v => setSkip(v === true)} />{L('Nu-mi mai arăta acest ghid', 'Больше не показывать')}</label>
      <Button className="w-full gap-2" onClick={() => { if (skip) { try { localStorage.setItem(key, 'done'); } catch {} } setGuide(false); }}>{L('Am înțeles', 'Понятно')}<ArrowRight className="h-4 w-4" /></Button>
    </div></div>}
  </div>;
}