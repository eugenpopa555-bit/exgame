import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { Timer } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGamePath } from '@/lib/feedback';
import { menuSoundsEnabled, reactSounds } from '@/lib/menu-sounds';
import { useEntryPass } from '@/lib/entry-gifts';
import { requestMissionsIntro, requestReactionPreview, useGateReport, useGatesSettled, useReactionPreview } from '@/lib/entry-flow';
import { REACTION_COIN_MS, REACTION_ROUNDS, asReactionStatus, averageReaction, reactionSeconds, reactionVerdict, type ReactionStatus } from '@/lib/reaction-training';
import { useEntryCover, usePreloadImages } from '@/lib/perf-engine';
import { bankPileCount } from '@/lib/coin-bank';
import { coinBankKey, useCoinBalance } from '@/lib/use-coin-bank';
import { BankArt } from './CoinBank';
import coinArt from '@/assets/ticket-cube/ff-coin.webp.asset.json';
import voiceRo from '@/assets/ticket-cube/react-voice-ro.mp3.asset.json';
import voiceRu from '@/assets/ticket-cube/react-voice-ru.mp3.asset.json';

const INTRO_MS = 4400, TITLE_MS = 2300, VOICE_AT = 750;
const EARLIER = ['spin', 'cube'] as const;
/** The caught coins fall into the bank one after another before the verdict. */
const DROP_STEP_MS = 280, FLY_MS = 550, FALL_MS = 500, BANK_REST_MS = 1300;

type Phase = 'intro' | 'title' | 'play' | 'bank' | 'result';
type Coin = { id: number; x: number; y: number };

/** After the entry reel and the cube: the screen darkens, a voice challenges the player, then ten coins test how fast they react. */
export function ReactionTrainingGate() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  // The owner asked that administrators never get the entry screens, except one-offs prepared for them.
  const pass = useEntryPass('training');
  const active = pass.active;
  const key = ['reaction-training', userId] as const;
  const status = useQuery({
    queryKey: key, enabled: active, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: true,
    queryFn: async (): Promise<ReactionStatus | null> => { const { data, error } = await supabase.rpc('reaction_training_status'); return error ? null : asReactionStatus(data); },
  });
  const settled = useGatesSettled(EARLIER);
  const previewTick = useReactionPreview();
  const seenPreview = useRef(0);
  const [run, setRun] = useState<'daily' | 'preview' | null>(null);
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState(0);
  const [coin, setCoin] = useState<Coin | null>(null);
  const [pop, setPop] = useState<(Coin & { ms: number }) | null>(null);
  const [score, setScore] = useState<{ hits: number; average: number } | null>(null);
  const bank = useCoinBalance();
  const [banked, setBanked] = useState<{ before: number; hits: number } | null>(null);
  const [landed, setLanded] = useState(0);
  const times = useRef<number[]>([]);
  const shown = useRef<{ id: number; at: number } | null>(null);
  const voice = useRef<HTMLAudioElement | null>(null);

  const begin = (kind: 'daily' | 'preview') => { times.current = []; shown.current = null; setRound(0); setCoin(null); setPop(null); setScore(null); setBanked(null); setLanded(0); setPhase('intro'); setRun(kind); };
  const close = () => { voice.current?.pause(); voice.current = null; setRun(null); setCoin(null); setScore(null); };
  // An administrator's one-off training is followed by the missions intro, as it is for players.
  const leave = () => { const daily = run === 'daily'; close(); if (daily) requestMissionsIntro(); };
  useEffect(() => { close(); }, [userId]);
  useEffect(() => () => { voice.current?.pause(); }, []);

  const waiting = active && !!status.data && !status.data.done;
  // The missions intro waits for the training exactly as the training waits for the reel and the cube.
  useGateReport('training', !userId ? 'idle' : pass.loading || (active && status.isPending) || !settled ? 'loading' : run === 'daily' || (waiting && !inGame) ? 'open' : 'idle');
  useEffect(() => { if (!run && waiting && settled && !inGame) begin('daily'); }, [run, waiting, settled, inGame]);
  useEffect(() => {
    if (previewTick === seenPreview.current) return;
    seenPreview.current = previewTick;
    if (!run) begin('preview');
  }, [previewTick, run]);

  // Dark screen with the spoken challenge, then the title, then the coins.
  useEffect(() => {
    if (!run || (phase !== 'intro' && phase !== 'title')) return;
    const ids: number[] = [];
    if (phase === 'intro') {
      reactSounds.dark();
      ids.push(window.setTimeout(() => reactSounds.eyes(), VOICE_AT - 250));
      ids.push(window.setTimeout(() => {
        if (!menuSoundsEnabled()) return;
        const audio = new Audio(lang === 'ru' ? voiceRu.url : voiceRo.url);
        voice.current = audio;
        void audio.play().catch(() => { /* the eyes still light up when the phone blocks sound */ });
      }, VOICE_AT));
      ids.push(window.setTimeout(() => setPhase('title'), INTRO_MS));
    } else {
      reactSounds.title();
      ids.push(window.setTimeout(() => setPhase('play'), TITLE_MS));
    }
    return () => { ids.forEach((id) => window.clearTimeout(id)); };
    // The language is fixed for a run; changing it must not restart the intro.
  }, [run, phase]);

  // One coin at a time: it appears somewhere new after a short random wait and leaves if nobody catches it.
  useEffect(() => {
    if (!run || phase !== 'play') return;
    if (round >= REACTION_ROUNDS) {
      const hits = times.current.length, average = averageReaction(times.current);
      setScore({ hits, average });
      // Nothing caught, nothing to put in the bank.
      if (hits > 0) { setBanked({ before: bank.data ?? 0, hits }); setLanded(0); setPhase('bank'); }
      else { setPhase('result'); reactSounds.result(false); }
      if (run === 'daily') {
        // The result is only remembered; a failed save must not keep the player out of the app.
        client.setQueryData(key, { done: true });
        pass.used(false);
        // The request is sent only once it is awaited.
        void supabase.rpc('reaction_training_finish', { _hits: hits, _avg_ms: Math.min(5000, average) }).then(() => { pass.recheck(); void client.invalidateQueries({ queryKey: coinBankKey(userId) }); }, () => undefined);
      }
      return;
    }
    const wait = 450 + Math.random() * 750, id = round + 1;
    const appear = window.setTimeout(() => {
      shown.current = { id, at: performance.now() };
      setCoin({ id, x: 16 + Math.random() * 68, y: 18 + Math.random() * 60 });
      reactSounds.appear();
    }, wait);
    const leave = window.setTimeout(() => { shown.current = null; setCoin(null); reactSounds.miss(); setRound((n) => n + 1); }, wait + REACTION_COIN_MS);
    return () => { window.clearTimeout(appear); window.clearTimeout(leave); };
  }, [run, phase, round]);

  // The caught coins drop into the bank with a clink each, then the verdict follows.
  useEffect(() => {
    if (!run || phase !== 'bank' || !banked) return;
    const ids: number[] = [];
    for (let i = 0; i < banked.hits; i += 1) ids.push(window.setTimeout(() => { reactSounds.clink(i); setLanded(i + 1); try { navigator.vibrate?.(8); } catch { /* no vibration on this phone */ } }, 200 + i * DROP_STEP_MS + FLY_MS + FALL_MS * 0.7));
    ids.push(window.setTimeout(() => {
      setPhase('result');
      if (score) reactSounds.result(reactionVerdict(score.hits, score.average) !== 'slow');
    }, 200 + banked.hits * DROP_STEP_MS + FLY_MS + FALL_MS + BANK_REST_MS));
    return () => { ids.forEach((id) => window.clearTimeout(id)); };
  }, [run, phase, banked]);

  usePreloadImages(active, [coinArt.url]);
  useEntryCover(!!run);
  const grab = (target: Coin) => {
    const live = shown.current;
    if (!live || live.id !== target.id) return;
    shown.current = null;
    const ms = Math.max(1, Math.round(performance.now() - live.at));
    times.current.push(ms);
    reactSounds.grab(ms);
    try { navigator.vibrate?.(18); } catch { /* no vibration on this phone */ }
    setPop({ ...target, ms });
    setCoin(null);
    setRound((n) => n + 1);
  };

  if (!run || typeof document === 'undefined') return null;
  const verdict = score ? reactionVerdict(score.hits, score.average) : 'slow';
  const verdictText = verdict === 'lightning' ? L('EȘTI FULGER!', 'ТЫ МОЛНИЯ!') : verdict === 'good' ? L('EȘTI BUN!', 'ТЫ ХОРОШ!') : L('PREA ÎNCET', 'СЛИШКОМ МЕДЛЕННО');
  const verdictNote = verdict === 'lightning' ? L('Reacție de profesionist.', 'Реакция как у профи.') : verdict === 'good' ? L('Reacționezi bine. Mâine și mai rapid!', 'Хорошая реакция. Завтра ещё быстрее!') : L('Mai antrenează-te, mâine încerci din nou.', 'Тренируйся, завтра попробуешь снова.');
  return createPortal(<div className="rt-gate" role="dialog" aria-modal="true" aria-label={L('Antrenament de reacție', 'Тренировка реакции')} data-phase={phase}>
    <span key={phase} className="rt-blink" aria-hidden="true" />
    <div className="rt-stage">
      {phase === 'intro' && <div className="rt-eyes" role="img" aria-label={L('Hai să văd cât de rapid ești!', 'Давай посмотрим, насколько ты быстрый!')}>
        <span className="rt-eye"><span className="rt-eye-shape"><i /></span></span>
        <span className="rt-eye rt-eye-right"><span className="rt-eye-shape"><i /></span></span>
      </div>}

      {phase === 'title' && <h2 className="rt-title" data-long={lang === 'ru' ? 'true' : undefined}>{L('TRENING', 'ТРЕНИРОВКА')}</h2>}

      {phase === 'play' && <>
        <p className="rt-progress">{Math.min(round + 1, REACTION_ROUNDS)} / {REACTION_ROUNDS}</p>
        {pop && <span key={`pop-${pop.id}`} className="rt-pop" style={{ left: `${pop.x}%`, top: `${pop.y}%` }} aria-hidden="true"><i />{reactionSeconds(pop.ms)} {L('s', 'с')}</span>}
        {coin && <button key={coin.id} type="button" className="rt-coin" style={{ left: `${coin.x}%`, top: `${coin.y}%` }} aria-label={L('Monedă', 'Монета')}
          onPointerDown={() => grab(coin)} onClick={() => grab(coin)}>
          <img src={coinArt.url} alt="" width={384} height={384} draggable={false} /><i className="rt-coin-shine" aria-hidden="true" />
        </button>}
      </>}

      {phase === 'bank' && banked && <div className="rt-bank">
        <p className="rt-bank-count" aria-live="polite"><img src={coinArt.url} alt="" width={64} height={64} draggable={false} />+{landed}</p>
        <div className="rt-bank-art">
          {Array.from({ length: banked.hits }, (_, i) => <img key={i} className="rt-bank-fly" src={coinArt.url} alt="" draggable={false} style={{ '--i': i, '--x': `${((i * 3) % 7 - 3) * 8}cqw` } as CSSProperties} />)}
          <BankArt coins={Math.min(18, bankPileCount(banked.before))} dropping={banked.hits} firstDropMs={200 + FLY_MS} stepMs={DROP_STEP_MS} />
          <i key={landed} className={landed ? 'rt-bank-flash' : ''} aria-hidden="true" />
        </div>
        <p className="rt-bank-label">{L('Monedele cad în banca ta', 'Монеты падают в твой банк')}</p>
      </div>}

      {phase === 'result' && score && <div className="rt-result" data-verdict={verdict}>
        <span className="rt-medal"><img src={coinArt.url} alt="" width={384} height={384} draggable={false} /><i className="rt-coin-shine" aria-hidden="true" /></span>
        <h2 className="rt-verdict">{verdictText}</h2>
        <p className="rt-note">{verdictNote}</p>
        <dl className="rt-stats">
          <div><dt>{L('Reacție medie', 'Средняя реакция')}</dt><dd>{score.hits > 0 ? `${reactionSeconds(score.average)} ${L('s', 'с')}` : '—'}</dd></div>
          <div><dt>{L('Monede prinse', 'Поймано монет')}</dt><dd>{score.hits} / {REACTION_ROUNDS}</dd></div>
        </dl>
        {score.hits > 0 && <p className="rt-banked"><img src={coinArt.url} alt="" width={64} height={64} draggable={false} />+{score.hits} {L('în bancă', 'в банке')}</p>}
        <button type="button" className="rt-button" onClick={leave}>{L('CONTINUĂ', 'ДАЛЕЕ')}</button>
      </div>}
    </div>
  </div>, document.body);
}

/** Administrators never get the entry screens, so Admin has a button to watch the training once; nothing is saved. */
export function ReactionTrainingAdmin() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Timer className="size-6" /></span>
      <div><h2 className="text-xl">{L('Antrenament de reacție', 'Тренировка реакции')}</h2><p className="text-sm text-muted-foreground">{L('O dată pe zi, după roată și cub, jucătorii prind 10 monede, care cad în banca lor. Administratorii nu văd roata, cubul și antrenamentul la intrare.', 'Раз в день после колеса и куба игроки ловят 10 монет, которые падают в их банк. Администраторы не видят колесо, куб и тренировку при входе.')}</p></div>
    </div>
    <Button type="button" onClick={requestReactionPreview}>{L('Probează acum', 'Попробовать сейчас')}</Button>
  </section>;
}
