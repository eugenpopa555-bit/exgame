import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Undo2, Crown, House, Play, RotateCcw, Shield, Ticket, DoorOpen } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import { legalDraughtsMoves, applyDraughtsMove, type CheckerMove, type DraughtsState } from '@/lib/draughts-rules';
import { parseDraughtsLevel, type BotResult, type DraughtsLevel } from '@/lib/draughts-bot';
import { DraughtsLevelChoice } from './DraughtsLevelChoice';
import { ROBOT_STEP_MS, robotThinkMs } from '@/lib/draughts-replay';
import { botSessionKey, newBotSession, parseBotSession } from '@/lib/draughts-bot-session';
import { StoredAvatar } from './Img';
import { NewYearGarland } from './NewYearDecor';
import cover from '@/assets/draughts-cover.png.asset.json';
import { DraughtsAdminAssist } from './DraughtsAdminAssist';
import { DraughtsMatchBoard } from './DraughtsMatchBoard';
import { DraughtsExitDialog } from './DraughtsExitDialog';
import { DraughtsControlToggle } from './DraughtsControlToggle';
import { draughtsExitPolicy } from '@/lib/draughts-exit';

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Local free practice is deliberately separate from authoritative online rooms and wallets. */
export function DraughtsBotGame({ onBack, onHome, startLevel }: { onBack: () => void; onHome: () => void; startLevel?: DraughtsLevel }) {
  const { userId, profile, isAdmin } = useAuth();
  const { lang } = useI18n(), winter = useWinter();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const [session, setSession] = useState(newBotSession);
  const [loaded, setLoaded] = useState(false);
  const [level, setLevel] = useState<DraughtsLevel>(startLevel ?? 'hard');
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [exitOpen, setExitOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const { state, started } = session;
  const moves = useMemo(() => legalDraughtsMoves(state), [state]);
  const myTurn = started && !state.winner && state.turn === 'white';
  const thinking = started && !state.winner && state.turn === 'black' && !error;
  const [suggestion, setSuggestion] = useState<{ state: DraughtsState; move: CheckerMove | null } | null>(null);
  const onHint = useCallback((position: DraughtsState, move: CheckerMove | null) => setSuggestion({ state: position, move }), []);
  const hint = isAdmin && myTurn && suggestion?.state === state ? suggestion.move : null;

  useEffect(() => {
    if (!userId) return;
    // A level picked on the entry screen starts a new practice game at once.
    if (startLevel) setSession({ ...newBotSession(), started: true });
    else try {
      // A game that already ended is not reopened: entering shows the level choice.
      const saved = parseBotSession(sessionStorage.getItem(botSessionKey(userId)));
      setSession(saved && !saved.state.winner ? saved : newBotSession());
      setLevel(parseDraughtsLevel(sessionStorage.getItem(`${botSessionKey(userId)}:level`)));
    } catch { setSession(newBotSession()); }
    setLoaded(true);
  }, [userId, startLevel]);
  useEffect(() => {
    if (!loaded || !userId) return;
    try { sessionStorage.setItem(botSessionKey(userId), JSON.stringify(session)); sessionStorage.setItem(`${botSessionKey(userId)}:level`, level); } catch { /* storage may be unavailable */ }
  }, [session, level, loaded, userId]);
  useEffect(() => { setSelected(null); }, [state]);
  useEffect(() => { setResultOpen(!!state.winner); }, [state.winner]);
  useEffect(() => {
    if (!loaded || !started || state.winner || error) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(), elapsed = now - previous; previous = now;
      setSession(current => {
        if (current.state.winner || !current.started) return current;
        const side = current.state.turn, remaining = Math.max(0, (side === 'white' ? current.whiteMs : current.blackMs) - elapsed);
        return { ...current, ...(side === 'white' ? { whiteMs: remaining } : { blackMs: remaining }),
          state: remaining === 0 ? { ...current.state, winner: side === 'white' ? 'black' : 'white' } : current.state };
      });
    }, 200);
    return () => clearInterval(timer);
  }, [loaded, started, state.winner, error]);
  // The robot's turn is shown one step at a time after a short, human-like pause.
  const plan = useRef<{ state: DraughtsState; moves: CheckerMove[] } | null>(null);
  useEffect(() => {
    if (!loaded || !started || state.winner || state.turn !== 'black' || error) return;
    const step = (move: CheckerMove, rest: CheckerMove[]) => {
      try {
        const next = applyDraughtsMove(state, move.from, move.to);
        plan.current = rest.length && !next.winner && next.turn === 'black' ? { state: next, moves: rest } : null;
        setSession(current => current.state === state ? { ...current, state: next } : current);
      } catch { plan.current = null; setError(true); }
    };
    const planned = plan.current?.state === state ? plan.current.moves : null, continued = planned?.[0];
    if (planned && continued) {
      const pause = setTimeout(() => step(continued, planned.slice(1)), ROBOT_STEP_MS);
      return () => clearTimeout(pause);
    }
    let worker: Worker | undefined;
    let cancelled = false;
    let reveal: ReturnType<typeof setTimeout> | undefined;
    const begun = performance.now(), think = robotThinkMs(moves.length, moves.some(m => m.capture !== null));
    const timeout = setTimeout(() => { if (!cancelled) { worker?.terminate(); setError(true); } }, 10000);
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('../../game/draughts/bot.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (event: MessageEvent<{ ok: boolean; result?: BotResult }>) => {
          if (cancelled) return;
          clearTimeout(timeout);
          worker?.terminate();
          const result = event.data.result, first = result?.moves[0];
          if (!event.data.ok || !result || !first) { setError(true); return; }
          reveal = setTimeout(() => { if (!cancelled) step(first, result.moves.slice(1)); }, Math.max(0, think - (performance.now() - begun)));
        };
        worker.onerror = () => { clearTimeout(timeout); worker?.terminate(); if (!cancelled) setError(true); };
        worker.postMessage({ state, level });
      } catch { clearTimeout(timeout); setError(true); }
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); clearTimeout(timeout); clearTimeout(reveal); worker?.terminate(); };
  }, [loaded, started, state, moves, error, retry, level]);

  const play = useCallback((n: number) => {
    if (!myTurn) return;
    const move = moves.find(m => m.from === selected && m.to === n);
    if (move) setSession(current => ({ ...current, state: applyDraughtsMove(current.state, move.from, move.to) }));
    else setSelected(moves.some(m => m.from === n) ? n : null);
  }, [myTurn, moves, selected]);
  const swipe = useCallback((move: CheckerMove) => {
    if (myTurn) setSession(current => current.state === state ? { ...current, state: applyDraughtsMove(current.state, move.from, move.to) } : current);
  }, [myTurn, state]);
  const reset = () => { setError(false); setSelected(null); setSession(newBotSession()); };
  // Rematch: a new practice game at the same level, without passing through the entry screen.
  const rematch = () => { setError(false); setSelected(null); setResultOpen(false); setSession({ ...newBotSession(), started: true }); };
  const exit = () => {
    reset();
    if (userId) { try { sessionStorage.removeItem(botSessionKey(userId)); } catch { /* optional */ } }
    onBack();
  };
  const requestExit = () => { if (draughtsExitPolicy('robot', started && !state.winner).confirm) setExitOpen(true); else exit(); };
  const status = error ? L('Robotul nu a răspuns. Reîncearcă.', 'Робот не ответил. Повтори.') : state.winner === 'draw' ? L('REMIZĂ', 'НИЧЬЯ') : state.winner === 'white' ? L('AI ÎNVINS ROBOTUL!', 'ТЫ ПОБЕДИЛ РОБОТА!') : state.winner === 'black' ? L('ROBOTUL A CÂȘTIGAT', 'РОБОТ ПОБЕДИЛ') : thinking ? L('Robotul gândește…', 'Робот думает…') : state.forced !== null ? L('Continuă captura', 'Продолжай взятие') : moves.some(m => m.capture !== null) ? L('Captură obligatorie', 'Взятие обязательно') : L('Rândul tău', 'Твой ход');
  if (!loaded || !userId) return <main className="draughts-screen"/>;

  return <main className={`draughts-screen kw-room ${winter ? 'winter-app' : ''} ${started ? 'draughts-match' : ''}`}>
    {started ? <Button variant="ghost" size="icon" className="draughts-match-close" aria-label={L('Încheie partida', 'Завершить партию')} title={L('Încheie partida', 'Завершить партию')} onClick={requestExit}><DoorOpen/><span>{L('Ieși', 'Выйти')}</span></Button> : <header className="draughts-top winter-garland-header relative"><NewYearGarland/>
      <div className="kw-room-me flex min-w-0 items-center gap-2"><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? 'EX'} className="h-9 w-9 shrink-0 rounded-sm"/><b className="min-w-0 truncate text-xs">{profile?.ff_nickname ?? 'EX'}</b></div>
      <div className="draughts-header-tools"><h1 className="font-display">{L('DAME', 'ШАШКИ')} <sup className="text-secondary">{L('ROBOT', 'РОБОТ')}</sup></h1>
        <Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Înapoi la moduri', 'Назад к режимам')} onClick={onBack}><Undo2/></Button>
        <Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Acasă', 'Главная')} onClick={onHome}><House/></Button>
        <Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Încheie partida', 'Завершить партию')} onClick={requestExit}><DoorOpen/></Button>
      </div>
    </header>}
    {isAdmin && <div className={started ? 'draughts-practice-assist' : 'draughts-lobby-assist'}><DraughtsAdminAssist key={userId} state={state} started={started} onHint={onHint}/></div>}
    {started && <DraughtsControlToggle/>}
    {!started ? <section className="draughts-lobby">
      <aside className="draughts-lobby-left"><div className="kw-room-panel draughts-description"><h2 className="font-display">EX · {L('ROBOT EXPERT', 'РОБОТ ЭКСПЕРТ')}</h2><img src={cover.url} alt={L('Dame rusești', 'Русские шашки')} width={1254} height={1254}/><h3 className="font-semibold text-gold">{level === 'easy' ? L('DIFICULTATE · UȘOR', 'СЛОЖНОСТЬ · ЛЕГКО') : L('DIFICULTATE · GREU', 'СЛОЖНОСТЬ · ТРУДНО')}</h3><p>{L('Albele încep. Captura este obligatorie, inclusiv înapoi. Continuă captura cu aceeași piesă. Damca merge pe diagonale libere. 10 minute pentru fiecare. DEMO gratuit, fără diamante sau premii.', 'Белые начинают. Взятие обязательно, в том числе назад. Продолжай взятие той же шашкой. Дамка ходит по свободным диагоналям. По 10 минут каждому. Бесплатное ДЕМО, без алмазов и призов.')}</p></div></aside>
      <section className="draughts-lobby-right"><div className="kw-room-panel draughts-seats"><div className="draughts-roster-heading"><span className="flex items-center gap-2"><Bot/>1 VS 1</span><span className="truncate text-secondary">{L('DEMO · FĂRĂ PREMII', 'ДЕМО · БЕЗ ПРИЗОВ')}</span></div><div className="draughts-seat-grid"><div className="kw-room-slot kw-room-slot-filled min-w-0"><span className="truncate">{profile?.ff_nickname ?? 'EX'} ★</span></div><div className="kw-room-slot kw-room-slot-filled min-w-0 gap-2"><Bot className="shrink-0"/><span className="truncate">EX ROBOT</span><span>✓</span></div></div><DraughtsLevelChoice level={level} onChange={setLevel}/></div><div className="draughts-lobby-actions"><Button variant="ghost" className="kw-room-start draughts-start" onClick={() => setSession(current => ({ ...current, started: true }))}><Play/>START</Button></div></section>
    </section> : <>
      <section className="draughts-board-stage">
        <aside className={`checker-player ${myTurn ? 'active' : ''}`}><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? 'EX'} className="h-14 w-14 rounded-md"/><b>{profile?.ff_nickname ?? 'EX'}</b><span className="text-xs text-muted-foreground">{L('ALBE', 'БЕЛЫЕ')}</span><span className="checker-clock">{clock(session.whiteMs)}</span>{state.winner === 'white' && <Crown className="text-gold"/>}<p role="status" className="checker-match-status">{status}</p>{error && <Button variant="outline" size="icon" title={L('Reîncearcă', 'Повторить')} aria-label={L('Reîncearcă', 'Повторить')} onClick={() => { setError(false); setRetry(v => v + 1); }}><RotateCcw/></Button>}{state.winner && <Button variant="outline" size="icon" title={L('Revanșă', 'Реванш')} aria-label={L('Revanșă', 'Реванш')} onClick={rematch}><RotateCcw/></Button>}</aside>
        <DraughtsMatchBoard state={state} moves={moves} selected={selected} enabled={myTurn} hint={hint} label={L('Tabla de dame', 'Шашечная доска')} onSelect={play} onMove={swipe}/>
        <aside className={`checker-player ${thinking ? 'active' : ''}`}><div className="draughts-robot-avatar"><Bot/></div><b>EX ROBOT</b><span className="text-xs text-muted-foreground">{level === 'easy' ? L('UȘOR · NEGRE', 'ЛЕГКО · ЧЁРНЫЕ') : L('GREU · NEGRE', 'ТРУДНО · ЧЁРНЫЕ')}</span><span className="checker-clock">{clock(session.blackMs)}</span>{state.winner === 'black' && <Crown className="text-gold"/>}</aside>
      </section>
    </>}
    <DraughtsExitDialog open={exitOpen} onOpenChange={setExitOpen} opponent="robot" active={started && !state.winner} onConfirm={exit}/>
    <Dialog open={resultOpen && started && !!state.winner} onOpenChange={open => { setResultOpen(open); if (!open) reset(); }}><DialogContent className="draughts-result-dialog z-[150] max-h-[calc(100dvh-24px)] w-[min(340px,calc(100vw-24px))] overflow-y-auto rounded-lg border-secondary">
      <div className="flex items-center gap-3 text-gold">{state.winner === 'white' ? <Crown className="h-8 w-8"/> : <Bot className="h-8 w-8"/>}<DialogTitle>{state.winner === 'white' ? L('Ai învins robotul!', 'Ты победил робота!') : state.winner === 'draw' ? L('Remiză', 'Ничья') : L('Robotul a câștigat', 'Робот победил')}</DialogTitle></div>
      <DialogDescription>{state.winner === 'white' ? L('Aceasta a fost o partidă de antrenament, fără premii. Voucherul săptămânal (7 zile) se câștigă învingând robotul într-o partidă pornită din START.', 'Это была тренировка без призов. Недельный ваучер (7 дней) можно выиграть, победив робота в партии, запущенной через START.') : L('Partidă de antrenament. Nu ai pierdut nimic — cere revanșa!', 'Тренировочная партия. Ты ничего не потерял — требуй реванш!')}</DialogDescription>
      <div className="flex flex-wrap gap-2"><Button onClick={rematch}><RotateCcw/>{L('Revanșă', 'Реванш')}</Button>{state.winner === 'white' && <Button variant="outline" onClick={exit}><Ticket/>{L('Joacă pentru voucher', 'Играть за ваучер')}</Button>}<Button variant="outline" onClick={exit}><Undo2/>{L('Înapoi', 'Назад')}</Button></div>
    </DialogContent></Dialog>
  </main>;
}