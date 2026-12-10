import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Bot, Undo2, Crown, House, LoaderCircle, Play, RotateCcw, Shield, Ticket, DoorOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import { useGameSchedules, useGameOpen } from '@/lib/game-schedule';
import { verifiedRobotAction } from '@/lib/draughts-robot.functions';
import { applyDraughtsMove, initialDraughts, legalDraughtsMoves, type CheckerMove, type DraughtsState } from '@/lib/draughts-rules';
import { ROBOT_STEP_MS, draughtsReplaySteps, robotThinkMs } from '@/lib/draughts-replay';
import { refreshPrizeQueries } from '@/lib/prize-rewards';
import { StoredAvatar } from './Img';
import { DraughtsMatchBoard } from './DraughtsMatchBoard';
import { DraughtsExitDialog } from './DraughtsExitDialog';
import { DraughtsBotGame } from './DraughtsBotGame';
import { DraughtsLevelChoice } from './DraughtsLevelChoice';
import { DraughtsControlToggle } from './DraughtsControlToggle';
import { robotMatchView } from '@/lib/draughts-control';
import type { DraughtsLevel } from '@/lib/draughts-bot';
import { PrizeWallet } from './PrizeWallet';
import { DraughtsVoucherNotice } from './DraughtsVoucherNotice';
import { robotVoucherOffer, type RobotVoucherWaits } from '@/lib/draughts-robot-match';
import cover from '@/assets/draughts-cover.png.asset.json';

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function DraughtsRobotGame({ onBack, onHome }: { onBack: () => void; onHome: () => void }) {
  const [practice, setPractice] = useState<{ level?: DraughtsLevel } | null>(null);
  return practice ? <DraughtsBotGame onBack={() => setPractice(null)} onHome={onHome} {...(practice.level ? { startLevel: practice.level } : {})}/>
    : <VerifiedRobot onBack={onBack} onHome={onHome} onPractice={level => setPractice(level ? { level } : {})}/>;
}

/** Reward matches use only persisted server moves; local practice and admin assistance never enter this view. */
function VerifiedRobot({ onBack, onHome, onPractice }: { onBack: () => void; onHome: () => void; onPractice: (level?: DraughtsLevel) => void }) {
  const { userId, profile } = useAuth();
  const { lang } = useI18n(), winter = useWinter();
  const L = useCallback((ro: string, ru: string) => lang === 'ru' ? ru : ro, [lang]);
  const schedules = useGameSchedules(), open = useGameOpen('russian-draughts');
  const schedule = schedules.data?.find(s => s.game === 'russian-draughts');
  const action = useServerFn(verifiedRobotAction), client = useQueryClient();
  const key = useMemo(() => ['verified-robot', userId], [userId]);
  const q = useQuery({ queryKey: key, queryFn: () => action({ data: { action: 'read' } }), enabled: !!userId, retry: 1, refetchOnMount: 'always', refetchInterval: 15000 });
  const [fresh, setFresh] = useState(false), [busy, setBusy] = useState(false);
  // Both levels are server-owned prize matches; the picked level only sets the robot's strength.
  const [level, setLevel] = useState<DraughtsLevel>('hard'), easy = level === 'easy';
  const locked = useRef(false), refreshedPrize = useRef<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null), [error, setError] = useState<string | null>(null);
  const [exitOpen, setExitOpen] = useState(false), [resultOpen, setResultOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const match = fresh ? null : q.data?.match;
  // Display only: the player's own move at once, then the robot's confirmed reply step by step.
  const [shown, setShown] = useState<DraughtsState | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const state = shown ?? match?.state ?? initialDraughts();
  const moves = useMemo(() => legalDraughtsMoves(state), [state]);
  // Entering never reopens an old result: only a game played now shows its result, and closing it returns to the level choice.
  const played = useRef<string | null>(null), [dismissed, setDismissed] = useState<string | null>(null);
  if (match?.status === 'playing') played.current = match.id;
  const started = robotMatchView(match?.status, match?.id, played.current, dismissed) === 'board', playing = match?.status === 'playing';
  const finished = started && match?.status === 'finished', won = finished && state.winner === 'white';
  const voucher = !!match?.prize_id, monthlyWon = q.data?.prizeKind === 'monthly';
  // Moves do not re-read the cooldowns, so the last known answer is kept while a game is on.
  const lastWaits = useRef<RobotVoucherWaits | null>(null);
  if (q.data?.waits) lastWaits.current = q.data.waits;
  const waits = q.data?.waits ?? lastWaits.current, offer = robotVoucherOffer(level, waits);
  const offset = (q.data?.serverNow ?? now) - (q.dataUpdatedAt || now);
  const whiteMs = match ? Math.max(0, match.white_ms - (playing ? Math.max(0, now + offset - Date.parse(match.turn_at)) : 0)) : 600000;
  const myTurn = playing && state.turn === 'white' && !busy && whiteMs > 0;
  const rewardMode = started && match ? match.reward_eligible : schedule?.reward_mode === 'real';
  const canStart = !busy && !q.isPending && !q.isError && !schedules.isPending && !open.isPending && open.data === true && schedule?.visible === true && schedule.enabled;
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(timer); }, []);
  useEffect(() => { setSelected(null); }, [match?.version, match?.id]);
  useEffect(() => { if (finished) setResultOpen(true); }, [finished, match?.id]);
  useEffect(() => {
    if (!match?.prize_id || refreshedPrize.current === match.prize_id) return;
    refreshedPrize.current = match.prize_id;
    void refreshPrizeQueries(client, userId);
  }, [match?.prize_id, client, userId]);

  const run = useCallback(async (data: Parameters<typeof action>[0]['data']) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      const result = await action({ data });
      client.setQueryData(key, result); setFresh(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : L('Conexiunea s-a întrerupt. Verifică partida.', 'Связь прервана. Проверь матч.'));
      // Read back, never replay an ambiguously committed move/start.
      await q.refetch();
    } finally { locked.current = false; setBusy(false); }
  }, [action, client, key, L, q.refetch]);
  const answer = useCallback(async (move: CheckerMove) => {
    if (locked.current || !match) return;
    locked.current = true; setBusy(true); setError(null);
    const begun = performance.now(), pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
    let local: DraughtsState | null = null;
    try { local = applyDraughtsMove(state, move.from, move.to); setShown(local); } catch { local = null; }
    try {
      const result = await action({ data: { action: 'move', id: match.id, version: match.version, from: move.from, to: move.to } });
      const target = result.match?.state;
      const steps = local && target && !local.winner && local.turn === 'black' ? draughtsReplaySteps(local, target) : null;
      if (local && steps?.length && alive.current) {
        const replies = legalDraughtsMoves(local);
        await pause(Math.max(0, robotThinkMs(replies.length, replies.some(m => m.capture !== null)) - (performance.now() - begun)));
        for (const step of steps.slice(0, -1)) { if (!alive.current) break; setShown(step); await pause(ROBOT_STEP_MS); }
      }
      client.setQueryData(key, result); setFresh(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : L('Conexiunea s-a întrerupt. Verifică partida.', 'Связь прервана. Проверь матч.'));
      // Read back, never replay an ambiguously committed move.
      await q.refetch();
    } finally { setShown(null); locked.current = false; setBusy(false); }
  }, [action, client, key, L, match, state, q.refetch]);
  const play = useCallback((square: number) => {
    if (!myTurn || !match) return;
    const move = moves.find(m => m.from === selected && m.to === square);
    if (move) void answer(move);
    else setSelected(moves.some(m => m.from === square) ? square : null);
  }, [myTurn, match, moves, selected, answer]);
  const swipe = useCallback((move: CheckerMove) => { if (myTurn && match) void answer(move); }, [myTurn, match, answer]);
  // Leaving never waits for the network: the screen closes at once and the match is closed in the background.
  const leave = () => {
    if (locked.current) return;
    if (match?.status === 'playing') {
      void action({ data: { action: 'close', id: match.id } }).then(result => client.setQueryData(key, result), () => client.invalidateQueries({ queryKey: key }));
      setExitOpen(false);
    }
    onBack();
  };
  const status = busy ? L('Robotul gândește…', 'Робот думает…') : error ? error : won ? L('AI ÎNVINS ROBOTUL!', 'ТЫ ПОБЕДИЛ РОБОТА!') : finished ? state.winner === 'draw' ? L('REMIZĂ', 'НИЧЬЯ') : L('ROBOTUL A CÂȘTIGAT', 'РОБОТ ПОБЕДИЛ') : state.forced !== null ? L('Continuă captura', 'Продолжай взятие') : moves.some(m => m.capture !== null) ? L('Captură obligatorie', 'Взятие обязательно') : L('Rândul tău', 'Твой ход');
  return <main className={`draughts-screen kw-room ${winter ? 'winter-app' : ''} ${started ? 'draughts-match' : ''}`}>
    {started ? <Button variant="ghost" size="icon" className="draughts-match-close" aria-label={L('Încheie partida', 'Завершить партию')} title={L('Încheie partida', 'Завершить партию')} disabled={busy} onClick={() => playing ? setExitOpen(true) : leave()}><DoorOpen/><span>{L('Ieși', 'Выйти')}</span></Button> : <header className="draughts-top relative">
      <div className="kw-room-me flex min-w-0 items-center gap-2"><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? 'EX'} className="h-9 w-9 shrink-0 rounded-sm"/><b className="min-w-0 truncate text-xs">{profile?.ff_nickname ?? 'EX'}</b></div>
      <div className="draughts-header-tools"><h1 className="font-display">{L('DAME', 'ШАШКИ')} <sup className="text-secondary">{L('ROBOT', 'РОБОТ')}</sup></h1><Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Înapoi la moduri', 'Назад к режимам')} onClick={onBack}><Undo2/></Button><Button variant="ghost" className="kw-room-iconbtn" aria-label={L('Acasă', 'Главная')} onClick={onHome}><House/></Button></div>
    </header>}
    {started && <DraughtsControlToggle/>}
    {!started ? <section className="draughts-lobby">
      <aside className="draughts-lobby-left"><div className="kw-room-panel draughts-description"><h2 className="font-display">EX · {L('ROBOT EXPERT', 'РОБОТ ЭКСПЕРТ')}</h2><img src={cover.url} alt={L('Dame rusești', 'Русские шашки')} width={1254} height={1254}/><h3 className="font-semibold text-gold">{easy ? L('DIFICULTATE · UȘOR', 'СЛОЖНОСТЬ · ЛЕГКО') : L('DIFICULTATE · GREU', 'СЛОЖНОСТЬ · ТРУДНО')}</h3><p>{L('Albele încep. Captura este obligatorie, inclusiv înapoi. 10 minute/jucător. Participare gratuită: dacă pierzi, soldul rămâne neatins.', 'Белые начинают. Взятие обязательно, в том числе назад. 10 минут на игрока. Участие бесплатно: проигрыш не уменьшает баланс.')}</p></div></aside>
      <section className="draughts-lobby-right"><div className="kw-room-panel draughts-seats"><div className="draughts-roster-heading"><span className="flex shrink-0 items-center gap-2"><Bot/>1 VS 1</span><span className="min-w-0 text-right text-secondary">{!rewardMode ? L('PROBĂ · FĂRĂ PREMII', 'ПРОБА · БЕЗ ПРИЗОВ') : offer === 'monthly' ? L('VOUCHER · 30 ZILE', 'ВАУЧЕР · 30 ДНЕЙ') : offer === 'weekly' ? L('VOUCHER · 7 ZILE', 'ВАУЧЕР · 7 ДНЕЙ') : L('ACUM FĂRĂ PREMIU', 'СЕЙЧАС БЕЗ ПРИЗА')}</span></div><div className="draughts-seat-grid"><div className="kw-room-slot kw-room-slot-filled min-w-0"><span className="truncate">{profile?.ff_nickname ?? 'EX'} ★</span></div><div className="kw-room-slot kw-room-slot-filled min-w-0 gap-2"><Bot className="shrink-0"/><span className="truncate">EX ROBOT</span><span>✓</span></div></div><DraughtsLevelChoice level={level} onChange={setLevel} disabled={busy}/></div>
        <div className="draughts-lobby-foot">
        <div className="min-w-0 space-y-2 px-2 text-sm text-muted-foreground">{rewardMode && <DraughtsVoucherNotice level={level} waits={waits} now={now + offset} onHard={() => setLevel('hard')}/>}{profile?.ff_status !== 'verified' && rewardMode && <p>{L('Verifică profilul Free Fire înainte de START pentru premii.', 'Подтверди профиль Free Fire до START для получения призов.')}</p>}{(error || q.isError) && <p role="alert" className="text-destructive">{error ?? L('Partida nu s-a putut verifica.', 'Матч не удалось проверить.')}</p>}</div>
        <div className="draughts-lobby-actions">{q.isError && <Button variant="outline" onClick={() => void q.refetch()}><RotateCcw/>{L('Reîncearcă', 'Повторить')}</Button>}<Button variant="outline" size="sm" disabled={busy} onClick={() => onPractice()}><Shield/>{L('Antrenament · fără premii', 'Тренировка · без призов')}</Button><Button variant="ghost" className="kw-room-start draughts-start" disabled={!canStart} onClick={() => void run({ action: 'start', level })}>{busy ? <LoaderCircle className="animate-spin"/> : <Play/>}START</Button></div>
        </div>
      </section>
    </section> : <section className="draughts-board-stage">
      <aside className={`checker-player ${myTurn ? 'active' : ''}`}><StoredAvatar bucket="avatars" path={profile?.avatar_url} fallback={profile?.ff_nickname ?? 'EX'} className="h-14 w-14 rounded-md"/><b>{profile?.ff_nickname ?? 'EX'}</b><span className="text-xs text-muted-foreground">{L('ALBE', 'БЕЛЫЕ')}</span><span className="checker-clock">{clock(whiteMs)}</span>{won && <Crown className="text-gold"/>}<p role="status" className="checker-match-status">{status}</p>{(error || q.isError) && <Button variant="outline" size="icon" title={L('Verifică partida', 'Проверить матч')} aria-label={L('Verifică partida', 'Проверить матч')} onClick={() => { setError(null); void q.refetch(); }}><RotateCcw/></Button>}{finished && <Button variant="outline" size="icon" title={L('Rezultatul partidei', 'Результат матча')} aria-label={L('Rezultatul partidei', 'Результат матча')} onClick={() => setResultOpen(true)}><Ticket/></Button>}{finished && <Button variant="outline" size="icon" disabled={busy} title={L('Revanșă', 'Реванш')} aria-label={L('Revanșă', 'Реванш')} onClick={() => { setResultOpen(false); void run({ action: 'start', level: match?.level ?? level }); }}><RotateCcw/></Button>}</aside>
      <DraughtsMatchBoard state={state} moves={moves} selected={selected} enabled={!!myTurn && !q.isError} label={L('Tabla de dame', 'Шашечная доска')} onSelect={play} onMove={swipe}/>
      <aside className={`checker-player ${busy ? 'active' : ''}`}><div className="draughts-robot-avatar"><Bot/></div><b>EX ROBOT</b><span className="text-xs text-muted-foreground">{match?.level === 'easy' ? L('UȘOR · NEGRE', 'ЛЕГКО · ЧЁРНЫЕ') : L('GREU · NEGRE', 'ТРУДНО · ЧЁРНЫЕ')}</span><span className="checker-clock">{clock(match?.black_ms ?? 600000)}</span>{finished && state.winner === 'black' && <Crown className="text-gold"/>}</aside>
    </section>}
    <DraughtsExitDialog open={exitOpen} onOpenChange={setExitOpen} opponent="robot" active={!!playing} prizeMatch busy={busy} onConfirm={leave}/>
    <Dialog open={resultOpen && !!finished} onOpenChange={open => { setResultOpen(open); if (!open && match) setDismissed(match.id); }}><DialogContent className="draughts-result-dialog z-[150] max-h-[calc(100dvh-24px)] w-[min(340px,calc(100vw-24px))] overflow-y-auto rounded-lg border-secondary">
      <div className="flex items-center gap-3 text-gold">{won ? <Crown className="h-8 w-8"/> : <Bot className="h-8 w-8"/>}<DialogTitle>{won ? L('Ai învins robotul!', 'Ты победил робота!') : state.winner === 'draw' ? L('Remiză', 'Ничья') : L('Robotul a câștigat', 'Робот победил')}</DialogTitle></div>
      <DialogDescription>{voucher ? monthlyWon ? L('Voucher de o lună câștigat · 30 de zile. Apare în portofel și îl livrează manual EX GAMING.', 'Выигран ваучер на месяц · 30 дней. Он появится в кошельке, доставку вручную делает EX GAMING.') : L('Voucher de o săptămână câștigat · 7 zile. Apare în portofel și îl livrează manual EX GAMING.', 'Выигран ваучер на неделю · 7 дней. Он появится в кошельке, доставку вручную делает EX GAMING.') : won && match?.reward_eligible ? L('Ai câștigat partida, dar premiul pentru acest nivel l-ai luat deja.', 'Ты выиграл партию, но приз за этот уровень уже получен.') : won ? L('Victorie înregistrată. Această partidă nu era eligibilă pentru premii.', 'Победа записана. Этот матч не участвовал в выдаче призов.') : L('Nu ai pierdut diamante. Mai încearcă!', 'Алмазы не потеряны. Попробуй ещё!')}</DialogDescription>
      {voucher && <div className="flex items-center gap-3 border-y border-border py-4 text-gold"><Ticket className="h-8 w-8 shrink-0"/><div><b>{monthlyWon ? L('Voucher de o lună', 'Ваучер на месяц') : L('Voucher de o săptămână', 'Ваучер на неделю')}</b><p className="text-xs text-muted-foreground">{L('În așteptarea livrării', 'Ожидает доставки')}</p></div></div>}
      {!voucher && won && match?.reward_eligible && <DraughtsVoucherNotice won level={match.level} waits={waits} now={now + offset}/>}
      {!voucher && won && match?.reward_eligible && match.level === 'easy' && !waits?.monthlyAt && <Button variant="outline" className="border-gold/60 text-gold" disabled={busy} onClick={() => { setResultOpen(false); setLevel('hard'); void run({ action: 'start', level: 'hard' }); }}><Shield/>{L('Joacă pe Greu · voucher de o lună', 'Играть на трудном · ваучер на месяц')}</Button>}
      <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => { setResultOpen(false); void run({ action: 'start', level: match?.level ?? level }); }}>{busy ? <LoaderCircle className="animate-spin"/> : <RotateCcw/>}{L('Revanșă', 'Реванш')}</Button>{voucher && <div onClick={() => setResultOpen(false)}><PrizeWallet label/></div>}<Button variant="outline" onClick={leave}><Undo2/>{L('Înapoi', 'Назад')}</Button></div>
    </DialogContent></Dialog>
  </main>;
}