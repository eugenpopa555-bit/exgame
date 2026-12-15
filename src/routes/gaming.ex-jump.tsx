import { startVisibleFrames, writeHudText, writeHudProgress } from '@/game/render-loop';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { recordGamePlay } from '@/lib/game-plays.functions';
import { refreshPrizeQueries } from '@/lib/prize-rewards';
import { finishJump, getJumpStatus, startJump, type JumpResult } from '@/lib/jump.functions';
import { JUMP_GOAL, JUMP_HZ, JUMP_MAX_EVENTS, JUMP_MAX_TICKS, JUMP_PRIZE, createJump, jumpScoreText, replayJump, stepJump, type JumpEvent, type JumpState } from '@/game/jump/sim';
import type { JumpView } from '@/game/jump/render3d';
import { createRenderBlend } from '@/game/render-blend';
import { closeJumpSound, jumpSound } from '@/game/jump/audio';
import '@/game/jump/jump.css';

export const Route = createFileRoute('/gaming/ex-jump')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX Flame Jump | EX GAMING' },
      { name: 'description', content: 'EX Flame Jump: foculețul sare din treaptă în treaptă. La 20.000 de puncte primești 310 diamante. O încercare pe zi.' },
      { property: 'og:title', content: 'EX Flame Jump | EX GAMING' },
      { property: 'og:description', content: 'Urcă cu foculețul treaptă cu treaptă: 20.000 de puncte aduc 310 diamante în portofel.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ExJumpPage,
});

type Phase = 'ready' | 'starting' | 'armed' | 'playing' | 'paused' | 'saving' | 'failed' | 'done';
type Dir = -1 | 0 | 1;
const STEP = 1000 / JUMP_HZ;
const MUTE_KEY = 'exg:jump-muted';
const FIRE = [0xffb020, 0xff5a1f, 0xfde68a], ICE = [0x7dd3fc, 0xffffff, 0x38bdf8];

function waitText(nextAt: string | null, offset: number, now: number, ru: boolean) {
  if (!nextAt) return null;
  const left = new Date(nextAt).getTime() - (now + offset);
  if (!(left > 0)) return null;
  const total = Math.max(1, Math.round(left / 60_000)), h = Math.floor(total / 60), m = total % 60;
  return ru ? `${h} ч ${m} мин` : `${h} h ${m} min`;
}

function ExJumpPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (ro: string, r: string) => (ru ? r : ro);
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const trackPlay = useServerFn(recordGamePlay), readStatus = useServerFn(getJumpStatus), begin = useServerFn(startJump), finish = useServerFn(finishJump);
  const status = useQuery({ queryKey: ['jump-status', userId], queryFn: () => readStatus(), enabled: !!userId, staleTime: 0, refetchOnWindowFocus: false });

  const [phase, setPhaseState] = useState<Phase>('ready');
  const [result, setResult] = useState<JumpResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [realRun, setRealRun] = useState(false);
  const [muted, setMuted] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const stageRef = useRef<HTMLDivElement>(null), canvasRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef<HTMLDivElement>(null), barRef = useRef<HTMLElement>(null), spareRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null), rightRef = useRef<HTMLDivElement>(null);
  const game = useRef<JumpState>(createJump(1));
  const events = useRef<JumpEvent[]>([]), wantDir = useRef<Dir>(0), wantJump = useRef(false);
  const pointers = useRef(new Map<number, { side: Dir; y: number; used: boolean }>()), keys = useRef({ left: false, right: false });
  const session = useRef<string | null>(null), mutedRef = useRef(false), marks = useRef(0), seed = useRef(1);
  mutedRef.current = muted;

  useEffect(() => { try { setMuted(window.localStorage.getItem(MUTE_KEY) === '1'); } catch { /* storage is optional */ } }, []);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (userId) void trackPlay({ data: { game: 'ex-jump' } }).then(() => queryClient.invalidateQueries({ queryKey: ['game-play-counts'] })).catch(() => undefined);
  }, [userId, trackPlay, queryClient]);
  useEffect(() => () => closeJumpSound(), []);

  const sound = useCallback((kind: Parameters<typeof jumpSound>[0]) => { if (!mutedRef.current) jumpSound(kind); }, []);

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
    let last = performance.now(), acc = 0, view: JumpView | null = null, gone = false, ready = false;
    const observer = new ResizeObserver(() => view?.resize());
    observer.observe(stage);
    // Rules stay at 60 steps a second; the picture is blended between steps for 90-144 Hz screens.
    const blend = createRenderBlend<JumpState>(['x', 'y', 'cam']);
    const frame = (time: number) => {
      const dt = Math.max(0, Math.min(100, time - last)); last = time;
      const s = game.current;
      if (phaseRef.current === 'playing') {
        acc += dt;
        while (acc >= STEP && !s.dead && !s.won) {
          acc -= STEP;
          const full = events.current.length >= JUMP_MAX_EVENTS - 2 || s.tick >= JUMP_MAX_TICKS - 1;
          let dir: Dir | null = null, jump = false;
          if (!full && wantDir.current !== s.dir) { dir = wantDir.current; events.current.push([s.tick + 1, dir === -1 ? 1 : dir === 1 ? 2 : 0]); }
          if (wantJump.current) { wantJump.current = false; if (!full && s.spare) { jump = true; events.current.push([s.tick + 1, 3]); } }
          blend.mark(s);
          stepJump(s, dir, jump);
          if (s.hit === 1) { sound('bounce'); view?.burst(s.x, s.y + 2, 6, FIRE, 2.2); }
          else if (s.hit === 2) { sound('spring'); view?.burst(s.x, s.y + 2, 22, [0xfde68a, 0xffffff, 0xffb020], 4.5); }
          else if (s.hit === 3) { sound('second'); view?.burst(s.x, s.y + 6, 18, FIRE, 3.4); }
          else if (s.hit === 4) { sound('stomp'); view?.burst(s.x, s.y, 24, ICE, 4); }
          else if (s.hit === 5) { sound('crumble'); view?.burst(s.x, s.y, 12, [0xa8876b, 0x6b4f3a], 2.4); }
          const mark = Math.floor(s.score / 500);
          if (mark !== marks.current && !s.dead) {
            marks.current = mark; sound('point');
            const el = scoreRef.current;
            if (el) { el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop'); }
          }
          if (s.dead) { sound(s.soaked ? 'soak' : 'fall'); if (s.soaked) view?.burst(s.x, s.y + 20, 40, [0xcbd5e1, 0x7dd3fc, 0xffffff], 3.2); }
          if (s.won) { sound('win'); view?.burst(s.x, s.y + 30, 90, [0xfde68a, 0x7dd3fc, 0xffffff, 0xff8a2a, 0xc084fc], 6); }
          if (s.tick >= JUMP_MAX_TICKS && !s.won) s.dead = true;
        }
        writeHudText(scoreRef.current, jumpScoreText(s.score));
        writeHudProgress(barRef.current, 'height', (s.score / JUMP_GOAL) * 100);
        spareRef.current?.classList.toggle('is-on', s.spare);
        if (s.dead || s.won) void saveRef.current();
      } else { acc = 0; blend.rest(); }
      if (view && phaseRef.current !== 'paused') {
        view.draw(blend.view(s, acc / STEP), time, s.tick === 0);
        if (!ready) { ready = true; stage.dataset['sceneReady'] = 'true'; }
      }
    };
    // The 3D scene is loaded in the browser only.
    void import('@/game/jump/render3d').then((m) => {
      if (gone) return;
      try { view = m.createJumpView(canvas); } catch { setNoGl(true); }
    }).catch(() => setNoGl(true));
    const stopFrames = startVisibleFrames(frame, () => { last = performance.now(); acc = 0; });
    const hidden = () => { if (document.hidden && phaseRef.current === 'playing') { pointers.current.clear(); keys.current = { left: false, right: false }; wantDir.current = 0; setPhase('paused'); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { gone = true; stopFrames(); observer.disconnect(); document.removeEventListener('visibilitychange', hidden); view?.dispose(); };
  }, [setPhase, sound]);

  // Dev-only hook for automated checks: loads a recorded run and sends it for the normal server verification.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = { state: () => game.current, phase: () => phaseRef.current, seed: () => seed.current,
      finish: (inputs: JumpEvent[], ticks: number) => { events.current = inputs; game.current = replayJump(seed.current, inputs, ticks, game.current.extreme ? 2 : 0); return saveRef.current(); } };
    (window as unknown as { __jump?: typeof hook }).__jump = hook;
    return () => { delete (window as unknown as { __jump?: typeof hook }).__jump; };
  }, []);

  const wake = useCallback(() => {
    const p = phaseRef.current;
    if (p === 'paused' || p === 'armed') { setPhase('playing'); return true; }
    return p === 'playing';
  }, [setPhase]);
  const steer = useCallback(() => {
    let left = keys.current.left, right = keys.current.right;
    for (const p of pointers.current.values()) { if (p.side < 0) left = true; else right = true; }
    wantDir.current = left === right ? 0 : left ? -1 : 1;
    leftRef.current?.classList.toggle('is-held', left); rightRef.current?.classList.toggle('is-held', right);
    return left && right;
  }, []);
  const secondJump = useCallback(() => { if (phaseRef.current === 'playing') wantJump.current = true; }, []);

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wake()) return;
    const box = e.currentTarget.getBoundingClientRect();
    pointers.current.set(e.pointerId, { side: e.clientX < box.left + box.width / 2 ? -1 : 1, y: e.clientY, used: false });
    // Both sides at once is the second jump.
    if (steer()) secondJump();
  };
  const move = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (p && !p.used && p.y - e.clientY > 44) { p.used = true; secondJump(); }
  };
  const up = (e: React.PointerEvent) => { if (pointers.current.delete(e.pointerId)) steer(); };

  useEffect(() => {
    const set = (e: KeyboardEvent, held: boolean) => {
      const left = e.code === 'ArrowLeft' || e.code === 'KeyA', right = e.code === 'ArrowRight' || e.code === 'KeyD', jump = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
      if (!left && !right && !jump) return;
      e.preventDefault();
      if (held && !e.repeat && !wake()) return;
      if (left) keys.current.left = held; if (right) keys.current.right = held;
      if (jump && held && !e.repeat) secondJump();
      steer();
    };
    const keyDown = (e: KeyboardEvent) => set(e, true), keyUp = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp);
    return () => { window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp); };
  }, [secondJump, steer, wake]);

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
      game.current = createJump(granted.seed, granted.rulesVersion);
      events.current = []; pointers.current.clear(); keys.current = { left: false, right: false }; wantDir.current = 0; wantJump.current = false; marks.current = 0;
      writeHudText(scoreRef.current, jumpScoreText(0));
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
  const missing = Math.max(0, JUMP_GOAL - (result?.score ?? 0));
  const inGame = phase === 'armed' || phase === 'playing' || phase === 'paused';

  return <main className="jump-page" onContextMenu={(e) => e.preventDefault()}>
    <GameClosedNotice game="ex-jump" />
    <div ref={stageRef} className="jump-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      <canvas ref={canvasRef} aria-label={L('Foculețul urcă din treaptă în treaptă', 'Огонёк поднимается по ступенькам')} />
      <header className="jump-top" onPointerDown={(e) => e.stopPropagation()}>
        <Link to="/gaming" className="jump-icon" aria-label={L('Înapoi la jocuri', 'Назад к играм')}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
        <div className="jump-hud">
          <div ref={scoreRef} className="jump-score" aria-live="off" data-testid="jump-score">00000</div>
          <div className="jump-hi">{L('RECORD', 'РЕКОРД')} <b>{jumpScoreText(best)}</b></div>
        </div>
        <button type="button" className="jump-icon" onClick={toggleMute} aria-label={muted ? L('Pornește sunetul', 'Включить звук') : L('Oprește sunetul', 'Выключить звук')}>{muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}</button>
      </header>
      <div className="jump-climb" aria-hidden><i ref={barRef} /><b>💎</b><span>{JUMP_PRIZE}</span></div>
      {inGame && <>
        <div ref={leftRef} className="jump-side is-left" aria-hidden><ChevronLeft className="h-8 w-8" /></div>
        <div ref={rightRef} className="jump-side is-right" aria-hidden><ChevronRight className="h-8 w-8" /></div>
        <div ref={spareRef} className="jump-spare is-on">⚡ {L('SALT DUBLU', 'ДВОЙНОЙ ПРЫЖОК')}</div>
      </>}
      {phase === 'armed' && <div className="jump-tap">{L('ATINGE CA SĂ PORNEȘTI', 'НАЖМИ, ЧТОБЫ НАЧАТЬ')}</div>}
      {phase === 'paused' && <div className="jump-tap">{L('PAUZĂ · ATINGE CA SĂ CONTINUI', 'ПАУЗА · НАЖМИ, ЧТОБЫ ПРОДОЛЖИТЬ')}</div>}
    </div>

    {(phase === 'ready' || phase === 'starting') && <div className="jump-panel">
      <section className="jump-card">
        <h2>EX FLAME JUMP</h2>
        <p>{L('Foculețul sare singur. Tu îl duci din treaptă în treaptă, tot mai sus, până la diamant.', 'Огонёк прыгает сам. Веди его со ступеньки на ступеньку, всё выше, до алмаза.')}</p>
        <ul className="jump-how">
          <li><span>↔️</span><span>{L('Ține apăsat în stânga sau în dreapta ca să-l miști.', 'Удерживай слева или справа, чтобы двигать его.')}</span></li>
          <li><span>⚡</span><span>{L('Salt dublu: apasă ambele părți deodată sau glisează în sus. Se reîncarcă pe fiecare treaptă.', 'Двойной прыжок: нажми обе стороны сразу или проведи вверх. Заряжается на каждой ступеньке.')}</span></li>
          <li><span>💧</span><span>{L('Ferește-te de picăturile de apă sau sari pe ele de sus. Treptele crăpate cad.', 'Берегись капель воды или прыгай на них сверху. Треснувшие ступеньки падают.')}</span></li>
        </ul>
        <div className="jump-prize">20 000 = {JUMP_PRIZE} 💎</div>
        <div className="jump-chips">
          <span>{L('DIFICULTATE EXTREMĂ', 'ЭКСТРЕМАЛЬНАЯ СЛОЖНОСТЬ')}</span>
          <span>{L('1 încercare pe zi', '1 попытка в день')}</span>
          <span>{L('Record', 'Рекорд')}: {jumpScoreText(best)}</span>
          {status.data && !live && <span>{L('Mod de probă · fără premii', 'Пробный режим · без призов')}</span>}
        </div>
        {notice && <p role="alert">{notice}</p>}
        {noGl && <p role="alert">{L('Acest telefon nu a putut porni grafica 3D a jocului.', 'Этот телефон не смог запустить 3D-графику игры.')}</p>}
        {wait ? <button type="button" className="jump-go" disabled>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</button>
          : <button type="button" className="jump-go" disabled={phase === 'starting' || !status.data || noGl} onClick={() => void start()}>{phase === 'starting' || status.isPending ? L('Se pregătește…', 'Подготовка…') : 'START'}</button>}
        {status.isError && <p role="alert">{L('Jocul nu a putut fi verificat.', 'Не удалось проверить игру.')} <button type="button" className="underline" onClick={() => void status.refetch()}>{L('Reîncearcă', 'Повторить')}</button></p>}
        <Link to="/gaming" className="jump-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}

    {(phase === 'saving' || phase === 'failed' || phase === 'done') && <div className="jump-panel">
      <section className="jump-card" role="status">
        {phase === 'saving' && <><h2>{L('Se verifică scorul…', 'Проверяем счёт…')}</h2><div className="jump-final">{jumpScoreText(game.current.score)}</div></>}
        {phase === 'failed' && <><h2>{L('Scorul nu a fost trimis', 'Счёт не отправлен')}</h2><div className="jump-final">{jumpScoreText(game.current.score)}</div>
          <p>{L('Verifică internetul și trimite din nou. Nu închide pagina, altfel scorul se pierde.', 'Проверь интернет и отправь снова. Не закрывай страницу, иначе счёт пропадёт.')}</p>
          <button type="button" className="jump-go" onClick={() => void save()}>{L('Trimite din nou', 'Отправить снова')}</button></>}
        {phase === 'done' && result && <>
          <h2>{result.prize ? L('AI CÂȘTIGAT!', 'ТЫ ВЫИГРАЛ!') : result.score >= JUMP_GOAL ? L('AI AJUNS SUS!', 'ТЫ НА ВЕРШИНЕ!') : game.current.soaked ? L('FOCUL S-A STINS', 'ОГОНЬ ПОГАС') : L('AI CĂZUT', 'ТЫ УПАЛ')}</h2>
          <div className="jump-final">{jumpScoreText(result.score)}</div>
          {result.prize ? <><div className="jump-prize">+{JUMP_PRIZE} 💎</div><p>{L('Diamantele au intrat în portofelul tău.', 'Алмазы уже в твоём кошельке.')}</p></>
            : !result.verified ? <p>{L('Scorul nu a putut fi confirmat, așa că nu a fost înregistrat.', 'Счёт не удалось подтвердить, поэтому он не засчитан.')}</p>
            : result.score >= JUMP_GOAL ? <p>{result.test || !realRun ? L('Jocul este în mod de probă, deci fără premiu de data aceasta.', 'Игра в пробном режиме, поэтому в этот раз без приза.') : L('Premiul pentru ultimele 24 de ore a fost deja primit.', 'Приз за последние 24 часа уже получен.')}</p>
            : <p>{L(`Îți mai lipseau ${missing.toLocaleString('ro-RO')} puncte până la ${JUMP_PRIZE} 💎.`, `До ${JUMP_PRIZE} 💎 не хватило ${missing.toLocaleString('ru-RU')} очков.`)}</p>}
          {wait && <div className="jump-chips"><span>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</span></div>}
          {!wait && <button type="button" className="jump-go" onClick={() => { setResult(null); setPhase('ready'); }}>{L('Joacă din nou', 'Играть снова')}</button>}
        </>}
        <Link to="/gaming" className="jump-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}
  </main>;
}
