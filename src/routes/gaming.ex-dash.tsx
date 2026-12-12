import { createFileRoute, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { recordGamePlay } from '@/lib/game-plays.functions';
import { refreshPrizeQueries } from '@/lib/prize-rewards';
import { finishDash, getDashStatus, startDash, type DashResult } from '@/lib/dash.functions';
import { DASH, DASH_GOAL, DASH_HZ, DASH_MAX_EVENTS, DASH_MAX_TICKS, DASH_PRIZE, createDash, dashScoreText, replayDash, stepDash, type DashEvent, type DashState } from '@/game/dash/sim';
import type { DashView } from '@/game/dash/render3d';
import { createRenderBlend } from '@/game/render-blend';
import { closeDashSound, dashSound } from '@/game/dash/audio';
import '@/game/dash/dash.css';

export const Route = createFileRoute('/gaming/ex-dash')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX Penguin Dash | EX GAMING' },
      { name: 'description', content: 'EX Penguin Dash: pinguinul aleargă pe pârtie, strânge diamante și ocolește oamenii de zăpadă. La 15.000 de puncte primești 210 diamante. O încercare pe zi.' },
      { property: 'og:title', content: 'EX Penguin Dash | EX GAMING' },
      { property: 'og:description', content: 'Aleargă cu pinguinul pe trei benzi: 15.000 de puncte aduc 210 diamante în portofel.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ExDashPage,
});

type Phase = 'ready' | 'starting' | 'armed' | 'playing' | 'paused' | 'saving' | 'failed' | 'done';
type Move = -1 | 1;
const STEP = 1000 / DASH_HZ;
const MUTE_KEY = 'exg:dash-muted';
const ICE = [0x7dd3fc, 0xffffff, 0x38bdf8], SNOW = [0xffffff, 0xdbeafe, 0xbae6fd];

function waitText(nextAt: string | null, offset: number, now: number, ru: boolean) {
  if (!nextAt) return null;
  const left = new Date(nextAt).getTime() - (now + offset);
  if (!(left > 0)) return null;
  const total = Math.max(1, Math.round(left / 60_000)), h = Math.floor(total / 60), m = total % 60;
  return ru ? `${h} ч ${m} мин` : `${h} h ${m} min`;
}
const livesText = (lives: number, total: number = DASH.lives) => '❤️'.repeat(Math.max(0, lives)) + '🤍'.repeat(Math.max(0, total - lives));

function ExDashPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (ro: string, r: string) => (ru ? r : ro);
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const trackPlay = useServerFn(recordGamePlay), readStatus = useServerFn(getDashStatus), begin = useServerFn(startDash), finish = useServerFn(finishDash);
  const status = useQuery({ queryKey: ['dash-status', userId], queryFn: () => readStatus(), enabled: !!userId, staleTime: 0, refetchOnWindowFocus: false });

  const [phase, setPhaseState] = useState<Phase>('ready');
  const [result, setResult] = useState<DashResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [realRun, setRealRun] = useState(false);
  const [muted, setMuted] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const stageRef = useRef<HTMLDivElement>(null), canvasRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef<HTMLDivElement>(null), barRef = useRef<HTMLElement>(null), livesRef = useRef<HTMLSpanElement>(null), gemsRef = useRef<HTMLSpanElement>(null), pillRef = useRef<HTMLDivElement>(null);
  const game = useRef<DashState>(createDash(1));
  const events = useRef<DashEvent[]>([]), moves = useRef<Move[]>([]), jumpWait = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number; side: Move; used: boolean }>());
  const session = useRef<string | null>(null), mutedRef = useRef(false), marks = useRef(0), seed = useRef(1);
  mutedRef.current = muted;

  useEffect(() => { try { setMuted(window.localStorage.getItem(MUTE_KEY) === '1'); } catch { /* storage is optional */ } }, []);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (userId) void trackPlay({ data: { game: 'ex-dash' } }).then(() => queryClient.invalidateQueries({ queryKey: ['game-play-counts'] })).catch(() => undefined);
  }, [userId, trackPlay, queryClient]);
  useEffect(() => () => closeDashSound(), []);

  const sound = useCallback((kind: Parameters<typeof dashSound>[0]) => { if (!mutedRef.current) dashSound(kind); }, []);

  const save = useCallback(async () => {
    const id = session.current;
    if (!id) return;
    setPhase('saving');
    try {
      const saved = await finish({ data: { id, ticks: game.current.tick, events: events.current } });
      setResult(saved); setPhase('done');
      void status.refetch();
      if (saved.prize) void refreshPrizeQueries(queryClient, userId);
    } catch { setPhase('failed'); }
  }, [finish, queryClient, setPhase, status, userId]);
  const saveRef = useRef(save); saveRef.current = save;

  // One loop draws every frame and advances the rules in fixed 1/60 s steps, never faster than real time.
  useEffect(() => {
    const canvas = canvasRef.current, stage = stageRef.current;
    if (!canvas || !stage) return;
    let raf = 0, last = performance.now(), acc = 0, view: DashView | null = null, gone = false, ready = false;
    const observer = new ResizeObserver(() => view?.resize());
    observer.observe(stage);
    // Rules stay at 60 steps a second; the picture is blended between steps for 90-144 Hz screens.
    const blend = createRenderBlend<DashState>(['dist', 'air'], 120, { air: 1.5 });
    const frame = (time: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, time - last); last = time;
      const s = game.current;
      if (phaseRef.current === 'playing') {
        acc += dt;
        while (acc >= STEP && !s.dead && !s.won) {
          acc -= STEP;
          const full = events.current.length >= DASH_MAX_EVENTS - 2 || s.tick >= DASH_MAX_TICKS - 1;
          let move: -1 | 0 | 1 = 0, jump = false;
          const want = moves.current.shift();
          if (want && !full) { const lane = s.lane + want; if (lane >= 0 && lane < DASH.lanes) { move = want; events.current.push([s.tick + 1, want < 0 ? 1 : 2]); } }
          if (jumpWait.current > 0) { jumpWait.current -= 1; if (!full && s.air === 0) { jump = true; jumpWait.current = 0; events.current.push([s.tick + 1, 3]); } }
          blend.mark(s);
          stepDash(s, move, jump);
          if (s.hit === 1) { sound('gem'); view?.burst(7, ICE, 3); }
          else if (s.hit === 2) { sound('heart'); view?.burst(20, [0xfb7185, 0xffffff, 0xfda4af], 4); }
          else if (s.hit === 3) { sound('jump'); view?.burst(8, SNOW, 2.4); }
          else if (s.hit === 5) sound('lane');
          else if (s.hit === 4) {
            sound(s.dead ? 'over' : 'crash'); view?.burst(34, SNOW, 5); view?.shake();
            try { navigator.vibrate?.(70); } catch { /* optional */ }
            const pill = pillRef.current;
            if (pill) { pill.classList.remove('is-hurt'); void pill.offsetWidth; pill.classList.add('is-hurt'); }
          }
          const mark = Math.floor(s.score / 500);
          if (mark !== marks.current && !s.dead) {
            marks.current = mark; sound('point');
            const el = scoreRef.current;
            if (el) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
          }
          if (s.won) { sound('win'); view?.burst(90, [0xfde68a, 0x7dd3fc, 0xffffff, 0xc084fc], 6); }
          if (s.tick >= DASH_MAX_TICKS && !s.won) s.dead = true;
        }
        if (scoreRef.current) scoreRef.current.textContent = dashScoreText(s.score);
        if (barRef.current) barRef.current.style.height = `${Math.min(100, (s.score / DASH_GOAL) * 100)}%`;
        if (livesRef.current) livesRef.current.textContent = livesText(s.lives, s.extreme ? 2 : 3);
        if (gemsRef.current) gemsRef.current.textContent = String(s.gems);
        if (s.dead || s.won) void saveRef.current();
      } else { acc = 0; blend.rest(); }
      if (view && phaseRef.current !== 'paused') {
        view.draw(blend.view(s, acc / STEP), time, s.tick === 0);
        if (!ready) { ready = true; stage.dataset['sceneReady'] = 'true'; }
      }
    };
    // The 3D scene is loaded in the browser only.
    void import('@/game/dash/render3d').then((m) => {
      if (gone) return;
      try { view = m.createDashView(canvas); } catch { setNoGl(true); }
    }).catch(() => setNoGl(true));
    raf = requestAnimationFrame(frame);
    const hidden = () => { if (document.hidden && phaseRef.current === 'playing') { pointers.current.clear(); moves.current = []; jumpWait.current = 0; setPhase('paused'); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { gone = true; cancelAnimationFrame(raf); observer.disconnect(); document.removeEventListener('visibilitychange', hidden); view?.dispose(); };
  }, [setPhase, sound]);

  // Dev-only hook for automated checks: loads a recorded run and sends it for the normal server verification.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = { state: () => game.current, phase: () => phaseRef.current, seed: () => seed.current,
      finish: (inputs: DashEvent[], ticks: number) => { events.current = inputs; game.current = replayDash(seed.current, inputs, ticks, game.current.extreme ? 2 : 0); return saveRef.current(); } };
    (window as unknown as { __dash?: typeof hook }).__dash = hook;
    return () => { delete (window as unknown as { __dash?: typeof hook }).__dash; };
  }, []);

  /** Returns true when the touch only started or resumed the run and must not steer. */
  const wake = useCallback(() => {
    const p = phaseRef.current;
    if (p === 'paused' || p === 'armed') { setPhase('playing'); return true; }
    return false;
  }, [setPhase]);
  const shift = useCallback((m: Move) => { if (phaseRef.current === 'playing' && moves.current.length < 3) moves.current.push(m); }, []);
  // A jump asked a moment before landing still happens on landing.
  const hop = useCallback(() => { if (phaseRef.current === 'playing') jumpWait.current = 9; }, []);

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const woke = wake();
    if (!woke && phaseRef.current !== 'playing') return;
    const box = e.currentTarget.getBoundingClientRect();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, side: e.clientX < box.left + box.width / 2 ? -1 : 1, used: woke });
  };
  const move = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p || p.used) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (dy < -30 && -dy > Math.abs(dx)) { p.used = true; hop(); }
    else if (Math.abs(dx) > 30) { p.used = true; shift(dx < 0 ? -1 : 1); }
  };
  // A plain tap moves one lane toward the side that was touched.
  const up = (e: React.PointerEvent) => { const p = pointers.current.get(e.pointerId); pointers.current.delete(e.pointerId); if (p && !p.used) shift(p.side); };
  const cancel = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      const left = e.code === 'ArrowLeft' || e.code === 'KeyA', right = e.code === 'ArrowRight' || e.code === 'KeyD', jump = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
      if (!left && !right && !jump) return;
      e.preventDefault();
      if (e.repeat || wake()) return;
      if (left) shift(-1); else if (right) shift(1); else hop();
    };
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  }, [hop, shift, wake]);

  const start = async () => {
    if (phaseRef.current !== 'ready') return;
    setPhase('starting'); setNotice(null);
    try {
      const granted = await begin();
      if (!granted.allowed || !granted.id) {
        setNextAt(granted.nextAt);
        setNotice(granted.closed ? L('Jocul este închis acum.', 'Игра сейчас закрыта.') : L('Ai jucat deja astăzi. Revino mâine.', 'Сегодня ты уже играл. Возвращайся завтра.'));
        setPhase('ready'); void status.refetch();
        return;
      }
      session.current = granted.id; setNextAt(granted.nextAt); setRealRun(granted.realPrizes);
      seed.current = granted.seed;
      game.current = createDash(granted.seed, granted.rulesVersion);
      events.current = []; pointers.current.clear(); moves.current = []; jumpWait.current = 0; marks.current = 0;
      if (scoreRef.current) scoreRef.current.textContent = dashScoreText(0);
      if (barRef.current) barRef.current.style.height = '0%';
      setPhase('armed');
    } catch {
      setNotice(L('Jocul nu a pornit. Verifică internetul și încearcă din nou.', 'Игра не запустилась. Проверь интернет и попробуй снова.'));
      setPhase('ready');
    }
  };

  const toggleMute = () => setMuted((m) => { try { window.localStorage.setItem(MUTE_KEY, m ? '0' : '1'); } catch { /* optional */ } return !m; });
  const offset = status.data ? new Date(status.data.serverNow).getTime() - status.dataUpdatedAt : 0;
  const wait = waitText(nextAt ?? status.data?.nextAt ?? null, offset, now, ru);
  const best = Math.max(status.data?.best ?? 0, result?.score ?? 0);
  const live = status.data?.realPrizes === true;
  const missing = Math.max(0, DASH_GOAL - (result?.score ?? 0));
  const inGame = phase === 'armed' || phase === 'playing' || phase === 'paused';

  return <main className="dash-page" onContextMenu={(e) => e.preventDefault()}>
    <GameClosedNotice game="ex-dash" />
    <div ref={stageRef} className="dash-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={cancel}>
      <canvas ref={canvasRef} aria-label={L('Pinguinul aleargă pe pârtia cu trei benzi', 'Пингвин бежит по трассе с тремя дорожками')} />
      <header className="dash-top" onPointerDown={(e) => e.stopPropagation()}>
        <Link to="/gaming" className="dash-icon" aria-label={L('Înapoi la jocuri', 'Назад к играм')}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
        <div className="dash-hud">
          <div ref={scoreRef} className="dash-score" aria-live="off" data-testid="dash-score">00000</div>
          <div className="dash-hi">{L('RECORD', 'РЕКОРД')} <b>{dashScoreText(best)}</b></div>
        </div>
        <button type="button" className="dash-icon" onClick={toggleMute} aria-label={muted ? L('Pornește sunetul', 'Включить звук') : L('Oprește sunetul', 'Выключить звук')}>{muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}</button>
      </header>
      <div className="dash-climb" aria-hidden><i ref={barRef} /><b>💎</b><span>{DASH_PRIZE}</span></div>
      {inGame && <div ref={pillRef} className="dash-spare is-on" data-testid="dash-lives"><span ref={livesRef}>{livesText(game.current.lives, game.current.extreme ? 2 : 3)}</span><span>💎 <span ref={gemsRef}>0</span></span></div>}
      {phase === 'armed' && <div className="dash-tap">{L('ATINGE CA SĂ PORNEȘTI', 'НАЖМИ, ЧТОБЫ НАЧАТЬ')}</div>}
      {phase === 'paused' && <div className="dash-tap">{L('PAUZĂ · ATINGE CA SĂ CONTINUI', 'ПАУЗА · НАЖМИ, ЧТОБЫ ПРОДОЛЖИТЬ')}</div>}
    </div>

    {(phase === 'ready' || phase === 'starting') && <div className="dash-panel">
      <section className="dash-card">
        <h2>EX PENGUIN DASH</h2>
        <p>{L('Pinguinul aleargă singur pe pârtie. Tu îl treci de pe o bandă pe alta, strângi diamante și îl ții în viață până la premiu.', 'Пингвин сам бежит по трассе. Переводи его с дорожки на дорожку, собирай алмазы и сохрани его до приза.')}</p>
        <ul className="dash-how">
          <li><span>↔️</span><span>{L('Atinge stânga sau dreapta (ori glisează) ca să schimbi banda.', 'Нажми слева или справа (или проведи), чтобы сменить дорожку.')}</span></li>
          <li><span>⬆️</span><span>{L('Glisează în sus ca să sari peste bușteanul de gheață.', 'Проведи вверх, чтобы перепрыгнуть ледяное бревно.')}</span></li>
          <li><span>⛄</span><span>{L('Ocolește oamenii de zăpadă și țepii de gheață. Ai 2 inimi; diamantele arată drumul liber.', 'Обходи снеговиков и ледяные шипы. У тебя 2 сердца; алмазы показывают свободный путь.')}</span></li>
        </ul>
        <div className="dash-prize">15 000 = {DASH_PRIZE} 💎</div>
        <div className="dash-chips">
          <span>{L('DIFICULTATE EXTREMĂ', 'ЭКСТРЕМАЛЬНАЯ СЛОЖНОСТЬ')}</span>
          <span>{L('1 încercare pe zi', '1 попытка в день')}</span>
          <span>{L('Record', 'Рекорд')}: {dashScoreText(best)}</span>
          {status.data && !live && <span>{L('Mod de probă · fără premii', 'Пробный режим · без призов')}</span>}
        </div>
        {notice && <p role="alert">{notice}</p>}
        {noGl && <p role="alert">{L('Acest telefon nu a putut porni grafica 3D a jocului.', 'Этот телефон не смог запустить 3D-графику игры.')}</p>}
        {wait ? <button type="button" className="dash-go" disabled>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</button>
          : <button type="button" className="dash-go" disabled={phase === 'starting' || !status.data || noGl} onClick={() => void start()}>{phase === 'starting' || status.isPending ? L('Se pregătește…', 'Подготовка…') : 'START'}</button>}
        {status.isError && <p role="alert">{L('Jocul nu a putut fi verificat.', 'Не удалось проверить игру.')} <button type="button" className="underline" onClick={() => void status.refetch()}>{L('Reîncearcă', 'Повторить')}</button></p>}
        <Link to="/gaming" className="dash-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}

    {(phase === 'saving' || phase === 'failed' || phase === 'done') && <div className="dash-panel">
      <section className="dash-card" role="status">
        {phase === 'saving' && <><h2>{L('Se verifică scorul…', 'Проверяем счёт…')}</h2><div className="dash-final">{dashScoreText(game.current.score)}</div></>}
        {phase === 'failed' && <><h2>{L('Scorul nu a fost trimis', 'Счёт не отправлен')}</h2><div className="dash-final">{dashScoreText(game.current.score)}</div>
          <p>{L('Verifică internetul și trimite din nou. Nu închide pagina, altfel scorul se pierde.', 'Проверь интернет и отправь снова. Не закрывай страницу, иначе счёт пропадёт.')}</p>
          <button type="button" className="dash-go" onClick={() => void save()}>{L('Trimite din nou', 'Отправить снова')}</button></>}
        {phase === 'done' && result && <>
          <h2>{result.prize ? L('AI CÂȘTIGAT!', 'ТЫ ВЫИГРАЛ!') : result.score >= DASH_GOAL ? L('AI AJUNS LA FINAL!', 'ТЫ НА ФИНИШЕ!') : L('AI RĂMAS FĂRĂ INIMI', 'СЕРДЦА ЗАКОНЧИЛИСЬ')}</h2>
          <div className="dash-final">{dashScoreText(result.score)}</div>
          {result.prize ? <><div className="dash-prize">+{DASH_PRIZE} 💎</div><p>{L('Diamantele au intrat în portofelul tău.', 'Алмазы уже в твоём кошельке.')}</p></>
            : !result.verified ? <p>{L('Scorul nu a putut fi confirmat, așa că nu a fost înregistrat.', 'Счёт не удалось подтвердить, поэтому он не засчитан.')}</p>
            : result.score >= DASH_GOAL ? <p>{result.test || !realRun ? L('Jocul este în mod de probă, deci fără premiu de data aceasta.', 'Игра в пробном режиме, поэтому в этот раз без приза.') : L('Premiul pentru ultimele 24 de ore a fost deja primit.', 'Приз за последние 24 часа уже получен.')}</p>
            : <p>{L(`Îți mai lipseau ${missing.toLocaleString('ro-RO')} puncte până la ${DASH_PRIZE} 💎.`, `До ${DASH_PRIZE} 💎 не хватило ${missing.toLocaleString('ru-RU')} очков.`)}</p>}
          {wait && <div className="dash-chips"><span>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</span></div>}
          {!wait && <button type="button" className="dash-go" onClick={() => { setResult(null); setPhase('ready'); }}>{L('Joacă din nou', 'Играть снова')}</button>}
        </>}
        <Link to="/gaming" className="dash-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}
  </main>;
}
