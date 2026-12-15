import { startVisibleFrames, writeHudText, writeHudProgress } from '@/game/render-loop';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Lock, LockOpen, Volume2, VolumeX } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { recordGamePlay } from '@/lib/game-plays.functions';
import { refreshPrizeQueries } from '@/lib/prize-rewards';
import { finishSwing, getSwingStatus, startSwing, swingAutopilot, type SwingResult } from '@/lib/swing.functions';
import { BALANCED_SWING, SWING_RULES, swingRules, SWING, SWING_GOAL, SWING_HZ, SWING_MAX_EVENTS, SWING_MAX_TICKS, SWING_PRIZE, createSwing, replaySwing, stepSwing, swingScoreText, type SwingEvent, type SwingState } from '@/game/swing/sim';
import type { SwingView } from '@/game/swing/render3d';
import { createRenderBlend } from '@/game/render-blend';
import { closeSwingSound, swingSound } from '@/game/swing/audio';
import '@/game/swing/swing.css';

export const Route = createFileRoute('/gaming/ex-swing')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX Dragon Swing | EX GAMING' },
      { name: 'description', content: 'EX Dragon Swing: dragonul se leagănă cu frânghia de lumină din cristal în cristal deasupra prăpastiei. La 15.000 de puncte primești 210 diamante. O încercare pe zi.' },
      { property: 'og:title', content: 'EX Dragon Swing | EX GAMING' },
      { property: 'og:description', content: 'Leagănă dragonul din cristal în cristal și dezlănțuie Furia dragonului: 15.000 de puncte aduc 210 diamante în portofel.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ExSwingPage,
});

type Phase = 'ready' | 'starting' | 'planning' | 'armed' | 'playing' | 'paused' | 'saving' | 'failed' | 'done';
const STEP = 1000 / SWING_HZ;
const MUTE_KEY = 'exg:swing-muted';
const ICE = [0x7dd3fc, 0xffffff, 0x38bdf8], FIRE = [0xfde047, 0xfb923c, 0xef4444, 0xffffff], DUST = [0xf0abfc, 0xffffff, 0xc084fc];

function waitText(nextAt: string | null, offset: number, now: number, ru: boolean) {
  if (!nextAt) return null;
  const left = new Date(nextAt).getTime() - (now + offset);
  if (!(left > 0)) return null;
  const total = Math.max(1, Math.round(left / 60_000)), h = Math.floor(total / 60), m = total % 60;
  return ru ? `${h} ч ${m} мин` : `${h} h ${m} min`;
}
const livesText = (lives: number, total: number = SWING.lives) => '❤️'.repeat(Math.max(0, lives)) + '🤍'.repeat(Math.max(0, total - lives));

function ExSwingPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (ro: string, r: string) => (ru ? r : ro);
  const { userId, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const trackPlay = useServerFn(recordGamePlay), readStatus = useServerFn(getSwingStatus), begin = useServerFn(startSwing), finish = useServerFn(finishSwing), unlock = useServerFn(swingAutopilot);
  const status = useQuery({ queryKey: ['swing-status', userId], queryFn: () => readStatus(), enabled: !!userId, staleTime: 0, refetchOnWindowFocus: false });

  const [phase, setPhaseState] = useState<Phase>('ready');
  const [result, setResult] = useState<SwingResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [realRun, setRealRun] = useState(false);
  const [muted, setMuted] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  /** Owner-only autopilot: the lock form, the accepted code and the planning progress. */
  const [lockOpen, setLockOpen] = useState(false), [code, setCode] = useState(''), [pilotCode, setPilotCode] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null), [lockBusy, setLockBusy] = useState(false), [planned, setPlanned] = useState(0);
  /** The planned finger inputs the autopilot plays back, and how many of them were already applied. */
  const auto = useRef<{ events: SwingEvent[]; at: number } | null>(null), planGone = useRef(false);
  useEffect(() => { planGone.current = false; return () => { planGone.current = true; }; }, []);
  const planRef = useRef<(seed: number, version: number) => Promise<SwingEvent[] | null>>(async () => null);

  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const stageRef = useRef<HTMLDivElement>(null), canvasRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef<HTMLDivElement>(null), barRef = useRef<HTMLElement>(null), livesRef = useRef<HTMLSpanElement>(null), gemsRef = useRef<HTMLSpanElement>(null), pillRef = useRef<HTMLDivElement>(null);
  const furyRef = useRef<HTMLElement>(null), shoutRef = useRef<HTMLDivElement>(null);
  const game = useRef<SwingState>(createSwing(-2, SWING_RULES));
  const events = useRef<SwingEvent[]>([]);
  /** Fingers and keys that are down now, and what the rules were last told. */
  const fingers = useRef(new Set<number>()), keyDown = useRef(false), told = useRef(false);
  const session = useRef<string | null>(null), mutedRef = useRef(false), marks = useRef(0), seed = useRef(1);
  mutedRef.current = muted;

  useEffect(() => { try { setMuted(window.localStorage.getItem(MUTE_KEY) === '1'); } catch { /* storage is optional */ } }, []);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (userId) void trackPlay({ data: { game: 'ex-swing' } }).then(() => queryClient.invalidateQueries({ queryKey: ['game-play-counts'] })).catch(() => undefined);
  }, [userId, trackPlay, queryClient]);
  useEffect(() => () => closeSwingSound(), []);

  const sound = useCallback((kind: Parameters<typeof swingSound>[0]) => { if (!mutedRef.current) swingSound(kind); }, []);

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
    let last = performance.now(), acc = 0, view: SwingView | null = null, gone = false, ready = false;
    const observer = new ResizeObserver(() => view?.resize());
    observer.observe(stage);
    const hurt = () => {
      view?.shake();
      try { navigator.vibrate?.(70); } catch { /* optional */ }
      const pill = pillRef.current;
      if (pill) { pill.classList.remove('is-hurt'); void pill.offsetWidth; pill.classList.add('is-hurt'); }
    };
    // Rules stay at 60 steps a second; the picture is blended between steps for 90-144 Hz screens.
    const blend = createRenderBlend<SwingState>(['x', 'y']);
    const frame = (time: number) => {
      const dt = Math.max(0, Math.min(100, time - last)); last = time;
      const s = game.current;
      if (phaseRef.current === 'playing') {
        acc += dt;
        while (acc >= STEP && !s.dead && !s.won) {
          acc -= STEP;
          const plan = auto.current;
          if (plan) {
            // The autopilot's inputs are already the recording; they are only played back here.
            for (let e = plan.events[plan.at]; e && e[0] <= s.tick + 1; e = plan.events[++plan.at]) told.current = e[1] === 1;
          } else {
            const want = fingers.current.size > 0 || keyDown.current;
            // When the recording is full the last told state stays, so the replay still matches.
            if (want !== told.current && events.current.length < SWING_MAX_EVENTS) { told.current = want; events.current.push([s.tick + 1, want ? 1 : 0]); }
          }
          blend.mark(s);
          stepSwing(s, told.current);
          if (s.hit === 1) { sound('gem'); view?.burst(7, ICE, 4); }
          else if (s.hit === 2) { sound('heart'); view?.burst(22, [0xfb7185, 0xffffff, 0xfda4af], 5); }
          else if (s.hit === 3) { sound('hook'); view?.burst(6, ICE, 3); }
          else if (s.hit === 5) sound('release');
          else if (s.hit === 4) { sound(s.dead ? 'over' : 'crash'); view?.burst(36, [0xf43f5e, 0xffffff, 0xfb923c], 7); hurt(); }
          else if (s.hit === 6) { sound(s.dead ? 'over' : 'fall'); view?.burst(40, DUST, 8); hurt(); }
          else if (s.hit === 7) {
            sound('fury'); view?.burst(70, FIRE, 9); view?.shake();
            const el = shoutRef.current;
            if (el) { el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on'); }
          }
          else if (s.hit === 8) sound('calm');
          else if (s.hit === 9) { sound('break'); view?.burst(24, [0xfdba74, 0xffffff, 0xea580c], 6); }
          else if (s.hit === 10) { sound('smash'); view?.burst(30, FIRE, 8); }
          const mark = Math.floor(s.score / 500);
          if (mark !== marks.current && !s.dead) {
            marks.current = mark; sound('point');
            const el = scoreRef.current;
            if (el) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
          }
          if (s.won) { sound('win'); view?.burst(110, [0xfde68a, 0x7dd3fc, 0xffffff, 0xc084fc], 9); }
          if (s.tick >= SWING_MAX_TICKS && !s.won) s.dead = true;
        }
        writeHudText(scoreRef.current, swingScoreText(s.score));
        writeHudProgress(barRef.current, 'height', (s.score / SWING_GOAL) * 100);
        writeHudText(livesRef.current, livesText(s.lives, swingRules(s).lives));
        writeHudText(gemsRef.current, String(s.gems));
        if (furyRef.current) furyRef.current.style.width = `${Math.min(100, (s.fury > 0 ? s.fury / swingRules(s).furyTicks : s.charge / swingRules(s).furyNeed) * 100)}%`;
        stage.classList.toggle('is-fury', s.fury > 0);
        if (s.dead || s.won) void saveRef.current();
      } else { acc = 0; blend.rest(); }
      if (view && phaseRef.current !== 'paused') {
        view.draw(blend.view(s, acc / STEP), time, s.tick === 0);
        if (!ready) { ready = true; stage.dataset['sceneReady'] = 'true'; }
      }
    };
    // The 3D scene is loaded in the browser only.
    void import('@/game/swing/render3d').then((m) => {
      if (gone) return;
      try { view = m.createSwingView(canvas); } catch { setNoGl(true); }
    }).catch(() => setNoGl(true));
    const stopFrames = startVisibleFrames(frame, () => { last = performance.now(); acc = 0; });
    const hidden = () => { if (document.hidden && phaseRef.current === 'playing') { fingers.current.clear(); keyDown.current = false; setPhase('paused'); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { gone = true; stopFrames(); observer.disconnect(); document.removeEventListener('visibilitychange', hidden); view?.dispose(); };
  }, [setPhase, sound]);

  // Dev-only hook for automated checks: loads a recorded run and sends it for the normal server verification.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = { state: () => game.current, phase: () => phaseRef.current, seed: () => seed.current, held: () => told.current,
      /** Plans and plays the current armed attempt with the autopilot, without the owner's unlock (dev checks only). */
      auto: async () => { const plan = await planRef.current(seed.current, game.current.rulesVersion); if (plan) { events.current = plan; auto.current = { events: plan, at: 0 }; setPhase('playing'); } return !!plan; },
      finish: (inputs: SwingEvent[], ticks: number) => { events.current = inputs; game.current = replaySwing(seed.current, inputs, ticks, game.current.rulesVersion); return saveRef.current(); } };
    (window as unknown as { __swing?: typeof hook }).__swing = hook;
    return () => { delete (window as unknown as { __swing?: typeof hook }).__swing; };
  }, [setPhase]);

  /** The touch that starts or resumes the run already throws the rope. */
  const wake = useCallback(() => {
    const p = phaseRef.current;
    if (p === 'paused' || p === 'armed') setPhase('playing');
    return phaseRef.current === 'playing';
  }, [setPhase]);

  const down = (e: React.PointerEvent<HTMLDivElement>) => { if (wake()) fingers.current.add(e.pointerId); };
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); };

  useEffect(() => {
    const isKey = (e: KeyboardEvent) => e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
    const press = (e: KeyboardEvent) => { if (!isKey(e)) return; e.preventDefault(); if (!e.repeat && wake()) keyDown.current = true; };
    const release = (e: KeyboardEvent) => { if (isKey(e)) keyDown.current = false; };
    window.addEventListener('keydown', press); window.addEventListener('keyup', release);
    return () => { window.removeEventListener('keydown', press); window.removeEventListener('keyup', release); };
  }, [wake]);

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
      game.current = createSwing(granted.seed, granted.rulesVersion);
      events.current = []; fingers.current.clear(); keyDown.current = false; told.current = false; marks.current = 0; auto.current = null;
      writeHudText(scoreRef.current, swingScoreText(0));
      if (barRef.current) barRef.current.style.height = '0%';
      if (furyRef.current) furyRef.current.style.width = '0%';
      if (pilotCode && isAdmin) {
        // The server checks the role and the code again and marks this attempt as private.
        const granted2 = await unlock({ data: { code: pilotCode, id: granted.id } }).catch(() => null);
        if (granted2?.ok) {
          setPlanned(0); setPhase('planning');
          const plan = await planAttempt(granted.seed, granted.rulesVersion);
          if (planGone.current) return;
          if (plan) { events.current = plan; auto.current = { events: plan, at: 0 }; setPhase('playing'); return; }
          setNotice(L('Pilotul automat nu a găsit un drum sigur în acest joc. Joacă tu această încercare.', 'Автопилот не нашёл безопасный путь в этой игре. Сыграй эту попытку сам.'));
        }
      }
      setPhase('armed');
    } catch {
      setNotice(L('Jocul nu a pornit. Verifică internetul și încearcă din nou.', 'Игра не запустилась. Проверь интернет и попробуй снова.'));
      setPhase('ready');
    }
  };

  /** Plans the whole attempt in short slices, trying other search settings when one gets stuck. */
  const planAttempt = async (planSeed: number, version: number): Promise<SwingEvent[] | null> => {
    const m = await import('@/game/swing/autopilot');
    for (let variant = 0; variant < m.AUTOPILOT_VARIANTS; variant++) {
      const job = m.planSwingAttempt(planSeed, version, variant);
      for (;;) {
        const done = job.work(14);
        if (planGone.current) return null;
        if (done) { if (done.won) return done.events; break; }
        setPlanned(Math.min(99, Math.floor((job.progress() / SWING_GOAL) * 100)));
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }
    return null;
  };
  planRef.current = planAttempt;
  const submitCode = async () => {
    if (lockBusy) return;
    setLockBusy(true); setLockError(null);
    try {
      const r = await unlock({ data: { code } });
      if (r.ok) { setPilotCode(code); setLockOpen(false); setCode(''); }
      else setLockError(r.error === 'wrong_code' ? L('Cod greșit.', 'Неверный код.') : L('Nu este disponibil.', 'Недоступно.'));
    } catch { setLockError(L('Nu s-a putut verifica. Încearcă din nou.', 'Не удалось проверить. Попробуй ещё раз.')); }
    setLockBusy(false);
  };

  const toggleMute = () => setMuted((m) => { try { window.localStorage.setItem(MUTE_KEY, m ? '0' : '1'); } catch { /* optional */ } return !m; });
  const offset = status.data ? new Date(status.data.serverNow).getTime() - status.dataUpdatedAt : 0;
  const wait = waitText(nextAt ?? status.data?.nextAt ?? null, offset, now, ru);
  const best = Math.max(status.data?.best ?? 0, result?.score ?? 0);
  const live = status.data?.realPrizes === true;
  const missing = Math.max(0, SWING_GOAL - (result?.score ?? 0));
  const inGame = phase === 'armed' || phase === 'playing' || phase === 'paused';

  return <main className="swing-page" onContextMenu={(e) => e.preventDefault()}>
    <GameClosedNotice game="ex-swing" />
    <div ref={stageRef} className="swing-stage" onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      <canvas ref={canvasRef} aria-label={L('Dragonul se leagănă din cristal în cristal deasupra prăpastiei', 'Дракон качается от кристалла к кристаллу над пропастью')} />
      <header className="swing-top" onPointerDown={(e) => e.stopPropagation()}>
        <Link to="/gaming" className="swing-icon" aria-label={L('Înapoi la jocuri', 'Назад к играм')}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
        <div className="swing-hud">
          <div ref={scoreRef} className="swing-score" aria-live="off" data-testid="swing-score">00000</div>
          <div className="swing-hi">{L('RECORD', 'РЕКОРД')} <b>{swingScoreText(best)}</b></div>
          {inGame && <><div className="swing-fury" data-testid="swing-fury"><i ref={furyRef} /></div><div className="swing-fury-label">🔥 {L('FURIA DRAGONULUI', 'ЯРОСТЬ ДРАКОНА')}</div></>}
        </div>
        {isAdmin && (phase === 'ready' || phase === 'starting') && <button type="button" className="swing-icon swing-lock" data-on={pilotCode ? 'true' : undefined} onClick={() => { if (pilotCode) setPilotCode(null); else { setLockError(null); setLockOpen((o) => !o); } }} aria-label={pilotCode ? L('Oprește jocul automat', 'Выключить автоигру') : L('Joc automat', 'Автоигра')}>{pilotCode ? <LockOpen className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}</button>}
        <button type="button" className="swing-icon" onClick={toggleMute} aria-label={muted ? L('Pornește sunetul', 'Включить звук') : L('Oprește sunetul', 'Выключить звук')}>{muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}</button>
      </header>
      <div className="swing-climb" aria-hidden><i ref={barRef} /><b>💎</b><span>{SWING_PRIZE}</span></div>
      {inGame && <div ref={pillRef} className="swing-spare is-on" data-testid="swing-lives"><span ref={livesRef}>{livesText(game.current.lives, swingRules(game.current).lives)}</span><span>💎 <span ref={gemsRef}>0</span></span></div>}
      <div ref={shoutRef} className="swing-shout" aria-hidden>🔥 {L('FURIA DRAGONULUI!', 'ЯРОСТЬ ДРАКОНА!')}</div>
      {phase === 'armed' && <div className="swing-tap">{L('ȚINE APĂSAT CA SĂ ARUNCI FRÂNGHIA', 'ЗАЖМИ, ЧТОБЫ БРОСИТЬ ВЕРЁВКУ')}</div>}
      {phase === 'paused' && <div className="swing-tap">{L('PAUZĂ · ȚINE APĂSAT CA SĂ CONTINUI', 'ПАУЗА · ЗАЖМИ, ЧТОБЫ ПРОДОЛЖИТЬ')}</div>}
    </div>

    {(phase === 'ready' || phase === 'starting') && <div className="swing-panel">
      <section className="swing-card">
        <h2>EX DRAGON SWING</h2>
        <div className="swing-chips"><span>{L('DIFICULTATE EXTREMĂ', 'ЭКСТРЕМАЛЬНАЯ СЛОЖНОСТЬ')}</span></div>
        <p>{L('Dragonul zboară peste prăpastie agățat de o frânghie de lumină. Tu alegi clipa în care o aruncă și clipa în care îi dă drumul.', 'Дракон летит над пропастью на световой верёвке. Ты решаешь, когда её бросить и когда отпустить.')}</p>
        <ul className="swing-how">
          <li><span>👆</span><span>{L('Ține apăsat: frânghia se prinde de cristalul cu inel alb și dragonul se leagănă.', 'Зажми: верёвка цепляется за кристалл с белым кольцом, и дракон качается.')}</span></li>
          <li><span>🚀</span><span>{L('Ridică degetul când urcă: zboară înainte spre următorul cristal.', 'Отпусти на подъёме: он полетит вперёд к следующему кристаллу.')}</span></li>
          <li><span>🔥</span><span>{L(`${BALANCED_SWING.furyNeed} diamante la rând pornesc Furia dragonului: zboară ca o cometă și sparge tot.`, `${BALANCED_SWING.furyNeed} алмазов подряд включают Ярость дракона: он летит кометой и крушит всё.`)}</span></li>
          <li><span>💣</span><span>{L('Ai 2 inimi. Frânghia ajunge puțin mai departe, iar după o lovitură ai mai mult timp de protecție. Cristalele portocalii țin 0,7 secunde; Furia durează 2 secunde.', 'У тебя 2 сердца. Верёвка достаёт немного дальше, а после удара защита длится дольше. Оранжевые кристаллы держат 0,7 секунды; Ярость длится 2 секунды.')}</span></li>
        </ul>
        <div className="swing-prize">15 000 = {SWING_PRIZE} 💎</div>
        <div className="swing-chips">
          <span>{L('1 încercare pe zi', '1 попытка в день')}</span>
          <span>{L('Record', 'Рекорд')}: {swingScoreText(best)}</span>
          {status.data && !live && <span>{L('Mod de probă · fără premii', 'Пробный режим · без призов')}</span>}
        </div>
        {isAdmin && lockOpen && !pilotCode && <form className="swing-code" onSubmit={(e) => { e.preventDefault(); void submitCode(); }}>
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={12} autoComplete="off" aria-label={L('Cod', 'Код')} placeholder={L('Cod', 'Код')} />
          <button type="submit" disabled={lockBusy || !code}>OK</button>
        </form>}
        {isAdmin && lockError && lockOpen && <p role="alert">{lockError}</p>}
        {isAdmin && pilotCode && <div className="swing-chips"><span>🔓 {L('Joc automat pornit · vezi doar tu', 'Автоигра включена · видишь только ты')}</span></div>}
        {notice && <p role="alert">{notice}</p>}
        {noGl && <p role="alert">{L('Acest telefon nu a putut porni grafica 3D a jocului.', 'Этот телефон не смог запустить 3D-графику игры.')}</p>}
        {wait ? <button type="button" className="swing-go" disabled>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</button>
          : <button type="button" className="swing-go" disabled={phase === 'starting' || !status.data || noGl} onClick={() => void start()}>{phase === 'starting' || status.isPending ? L('Se pregătește…', 'Подготовка…') : 'START'}</button>}
        {status.isError && <p role="alert">{L('Jocul nu a putut fi verificat.', 'Не удалось проверить игру.')} <button type="button" className="underline" onClick={() => void status.refetch()}>{L('Reîncearcă', 'Повторить')}</button></p>}
        <Link to="/gaming" className="swing-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}

    {phase === 'planning' && <div className="swing-panel">
      <section className="swing-card" role="status">
        <h2>{L('Se pregătește jocul automat…', 'Готовим автоигру…')}</h2>
        <div className="swing-final">{planned}%</div>
        <p>{L('Durează până la un minut sau două. Nu închide pagina.', 'Это займёт минуту-две. Не закрывай страницу.')}</p>
      </section>
    </div>}

    {(phase === 'saving' || phase === 'failed' || phase === 'done') && <div className="swing-panel">
      <section className="swing-card" role="status">
        {phase === 'saving' && <><h2>{L('Se verifică scorul…', 'Проверяем счёт…')}</h2><div className="swing-final">{swingScoreText(game.current.score)}</div></>}
        {phase === 'failed' && <><h2>{L('Scorul nu a fost trimis', 'Счёт не отправлен')}</h2><div className="swing-final">{swingScoreText(game.current.score)}</div>
          <p>{L('Verifică internetul și trimite din nou. Nu închide pagina, altfel scorul se pierde.', 'Проверь интернет и отправь снова. Не закрывай страницу, иначе счёт пропадёт.')}</p>
          <button type="button" className="swing-go" onClick={() => void save()}>{L('Trimite din nou', 'Отправить снова')}</button></>}
        {phase === 'done' && result && <>
          <h2>{result.prize ? L('AI CÂȘTIGAT!', 'ТЫ ВЫИГРАЛ!') : result.score >= SWING_GOAL ? L('AI AJUNS LA FINAL!', 'ТЫ НА ФИНИШЕ!') : L('AI RĂMAS FĂRĂ INIMI', 'СЕРДЦА ЗАКОНЧИЛИСЬ')}</h2>
          <div className="swing-final">{swingScoreText(result.score)}</div>
          {result.prize ? <><div className="swing-prize">+{SWING_PRIZE} 💎</div><p>{L('Diamantele au intrat în portofelul tău.', 'Алмазы уже в твоём кошельке.')}</p></>
            : !result.verified ? <p>{L('Scorul nu a putut fi confirmat, așa că nu a fost înregistrat.', 'Счёт не удалось подтвердить, поэтому он не засчитан.')}</p>
            : result.score >= SWING_GOAL ? <p>{result.test || !realRun ? L('Jocul este în mod de probă, deci fără premiu de data aceasta.', 'Игра в пробном режиме, поэтому в этот раз без приза.') : L('Premiul pentru ultimele 24 de ore a fost deja primit.', 'Приз за последние 24 часа уже получен.')}</p>
            : <p>{L(`Îți mai lipseau ${missing.toLocaleString('ro-RO')} puncte până la ${SWING_PRIZE} 💎.`, `До ${SWING_PRIZE} 💎 не хватило ${missing.toLocaleString('ru-RU')} очков.`)}</p>}
          {wait && <div className="swing-chips"><span>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</span></div>}
          {!wait && <button type="button" className="swing-go" onClick={() => { setResult(null); setPhase('ready'); }}>{L('Joacă din nou', 'Играть снова')}</button>}
        </>}
        <Link to="/gaming" className="swing-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}
  </main>;
}
