import { startVisibleFrames, writeHudText, writeHudProgress } from '@/game/render-loop';
import { createFileRoute, Link } from '@tanstack/react-router';
import { createAdaptiveRenderRatio, gameRenderProfile } from '@/game/render-quality';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { recordGamePlay } from '@/lib/game-plays.functions';
import { refreshPrizeQueries } from '@/lib/prize-rewards';
import { finishRunner, getRunnerStatus, startRunner, type RunnerResult } from '@/lib/runner.functions';
import { RUNNER, RUNNER_GOAL, RUNNER_HZ, RUNNER_MAX_EVENTS, RUNNER_PRIZE, createRunner, replayRunner, runnerScoreText, stepRunner, type RunnerEvent, type RunnerState } from '@/game/runner/sim';
import { GROUND, VIEW_H, VIEW_W, burst, createFx, drawRunner, stepFx } from '@/game/runner/render';
import { createRenderBlend } from '@/game/render-blend';
import { closeRunnerSound, runnerSound } from '@/game/runner/audio';
import '@/game/runner/runner.css';

export const Route = createFileRoute('/gaming/ex-runner')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX Runner | EX GAMING' },
      { name: 'description', content: 'EX Runner: aleargă, sari peste cristale și ajungi la 10.000 de puncte pentru 110 diamante. O încercare pe zi.' },
      { property: 'og:title', content: 'EX Runner | EX GAMING' },
      { property: 'og:description', content: 'Jocul de alergare EX GAMING: 10.000 de puncte aduc 110 diamante în portofel.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ExRunnerPage,
});

type Phase = 'ready' | 'starting' | 'armed' | 'playing' | 'paused' | 'saving' | 'failed' | 'done';
const STEP = 1000 / RUNNER_HZ;
const MUTE_KEY = 'exg:runner-muted';

function waitText(nextAt: string | null, offset: number, now: number, ru: boolean) {
  if (!nextAt) return null;
  const left = new Date(nextAt).getTime() - (now + offset);
  if (!(left > 0)) return null;
  const total = Math.max(1, Math.round(left / 60_000)), h = Math.floor(total / 60), m = total % 60;
  return ru ? `${h} ч ${m} мин` : `${h} h ${m} min`;
}

function ExRunnerPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (ro: string, r: string) => (ru ? r : ro);
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const trackPlay = useServerFn(recordGamePlay), readStatus = useServerFn(getRunnerStatus), begin = useServerFn(startRunner), finish = useServerFn(finishRunner);
  const status = useQuery({ queryKey: ['runner-status', userId], queryFn: () => readStatus(), enabled: !!userId, staleTime: 0, refetchOnWindowFocus: false });

  const [phase, setPhaseState] = useState<Phase>('ready');
  const [result, setResult] = useState<RunnerResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [realRun, setRealRun] = useState(false);
  const [muted, setMuted] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const canvasRef = useRef<HTMLCanvasElement>(null), scoreRef = useRef<HTMLDivElement>(null), barRef = useRef<HTMLElement>(null);
  const game = useRef<RunnerState>(createRunner(1)), fx = useRef(createFx());
  const events = useRef<RunnerEvent[]>([]), inputs = useRef<(0 | 1)[]>([]), down = useRef(false);
  const session = useRef<string | null>(null), mutedRef = useRef(false), hundreds = useRef(0), seed = useRef(1);
  mutedRef.current = muted;

  useEffect(() => { try { setMuted(window.localStorage.getItem(MUTE_KEY) === '1'); } catch { /* storage is optional */ } }, []);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (userId) void trackPlay({ data: { game: 'ex-runner' } }).then(() => queryClient.invalidateQueries({ queryKey: ['game-play-counts'] })).catch(() => undefined);
  }, [userId, trackPlay, queryClient]);
  useEffect(() => () => closeRunnerSound(), []);

  const sound = useCallback((kind: Parameters<typeof runnerSound>[0]) => { if (!mutedRef.current) runnerSound(kind); }, []);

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
    const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // The picture starts at the device tier's ratio and steps down only after sustained slow frames.
    const quality = createAdaptiveRenderRatio({ setPixelRatio: (ratio: number) => {
      canvas.width = Math.round(VIEW_W * ratio);
      canvas.height = Math.round(VIEW_H * ratio);
    } }, window.devicePixelRatio || 1, gameRenderProfile().canvasRatio);
    let last = performance.now(), acc = 0, idleAcc = 0;
    // Rules stay at 60 steps a second; the picture is blended between steps for 90-144 Hz screens.
    const blend = createRenderBlend<RunnerState>(['distance', 'y']);
    const frame = (time: number) => {
      const dt = Math.max(0, Math.min(100, time - last)); last = time;
      const s = game.current, f = fx.current;
      if (phaseRef.current === 'playing') {
        idleAcc = 0;
        acc += dt;
        while (acc >= STEP && !s.dead && !s.won) {
          acc -= STEP;
          let press = false, release = false;
          const q = inputs.current;
          if (q[0] === 1) { press = true; q.shift(); if ((q[0] as number | undefined) === 0) { release = true; q.shift(); } }
          else if (q[0] === 0) { release = true; q.shift(); }
          if (events.current.length < RUNNER_MAX_EVENTS - 2) {
            if (press) events.current.push([s.tick + 1, 1]);
            if (release) events.current.push([s.tick + 1, 0]);
          } else { press = false; release = s.held; if (release) events.current.push([s.tick + 1, 0]); }
          blend.mark(s);
          stepRunner(s, press, release);
          stepFx(f, s.speed);
          if (s.jumped) { sound('jump'); burst(f, RUNNER.playerX + 12, GROUND - 2, 4, ['#c4b5fd', '#e9d5ff'], 1.4); }
          if (s.landed) burst(f, RUNNER.playerX + 18, GROUND - 2, 5, ['#c4b5fd', '#7dd3fc'], 1.6);
          const mark = Math.floor(s.score / 100);
          if (mark !== hundreds.current && !s.dead) {
            hundreds.current = mark; sound('point'); f.flash = 6;
            burst(f, RUNNER.playerX + 30, GROUND - s.y - 30, 10, ['#fde68a', '#7dd3fc', '#fff'], 2.4);
            const el = scoreRef.current;
            if (el) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
          }
          if (s.dead) { sound('crash'); f.shake = 16; f.flash = 10; burst(f, RUNNER.playerX + 24, GROUND - s.y - 22, 26, ['#fb7185', '#c4b5fd', '#fff', '#38bdf8'], 3.4); }
          if (s.won) { sound('win'); f.flash = 24; burst(f, VIEW_W / 2, GROUND - 90, 60, ['#fde68a', '#7dd3fc', '#fff', '#c084fc'], 4.5); }
        }
        writeHudText(scoreRef.current, runnerScoreText(s.score));
        writeHudProgress(barRef.current, 'width', (s.score / RUNNER_GOAL) * 100);
        if (s.dead || s.won) void saveRef.current();
      } else {
        acc = 0; blend.rest();
        if (phaseRef.current === 'paused') { idleAcc = 0; return; }
        idleAcc += dt;
        while (idleAcc >= STEP) { idleAcc -= STEP; stepFx(f, 0); }
      }
      quality.frame(time);
      ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
      const shown = blend.view(s, acc / STEP);
      drawRunner(ctx, shown, f, time, s.distance - shown.distance);
    };
    const stopFrames = startVisibleFrames(frame, () => { last = performance.now(); acc = 0; idleAcc = 0; });
    const hidden = () => { if (document.hidden && phaseRef.current === 'playing') { inputs.current = []; if (down.current) { down.current = false; inputs.current.push(0); } setPhase('paused'); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { stopFrames(); document.removeEventListener('visibilitychange', hidden); };
  }, [setPhase, sound]);

  // Dev-only hook for automated checks: loads a recorded run and sends it for the normal server verification.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = { state: () => game.current, phase: () => phaseRef.current, seed: () => seed.current,
      finish: (taps: RunnerEvent[], ticks: number) => { events.current = taps; game.current = replayRunner(seed.current, taps, ticks, game.current.extreme ? 2 : 0); return saveRef.current(); } };
    (window as unknown as { __runner?: typeof hook }).__runner = hook;
    return () => { delete (window as unknown as { __runner?: typeof hook }).__runner; };
  }, []);

  const press = useCallback(() => {
    const p = phaseRef.current;
    if (p === 'paused') { setPhase('playing'); return; }
    if (p === 'armed') setPhase('playing');
    else if (p !== 'playing') return;
    if (!down.current) { down.current = true; inputs.current.push(1); }
  }, [setPhase]);
  const release = useCallback(() => {
    if (down.current) { down.current = false; if (phaseRef.current === 'playing') inputs.current.push(0); }
  }, []);

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); if (!e.repeat) press(); } };
    const keyUp = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'ArrowUp') release(); };
    window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp);
    return () => { window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp); };
  }, [press, release]);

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
      game.current = createRunner(granted.seed, granted.rulesVersion); fx.current = createFx();
      events.current = []; inputs.current = []; down.current = false; hundreds.current = 0;
      writeHudText(scoreRef.current, runnerScoreText(0));
      if (barRef.current) barRef.current.style.width = '0%';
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
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const missing = Math.max(0, RUNNER_GOAL - (result?.score ?? 0));

  return <main className="runner-page" onPointerDown={press} onPointerUp={release} onPointerCancel={release} onPointerLeave={release} onContextMenu={(e) => e.preventDefault()}>
    <GameClosedNotice game="ex-runner" />
    <header className="runner-top">
      <Link to="/gaming" className="runner-icon" aria-label={L('Înapoi la jocuri', 'Назад к играм')} onPointerDown={stop}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
      <h1>EX RUNNER</h1>
      <button type="button" className="runner-icon" onPointerDown={stop} onClick={toggleMute} aria-label={muted ? L('Pornește sunetul', 'Включить звук') : L('Oprește sunetul', 'Выключить звук')}>{muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}</button>
    </header>
    <div className="runner-body">
    <div className="runner-hud">
      <div ref={scoreRef} className="runner-score" aria-live="off" data-testid="runner-score">00000</div>
      <div className="runner-hi">{L('RECORD', 'РЕКОРД')}<b>{runnerScoreText(best)}</b></div>
    </div>
    <div className="runner-stage">
      <canvas ref={canvasRef} aria-label={L('Dragonul aleargă printre cristale', 'Дракон бежит между кристаллами')} />
      {phase === 'armed' && <div className="runner-tap">{L('ATINGE CA SĂ PORNEȘTI', 'НАЖМИ, ЧТОБЫ НАЧАТЬ')}</div>}
      {phase === 'paused' && <div className="runner-tap">{L('PAUZĂ · ATINGE CA SĂ CONTINUI', 'ПАУЗА · НАЖМИ, ЧТОБЫ ПРОДОЛЖИТЬ')}</div>}
    </div>
    <div className="runner-goal">
      <div className="runner-goal-row"><span>{L('Până la premiu', 'До приза')}</span><b>10 000 → {RUNNER_PRIZE} 💎</b></div>
      <div className="runner-bar"><i ref={barRef} /></div>
    </div>
    <p className="runner-hint">{L('Atinge ecranul ca să sari · ține apăsat pentru salt înalt', 'Нажми на экран, чтобы прыгнуть · удерживай для высокого прыжка')}</p>
    </div>

    {(phase === 'ready' || phase === 'starting') && <div className="runner-panel" onPointerDown={stop}>
      <section className="runner-card">
        <h2>EX RUNNER</h2>
        <p>{L('Aleargă, sari peste cristale și ferește-te de liliecii roșii. Ajungi la 10.000 de puncte și premiul intră singur în portofel.', 'Беги, прыгай через кристаллы и уворачивайся от красных летучих мышей. Набери 10 000 очков — и приз сам попадёт в кошелёк.')}</p>
        <div className="runner-prize">10 000 = {RUNNER_PRIZE} 💎</div>
        <div className="runner-chips">
          <span>{L('DIFICULTATE EXTREMĂ', 'ЭКСТРЕМАЛЬНАЯ СЛОЖНОСТЬ')}</span>
          <span>{L('1 încercare pe zi', '1 попытка в день')}</span>
          <span>{L('Record', 'Рекорд')}: {runnerScoreText(best)}</span>
          {status.data && !live && <span>{L('Mod de probă · fără premii', 'Пробный режим · без призов')}</span>}
        </div>
        {notice && <p role="alert">{notice}</p>}
        {wait ? <button type="button" className="runner-go" disabled>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</button>
          : <button type="button" className="runner-go" disabled={phase === 'starting' || !status.data} onClick={() => void start()}>{phase === 'starting' || status.isPending ? L('Se pregătește…', 'Подготовка…') : 'START'}</button>}
        {status.isError && <p role="alert">{L('Jocul nu a putut fi verificat.', 'Не удалось проверить игру.')} <button type="button" className="underline" onClick={() => void status.refetch()}>{L('Reîncearcă', 'Повторить')}</button></p>}
        <Link to="/gaming" className="runner-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}

    {(phase === 'saving' || phase === 'failed' || phase === 'done') && <div className="runner-panel" onPointerDown={stop}>
      <section className="runner-card" role="status">
        {phase === 'saving' && <><h2>{L('Se verifică scorul…', 'Проверяем счёт…')}</h2><div className="runner-final">{runnerScoreText(game.current.score)}</div></>}
        {phase === 'failed' && <><h2>{L('Scorul nu a fost trimis', 'Счёт не отправлен')}</h2><div className="runner-final">{runnerScoreText(game.current.score)}</div>
          <p>{L('Verifică internetul și trimite din nou. Nu închide pagina, altfel scorul se pierde.', 'Проверь интернет и отправь снова. Не закрывай страницу, иначе счёт пропадёт.')}</p>
          <button type="button" className="runner-go" onClick={() => void save()}>{L('Trimite din nou', 'Отправить снова')}</button></>}
        {phase === 'done' && result && <>
          <h2>{result.prize ? L('AI CÂȘTIGAT!', 'ТЫ ВЫИГРАЛ!') : result.score >= RUNNER_GOAL ? L('10.000 ATINS!', '10 000 НАБРАНО!') : L('SFÂRȘIT', 'КОНЕЦ')}</h2>
          <div className="runner-final">{runnerScoreText(result.score)}</div>
          {result.prize ? <><div className="runner-prize">+{RUNNER_PRIZE} 💎</div><p>{L('Diamantele au intrat în portofelul tău.', 'Алмазы уже в твоём кошельке.')}</p></>
            : !result.verified ? <p>{L('Scorul nu a putut fi confirmat, așa că nu a fost înregistrat.', 'Счёт не удалось подтвердить, поэтому он не засчитан.')}</p>
            : result.score >= RUNNER_GOAL ? <p>{result.test || !realRun ? L('Jocul este în mod de probă, deci fără premiu de data aceasta.', 'Игра в пробном режиме, поэтому в этот раз без приза.') : L('Premiul pentru ultimele 24 de ore a fost deja primit.', 'Приз за последние 24 часа уже получен.')}</p>
            : <p>{L(`Îți mai lipseau ${missing.toLocaleString('ro-RO')} puncte până la ${RUNNER_PRIZE} 💎.`, `До ${RUNNER_PRIZE} 💎 не хватило ${missing.toLocaleString('ru-RU')} очков.`)}</p>}
          {wait && <div className="runner-chips"><span>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</span></div>}
          {!wait && <button type="button" className="runner-go" onClick={() => { setResult(null); setPhase('ready'); }}>{L('Joacă din nou', 'Играть снова')}</button>}
        </>}
        <Link to="/gaming" className="runner-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}
  </main>;
}
