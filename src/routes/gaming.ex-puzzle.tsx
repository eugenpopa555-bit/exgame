import { createFileRoute, Link } from '@tanstack/react-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { recordGamePlay } from '@/lib/game-plays.functions';
import { refreshPrizeQueries } from '@/lib/prize-rewards';
import { finishPuzzle, getPuzzleStatus, startPuzzle, type PuzzleResult } from '@/lib/puzzle.functions';
import { PUZZLE_GOAL, PUZZLE_LEVELS, PUZZLE_RULES, PUZZLE_MAX_EVENTS, PUZZLE_PRIZE, createPuzzle, movePuzzle, puzzleClock, puzzleNeighbours, puzzleNext, puzzlePlaced, puzzleSolved, puzzleTimeMs, replayPuzzle, type PuzzleEvent, type PuzzleState } from '@/game/puzzle/sim';
import { PUZZLE_PICTURES, nextPuzzlePictures, rotatePuzzlePictures } from '@/game/puzzle/pictures';
import { closePuzzleSound, puzzleSound } from '@/game/puzzle/audio';
import '@/game/puzzle/puzzle.css';

export const Route = createFileRoute('/gaming/ex-puzzle')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX Puzzle | EX GAMING' },
      { name: 'description', content: 'EX Puzzle: glisează piesele la locul lor în 10 poze, de la 12 până la 48 de piese, fiecare cu timpul ei. Toate cele 10 poze aduc 110 diamante. O încercare pe zi.' },
      { property: 'og:title', content: 'EX Puzzle | EX GAMING' },
      { property: 'og:description', content: 'Zece poze noi la fiecare joc, piese întoarse și timp pe fiecare poză: 10.000 de puncte aduc 110 diamante în portofel.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: ExPuzzlePage,
});

type Phase = 'ready' | 'starting' | 'playing' | 'saving' | 'failed' | 'done';
const MUTE_KEY = 'exg:puzzle-muted';
const COUNT = PUZZLE_LEVELS.length;
const points = (n: number, ru: boolean) => n.toLocaleString(ru ? 'ru-RU' : 'ro-RO');

/** One piece. It is drawn again only when its own place, side or highlight changes, so a move redraws two pieces and not the whole board. */
const Tile = memo(function Tile({ piece, slot, cols, rows, home, selected, flipped, picture }: { piece: number; slot: number; cols: number; rows: number; home: boolean; selected: boolean; flipped: boolean; picture: string }) {
  return <div data-piece={piece} data-slot={slot} className={`pz-tile${home ? ' is-home' : ''}${selected ? ' is-selected' : ''}`}
    style={{ transform: `translate3d(${(slot % cols) * 100}%, ${Math.floor(slot / cols) * 100}%, 0)`, ['--i' as string]: slot }}>
    <i className={flipped ? 'is-flipped' : ''} style={{ backgroundImage: `url("${picture}")`, backgroundPosition: `${((piece % cols) / (cols - 1)) * 100}% ${(Math.floor(piece / cols) / (rows - 1)) * 100}%` }} />
  </div>;
});

function waitText(nextAt: string | null, offset: number, now: number, ru: boolean) {
  if (!nextAt) return null;
  const left = new Date(nextAt).getTime() - (now + offset);
  if (!(left > 0)) return null;
  const total = Math.max(1, Math.round(left / 60_000)), h = Math.floor(total / 60), m = total % 60;
  return ru ? `${h} ч ${m} мин` : `${h} h ${m} min`;
}

function ExPuzzlePage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (ro: string, r: string) => (ru ? r : ro);
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const trackPlay = useServerFn(recordGamePlay), readStatus = useServerFn(getPuzzleStatus), begin = useServerFn(startPuzzle), finish = useServerFn(finishPuzzle);
  const status = useQuery({ queryKey: ['puzzle-status', userId], queryFn: () => readStatus(), enabled: !!userId, staleTime: 0, refetchOnWindowFocus: false });

  const [phase, setPhaseState] = useState<Phase>('ready');
  const [result, setResult] = useState<PuzzleResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextAt, setNextAt] = useState<string | null>(null);
  const [realRun, setRealRun] = useState(false);
  const [muted, setMuted] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [, setRev] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [left, setLeft] = useState(puzzleTimeMs(0, PUZZLE_RULES));
  const [pictures, setPictures] = useState<string[]>([]);
  const [firstReady, setFirstReady] = useState(false);
  /** The picture just completed, shown whole for a moment. */
  const [shown, setShown] = useState<string | null>(null);
  const [peek, setPeek] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const boardRef = useRef<HTMLDivElement>(null);
  const game = useRef<PuzzleState>(createPuzzle(1));
  const events = useRef<PuzzleEvent[]>([]);
  const session = useRef<string | null>(null), mutedRef = useRef(false), seed = useRef(1), startedAt = useRef(0), busy = useRef(false), lastTick = useRef(0), shownSec = useRef(-1);
  const drag = useRef<{ id: number; slot: number; x: number; y: number; done: boolean } | null>(null);
  mutedRef.current = muted;

  useEffect(() => { try { setMuted(window.localStorage.getItem(MUTE_KEY) === '1'); } catch { /* storage is optional */ } }, []);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (userId) void trackPlay({ data: { game: 'ex-puzzle' } }).then(() => queryClient.invalidateQueries({ queryKey: ['game-play-counts'] })).catch(() => undefined);
  }, [userId, trackPlay, queryClient]);
  useEffect(() => () => closePuzzleSound(), []);

  // The pictures of the next run are chosen in the browser and loaded one after another, the first before START.
  useEffect(() => {
    const list = nextPuzzlePictures(COUNT);
    setPictures(list);
    let gone = false, i = 0;
    const load = () => {
      const src = list[i];
      if (gone || !src) return;
      const img = new Image();
      img.onload = img.onerror = () => { if (gone) return; if (i === 0) setFirstReady(true); i++; load(); };
      img.src = src;
    };
    load();
    return () => { gone = true; };
  }, []);

  const sound = useCallback((kind: Parameters<typeof puzzleSound>[0]) => { if (!mutedRef.current) puzzleSound(kind); }, []);

  const save = useCallback(async () => {
    const id = session.current;
    if (!id) return;
    setPhase('saving'); setSelected(null); setPeek(false);
    try {
      const saved = await finish({ data: { id, events: events.current } });
      setResult(saved); setPhase('done');
      void status.refetch();
      if (saved.prize) void refreshPrizeQueries(queryClient, userId);
    } catch { setPhase('failed'); }
  }, [finish, queryClient, setPhase, status, userId]);
  const saveRef = useRef(save); saveRef.current = save;

  // Each picture has its own clock in real time from the moment it is dealt: it keeps running when the page is hidden.
  useEffect(() => {
    if (phase !== 'playing') return;
    const tick = () => {
      if (busy.current) return;
      const rest = puzzleTimeMs(game.current.level, game.current.version) - (Date.now() - startedAt.current);
      const sec = Math.ceil(rest / 1000);
      // The page is drawn again once a second, when the clock text changes, not on every check.
      if (sec !== shownSec.current) { shownSec.current = sec; setLeft(rest); }
      if (sec <= 10 && sec > 0 && sec !== lastTick.current) { lastTick.current = sec; sound('tick'); }
      if (rest <= 0 && phaseRef.current === 'playing') { setTimedOut(true); sound('over'); void saveRef.current(); }
    };
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [phase, sound]);

  const move = useCallback((a: number, b: number) => {
    const s = game.current;
    if (phaseRef.current !== 'playing' || busy.current || events.current.length >= PUZZLE_MAX_EVENTS) return;
    const picture = pictures[s.level] ?? null;
    movePuzzle(s, a, b);
    if (s.hit === 0) return;
    events.current.push([a, b]);
    if (s.hit === 1) sound(a === b ? 'turn' : 'move');
    else if (s.hit === 2) { sound('lock'); try { navigator.vibrate?.(15); } catch { /* optional */ } }
    else {
      sound(s.won ? 'win' : 'done');
      busy.current = true; setShown(picture);
      window.setTimeout(() => { busy.current = false; setShown(null); if (game.current.won) { void saveRef.current(); return; } startedAt.current = Date.now(); lastTick.current = 0; setLeft(puzzleTimeMs(game.current.level, game.current.version)); }, s.won ? 1400 : 1000);
    }
    setRev((v) => v + 1);
  }, [pictures, sound]);

  // Dev-only hook for automated checks: loads recorded moves and sends them through the normal server verification.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = { state: () => game.current, phase: () => phaseRef.current, seed: () => seed.current,
      finish: (moves: PuzzleEvent[]) => { events.current = moves; game.current = replayPuzzle(seed.current, moves, game.current.version); setRev((v) => v + 1); return saveRef.current(); } };
    (window as unknown as { __puzzle?: typeof hook }).__puzzle = hook;
    return () => { delete (window as unknown as { __puzzle?: typeof hook }).__puzzle; };
  }, []);

  const slotAt = (x: number, y: number) => {
    const el = boardRef.current, s = game.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    const c = Math.floor(((x - r.left) / r.width) * s.cols), row = Math.floor(((y - r.top) / r.height) * s.rows);
    return c >= 0 && c < s.cols && row >= 0 && row < s.rows ? row * s.cols + c : -1;
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'playing' || busy.current || drag.current) return;
    const slot = slotAt(e.clientX, e.clientY);
    if (slot < 0) return;
    drag.current = { id: e.pointerId, slot, x: e.clientX, y: e.clientY, done: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* optional */ }
  };
  /** A swipe moves the piece one place in its direction, into the slot next to it and never further. */
  const drift = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || d.done) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (dx * dx + dy * dy < 400) return;
    d.done = true;
    const ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy;
    const target = puzzleNext(game.current, d.slot, ax > ay ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    if (target >= 0) move(d.slot, target);
    setSelected(null);
  };
  const up = (e: React.PointerEvent, cancelled = false) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (cancelled || d.done || phaseRef.current !== 'playing' || busy.current) return;
    if (selected === d.slot) setSelected(null);
    else if (selected !== null && puzzleNeighbours(game.current, selected, d.slot)) { move(selected, d.slot); setSelected(null); }
    else { setSelected(d.slot); sound('pick'); }
  };
  const turn = () => {
    if (selected === null) return;
    move(selected, selected);
    if (game.current.hit === 3) setSelected(null);
  };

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
      game.current = createPuzzle(granted.seed, granted.rulesVersion);
      events.current = []; busy.current = false; lastTick.current = 0; startedAt.current = Date.now();
      rotatePuzzlePictures(COUNT);
      setSelected(null); setShown(null); setTimedOut(false); shownSec.current = -1; setLeft(puzzleTimeMs(0, granted.rulesVersion));
      setPhase('playing');
    } catch {
      setNotice(L('Jocul nu a pornit. Verifică internetul și încearcă din nou.', 'Игра не запустилась. Проверь интернет и попробуй снова.'));
      setPhase('ready');
    }
  };
  const again = () => {
    const list = nextPuzzlePictures(COUNT);
    setPictures(list); setResult(null); game.current = createPuzzle(1); setPhase('ready');
  };

  const toggleMute = () => setMuted((m) => { try { window.localStorage.setItem(MUTE_KEY, m ? '0' : '1'); } catch { /* optional */ } return !m; });
  const offset = status.data ? new Date(status.data.serverNow).getTime() - status.dataUpdatedAt : 0;
  const wait = waitText(nextAt ?? status.data?.nextAt ?? null, offset, now, ru);
  const best = Math.max(status.data?.best ?? 0, result?.score ?? 0);
  const live = status.data?.realPrizes === true;
  const s = game.current;
  const inGame = phase === 'playing';
  const level = Math.min(s.level, COUNT - 1);
  const picture = pictures[level] ?? PUZZLE_PICTURES[0] ?? '';
  const total = s.piece.length, placed = puzzlePlaced(s);
  const donePictures = Math.floor((result?.score ?? s.score) / 1000);

  return <main className="pz-page" onContextMenu={(e) => e.preventDefault()}>
    <GameClosedNotice game="ex-puzzle" />
    <div className="pz-stage">
      <header className="pz-top">
        <Link to="/gaming" className="pz-icon" aria-label={L('Înapoi la jocuri', 'Назад к играм')}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
        <div className="pz-hud">
          <div className={`pz-clock${inGame && left < 15_000 ? ' is-low' : ''}`} data-testid="puzzle-clock">{puzzleClock(inGame ? left : puzzleTimeMs(0, PUZZLE_RULES))}</div>
          <div className="pz-sub">{L('POZA', 'КАРТИНКА')} <b data-testid="puzzle-level">{level + 1}/{COUNT}</b> · <b data-testid="puzzle-score">{points(s.score, ru)}</b> {L('puncte', 'очков')}</div>
        </div>
        <button type="button" className="pz-icon" onClick={toggleMute} aria-label={muted ? L('Pornește sunetul', 'Включить звук') : L('Oprește sunetul', 'Выключить звук')}>{muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}</button>
      </header>
      <div className="pz-steps" aria-hidden>{PUZZLE_LEVELS.map((_, i) => <i key={i} className={i < s.level ? 'is-done' : i === s.level && inGame ? 'is-now' : ''} />)}<span>💎 {PUZZLE_PRIZE}</span></div>

      <div className="pz-frame">
        <div ref={boardRef} key={`${seed.current}:${s.level}`} className="pz-board" data-testid="puzzle-board" style={{ ['--cols' as string]: s.cols, ['--rows' as string]: s.rows }}
          onPointerDown={down} onPointerMove={drift} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)}
          role="img" aria-label={L(`Puzzle cu ${total} piese, ${placed} așezate`, `Пазл из ${total} кусочков, ${placed} на месте`)}>
          {inGame && s.piece.map((p, slot) => <Tile key={p} piece={p} slot={slot} cols={s.cols} rows={s.rows} home={puzzleSolved(s, slot)} selected={selected === slot} flipped={s.flip[slot] === true} picture={picture} />)}
          {(peek || shown) && <img className={`pz-whole${shown ? ' is-done' : ''}`} src={shown ?? picture} alt="" draggable={false} />}
          {shown && <div className="pz-cheer">+1 000<small>{s.won ? L('TOATE POZELE!', 'ВСЕ КАРТИНКИ!') : L(`POZA ${s.level + 1} DIN ${COUNT}`, `КАРТИНКА ${s.level + 1} ИЗ ${COUNT}`)}</small></div>}
        </div>
      </div>

      {inGame && <footer className="pz-bar">
        <button type="button" className="pz-tool" onPointerDown={() => setPeek(true)} onPointerUp={() => setPeek(false)} onPointerLeave={() => setPeek(false)} onPointerCancel={() => setPeek(false)} aria-label={L('Ține apăsat ca să vezi poza întreagă', 'Зажми, чтобы увидеть всю картинку')}><Eye className="h-5 w-5" aria-hidden />{L('Poza', 'Образец')}</button>
        <div className="pz-count" data-testid="puzzle-placed"><b>{placed}</b>/{total}<small>{L('piese așezate', 'на месте')}</small></div>
        <button type="button" className="pz-tool is-turn" disabled={!s.canFlip || selected === null} onClick={turn} aria-label={L('Întoarce piesa aleasă', 'Перевернуть выбранный кусочек')}><RotateCw className="h-5 w-5" aria-hidden />{L('Întoarce', 'Повернуть')}</button>
      </footer>}
    </div>

    {(phase === 'ready' || phase === 'starting') && <div className="pz-panel">
      <section className="pz-card">
        <h2>EX PUZZLE</h2>
        <p>{L(`${COUNT} poze noi la fiecare joc. Fiecare poză are mai multe piese decât cea dinainte, de la 12 până la 48.`, `${COUNT} новых картинок в каждой игре. В каждой следующей больше кусочков: от 12 до 48.`)}</p>
        <ul className="pz-how">
          <li><span>👆</span><span>{L('Glisează o piesă în sus, în jos, la stânga sau la dreapta: își schimbă locul cu piesa de lângă ea. Nu poate sări peste alte piese.', 'Смахни кусочек вверх, вниз, влево или вправо: он меняется местами с соседним. Перепрыгивать через другие нельзя.')}</span></li>
          <li><span>🔄</span><span>{L('Multe piese sunt cu capul în jos, chiar de la prima poză: apasă piesa, apoi Întoarce.', 'Многие кусочки перевёрнуты уже с первой картинки: нажми на кусочек, затем «Повернуть».')}</span></li>
          <li><span>⏱️</span><span>{L('Fiecare poză are timpul ei, de la 38 de secunde la 5 minute și 20 de secunde. Dacă timpul se termină, ai pierdut. Ceasul nu se oprește nici dacă ieși din joc.', 'У каждой картинки своё время: от 38 секунд до 5 минут 20 секунд. Время вышло — ты проиграл. Часы идут, даже если выйти из игры.')}</span></li>
          <li><span>👁️</span><span>{L('Ține apăsat pe Poza ca să vezi cum trebuie să arate.', 'Зажми «Образец», чтобы увидеть, как должна выглядеть картинка.')}</span></li>
        </ul>
        <div className="pz-prize">{COUNT} {L('poze', 'картинок')} = {points(PUZZLE_GOAL, ru)} = {PUZZLE_PRIZE} 💎</div>
        <div className="pz-chips">
          <span>{L('DIFICULTATE EXTREMĂ', 'ЭКСТРЕМАЛЬНАЯ СЛОЖНОСТЬ')}</span>
          <span>{L('1 încercare pe zi', '1 попытка в день')}</span>
          <span>{L('Record', 'Рекорд')}: {points(best, ru)}</span>
          {status.data && !live && <span>{L('Mod de probă · fără premii', 'Пробный режим · без призов')}</span>}
        </div>
        {notice && <p role="alert">{notice}</p>}
        {wait ? <button type="button" className="pz-go" disabled>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</button>
          : <button type="button" className="pz-go" disabled={phase === 'starting' || !status.data || !firstReady} onClick={() => void start()}>{phase === 'starting' || status.isPending || !firstReady ? L('Se pregătește…', 'Подготовка…') : 'START'}</button>}
        {status.isError && <p role="alert">{L('Jocul nu a putut fi verificat.', 'Не удалось проверить игру.')} <button type="button" className="underline" onClick={() => void status.refetch()}>{L('Reîncearcă', 'Повторить')}</button></p>}
        <Link to="/gaming" className="pz-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}

    {(phase === 'saving' || phase === 'failed' || phase === 'done') && <div className="pz-panel">
      <section className="pz-card" role="status">
        {phase === 'saving' && <><h2>{L('Se verifică scorul…', 'Проверяем счёт…')}</h2><div className="pz-final">{points(s.score, ru)}</div></>}
        {phase === 'failed' && <><h2>{L('Scorul nu a fost trimis', 'Счёт не отправлен')}</h2><div className="pz-final">{points(s.score, ru)}</div>
          <p>{L('Verifică internetul și trimite din nou repede. Nu închide pagina, altfel scorul se pierde.', 'Проверь интернет и быстро отправь снова. Не закрывай страницу, иначе счёт пропадёт.')}</p>
          <button type="button" className="pz-go" onClick={() => void save()}>{L('Trimite din nou', 'Отправить снова')}</button></>}
        {phase === 'done' && result && <>
          <h2>{result.prize ? L('AI CÂȘTIGAT!', 'ТЫ ВЫИГРАЛ!') : result.score >= PUZZLE_GOAL ? L('TOATE POZELE SUNT GATA!', 'ВСЕ КАРТИНКИ СОБРАНЫ!') : timedOut ? L('TIMPUL A EXPIRAT', 'ВРЕМЯ ВЫШЛО') : L('JOC ÎNCHEIAT', 'ИГРА ОКОНЧЕНА')}</h2>
          <div className="pz-final">{points(result.score, ru)}</div>
          {result.prize ? <><div className="pz-prize">+{PUZZLE_PRIZE} 💎</div><p>{L('Diamantele au intrat în portofelul tău.', 'Алмазы уже в твоём кошельке.')}</p></>
            : !result.verified ? <p>{L('Scorul nu a putut fi confirmat, așa că nu a fost înregistrat.', 'Счёт не удалось подтвердить, поэтому он не засчитан.')}</p>
            : result.score >= PUZZLE_GOAL ? <p>{result.test || !realRun ? L('Jocul este în mod de probă, deci fără premiu de data aceasta.', 'Игра в пробном режиме, поэтому в этот раз без приза.') : L('Premiul pentru ultimele 24 de ore a fost deja primit.', 'Приз за последние 24 часа уже получен.')}</p>
            : <p>{L(`Ai terminat ${donePictures} din ${COUNT} poze. Pentru ${PUZZLE_PRIZE} 💎 trebuie toate ${COUNT}.`, `Собрано ${donePictures} из ${COUNT} картинок. Для ${PUZZLE_PRIZE} 💎 нужны все ${COUNT}.`)}</p>}
          {wait && <div className="pz-chips"><span>{L(`Următoarea încercare peste ${wait}`, `Следующая попытка через ${wait}`)}</span></div>}
          {!wait && <button type="button" className="pz-go" onClick={again}>{L('Joacă din nou', 'Играть снова')}</button>}
        </>}
        <Link to="/gaming" className="pz-link">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
      </section>
    </div>}
  </main>;
}
