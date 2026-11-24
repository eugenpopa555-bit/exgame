import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Bot, ChevronLeft, Crown, Home, Play, RotateCcw, Shield, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import { legalDraughtsMoves, applyDraughtsMove, type CheckerMove, type DraughtsState } from '@/lib/draughts-rules';
import { applyBotTurn, type BotResult } from '@/lib/draughts-bot';
import { botSessionKey, newBotSession, parseBotSession } from '@/lib/draughts-bot-session';
import { StoredAvatar } from './Img';
import { NewYearGarland } from './NewYearDecor';
import cover from '@/assets/draughts-cover.png.asset.json';
import { DraughtsAdminAssist } from './DraughtsAdminAssist';

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Local free practice is deliberately separate from authoritative online rooms and wallets. */
export function DraughtsBotGame({ onBack, onHome }: { onBack: () => void; onHome: () => void }) {
  const { userId, profile, isAdmin } = useAuth();
  const { lang } = useI18n(), winter = useWinter();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const [session, setSession] = useState(newBotSession);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const { state, started } = session;
  const moves = useMemo(() => legalDraughtsMoves(state), [state]);
  const myTurn = started && !state.winner && state.turn === 'white';
  const thinking = started && !state.winner && state.turn === 'black' && !error;
  const [suggestion, setSuggestion] = useState<{ state: DraughtsState; move: CheckerMove | null } | null>(null);
  const onHint = useCallback((position: DraughtsState, move: CheckerMove | null) => setSuggestion({ state: position, move }), []);
  const hint = isAdmin && myTurn && suggestion?.state === state ? suggestion.move : null;
  const notation = (square: number) => `${String.fromCharCode(97 + square % 8)}${Math.floor(square / 8) + 1}`;

  useEffect(() => {
    if (!userId) return;
    try { setSession(parseBotSession(sessionStorage.getItem(botSessionKey(userId))) ?? newBotSession()); }
    catch { setSession(newBotSession()); }
    setLoaded(true);
  }, [userId]);
  useEffect(() => {
    if (!loaded || !userId) return;
    try { sessionStorage.setItem(botSessionKey(userId), JSON.stringify(session)); } catch { /* storage may be unavailable */ }
  }, [session, loaded, userId]);
  useEffect(() => { setSelected(null); }, [state]);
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
  useEffect(() => {
    if (!loaded || !started || state.winner || state.turn !== 'black' || error) return;
    let worker: Worker | undefined;
    let cancelled = false;
    const timeout = setTimeout(() => { if (!cancelled) { worker?.terminate(); setError(true); } }, 10000);
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('../../game/draughts/bot.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (event: MessageEvent<{ ok: boolean; result?: BotResult }>) => {
          if (cancelled) return;
          clearTimeout(timeout);
          const result = event.data.result;
          if (!event.data.ok || !result?.moves.length) { setError(true); return; }
          try {
            const next = applyBotTurn(state, result.moves);
            setSession(current => current.state === state ? { ...current, state: next } : current);
          } catch { setError(true); }
          worker?.terminate();
        };
        worker.onerror = () => { clearTimeout(timeout); worker?.terminate(); if (!cancelled) setError(true); };
        worker.postMessage({ state });
      } catch { clearTimeout(timeout); setError(true); }
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); clearTimeout(timeout); worker?.terminate(); };
  }, [loaded, started, state, error, retry]);

  const play = (n: number) => {
    if (!myTurn) return;
    const move = moves.find(m => m.from === selected && m.to === n);
    if (move) setSession(current => ({ ...current, state: applyDraughtsMove(current.state, move.from, move.to) }));
    else setSelected(moves.some(m => m.from === n) ? n : null);
  };
  const reset = () => { setError(false); setSelected(null); setSession(newBotSession()); };
  const exit = () => {
    if (started && !state.winner && !window.confirm(L('Închei partida cu robotul?', 'Завершить партию с роботом?'))) return;
    reset();
    if (userId) { try { sessionStorage.removeItem(botSessionKey(userId)); } catch { /* optional */ } }
    onBack();
  };
  if (!loaded || !userId) return <main className="draughts-screen"/>;

  return <main className={`draughts-screen kw-room ${winter ? 'winter-app' : ''}`}>
    <header className="draughts-top winter-garland-header relative"><NewYearGarland/>
      <div className="kw-room-me flex min-w-0 items-center gap-2"><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? 'EX'} className="h-9 w-9 shrink-0 rounded-sm"/><b className="min-w-0 truncate text-xs">{profile?.ff_nickname ?? 'EX'}</b></div>
      <div className="draughts-header-tools"><h1 className="font-display">{L('DAME', 'ШАШКИ')} <sup className="text-secondary">{L('ROBOT', 'РОБОТ')}</sup></h1>
        {isAdmin && <DraughtsAdminAssist key={userId} state={state} started={started} onHint={onHint}/>}
        <Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Înapoi la moduri', 'Назад к режимам')} onClick={onBack}><ChevronLeft/></Button>
        <Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Acasă', 'Главная')} onClick={onHome}><Home/></Button>
        <Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Încheie partida', 'Завершить партию')} onClick={exit}><X/></Button>
      </div>
    </header>
    {!started ? <section className="draughts-lobby">
      <aside className="draughts-lobby-left"><div className="kw-room-panel draughts-description"><h2 className="font-display">EX · {L('ROBOT EXPERT', 'РОБОТ ЭКСПЕРТ')}</h2><img src={cover.url} alt={L('Dame rusești', 'Русские шашки')} width={1254} height={1254}/><h3 className="font-semibold text-gold">{L('DIFICULTATE · FOARTE GREU', 'СЛОЖНОСТЬ · ОЧЕНЬ ТРУДНО')}</h3><p>{L('Albele încep. Captura este obligatorie, inclusiv înapoi. Continuă captura cu aceeași piesă. Damca merge pe diagonale libere. 10 minute pentru fiecare. DEMO gratuit, fără diamante sau premii.', 'Белые начинают. Взятие обязательно, в том числе назад. Продолжай взятие той же шашкой. Дамка ходит по свободным диагоналям. По 10 минут каждому. Бесплатное ДЕМО, без алмазов и призов.')}</p></div></aside>
      <section className="draughts-lobby-right"><div className="kw-room-panel draughts-seats"><div className="draughts-roster-heading"><span className="flex items-center gap-2"><Bot/>1 VS 1</span><span className="truncate text-secondary">{L('DEMO · FĂRĂ PREMII', 'ДЕМО · БЕЗ ПРИЗОВ')}</span></div><div className="draughts-seat-grid"><div className="kw-room-slot kw-room-slot-filled min-w-0"><span className="truncate">{profile?.ff_nickname ?? 'EX'} ★</span></div><div className="kw-room-slot kw-room-slot-filled min-w-0 gap-2"><Bot className="shrink-0"/><span className="truncate">EX ROBOT</span><span>✓</span></div></div><div className="draughts-bot-badge"><Shield/><strong>{L('EXPERT', 'ЭКСПЕРТ')}</strong><span>{L('FOARTE GREU', 'ОЧЕНЬ ТРУДНО')}</span></div></div><div className="draughts-lobby-actions"><Button variant="ghost" className="kw-room-start draughts-start" onClick={() => setSession(current => ({ ...current, started: true }))}><Play/>START</Button></div></section>
    </section> : <>
      <section className="draughts-board-stage">
        <aside className={`checker-player ${myTurn ? 'active' : ''}`}><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? 'EX'} className="h-14 w-14 rounded-md"/><b>{profile?.ff_nickname ?? 'EX'}</b><span className="text-xs text-muted-foreground">{L('ALBE', 'БЕЛЫЕ')}</span><span className="checker-clock">{clock(session.whiteMs)}</span>{state.winner === 'white' && <Crown className="text-gold"/>}</aside>
        <div className="draughts-board" role="group" aria-label={L('Tabla de dame', 'Шашечная доска')}>{Array.from({ length: 64 }, (_, i) => {
          const x = i % 8, y = 7 - Math.floor(i / 8), n = y * 8 + x;
          const p = state.pieces.find(p => p.x === x && p.y === y), target = myTurn && moves.some(m => m.from === selected && m.to === n);
          return <Button variant="ghost" key={n} className={`checker-cell ${(x + y) % 2 ? 'dark-cell' : ''} ${selected === n ? 'selected' : ''} ${target ? 'target' : ''} ${hint?.from === n ? 'hint-from' : ''} ${hint?.to === n ? 'hint-to' : ''}`} disabled={!myTurn || (x + y) % 2 === 0} aria-label={`${String.fromCharCode(97 + x)}${y + 1}${p ? ` ${p.side}${p.king ? ' king' : ''}` : ''}`} aria-pressed={selected === n} onClick={() => play(n)}>{p && <span className={`checker-piece ${p.side === 'black' ? 'black' : ''} ${state.captured.includes(n) ? 'captured' : ''}`}>{p.king && <Crown/>}</span>}{hint?.to === n && <ArrowUpRight className="draughts-hint-arrow" aria-hidden/>}</Button>;
        })}</div>
        <aside className={`checker-player ${thinking ? 'active' : ''}`}><div className="draughts-robot-avatar"><Bot/></div><b>EX ROBOT</b><span className="text-xs text-muted-foreground">{L('EXPERT · NEGRE', 'ЭКСПЕРТ · ЧЁРНЫЕ')}</span><span className="checker-clock">{clock(session.blackMs)}</span>{state.winner === 'black' && <Crown className="text-gold"/>}</aside>
      </section>
      <footer className="draughts-bottom"><p role="status">{error ? L('Robotul nu a răspuns. Reîncearcă.', 'Робот не ответил. Повтори.') : state.winner === 'draw' ? L('REMIZĂ', 'НИЧЬЯ') : state.winner === 'white' ? L('AI ÎNVINS ROBOTUL!', 'ТЫ ПОБЕДИЛ РОБОТА!') : state.winner === 'black' ? L('ROBOTUL A CÂȘTIGAT', 'РОБОТ ПОБЕДИЛ') : thinking ? L('Robotul gândește…', 'Робот думает…') : state.forced !== null ? L('Continuă captura', 'Продолжай взятие') : moves.some(m => m.capture !== null) ? L('Rândul tău · captură obligatorie', 'Твой ход · взятие обязательно') : L('Rândul tău', 'Твой ход')}{hint && <span className="ml-2 text-gold">{notation(hint.from)} → {notation(hint.to)}</span>}</p><div className="flex gap-2">{error && <Button variant="outline" size="sm" onClick={() => { setError(false); setRetry(v => v + 1); }}><RotateCcw/>{L('Reîncearcă', 'Повторить')}</Button>}{state.winner && <Button size="sm" onClick={reset}><RotateCcw/>{L('Din nou', 'Ещё раз')}</Button>}<span className="self-center text-xs text-secondary">DEMO</span></div></footer>
    </>}
  </main>;
}