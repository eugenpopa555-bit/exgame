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
import { requestReactionPreview, useGatesSettled, useReactionPreview } from '@/lib/entry-flow';
import { REACTION_COIN_MS, REACTION_ROUNDS, asReactionStatus, averageReaction, reactionSeconds, reactionVerdict, type ReactionStatus } from '@/lib/reaction-training';
import coinArt from '@/assets/ticket-cube/ff-coin.webp.asset.json';
import voiceRo from '@/assets/ticket-cube/react-voice-ro.mp3.asset.json';
import voiceRu from '@/assets/ticket-cube/react-voice-ru.mp3.asset.json';

const INTRO_MS = 4400, TITLE_MS = 2300, VOICE_AT = 750;
const EARLIER = ['spin', 'cube'] as const;
/** Coins that drift in around the sentence while the voice speaks: left %, top %, width cqw. */
const FLOATING = [[14, 16, 20], [80, 12, 15], [88, 40, 22], [10, 70, 17], [74, 78, 24], [44, 88, 14], [50, 14, 12]] as const;

type Phase = 'intro' | 'title' | 'play' | 'result';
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
  const times = useRef<number[]>([]);
  const shown = useRef<{ id: number; at: number } | null>(null);
  const voice = useRef<HTMLAudioElement | null>(null);

  const begin = (kind: 'daily' | 'preview') => { times.current = []; shown.current = null; setRound(0); setCoin(null); setPop(null); setScore(null); setPhase('intro'); setRun(kind); };
  const close = () => { voice.current?.pause(); voice.current = null; setRun(null); setCoin(null); setScore(null); };
  useEffect(() => { close(); }, [userId]);
  useEffect(() => () => { voice.current?.pause(); }, []);

  const waiting = active && !!status.data && !status.data.done;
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
      ids.push(window.setTimeout(() => {
        if (!menuSoundsEnabled()) return;
        const audio = new Audio(lang === 'ru' ? voiceRu.url : voiceRo.url);
        voice.current = audio;
        void audio.play().catch(() => { /* the sentence stays on screen when the phone blocks sound */ });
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
      setPhase('result');
      reactSounds.result(reactionVerdict(hits, average) !== 'slow');
      if (run === 'daily') {
        // The result is only remembered; a failed save must not keep the player out of the app.
        client.setQueryData(key, { done: true });
        pass.used(false);
        // The request is sent only once it is awaited.
        void supabase.rpc('reaction_training_finish', { _hits: hits, _avg_ms: Math.min(5000, average) }).then(() => pass.recheck(), () => undefined);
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
      {phase === 'intro' && <div className="rt-intro">
        {FLOATING.map(([left, top, width], i) => <img key={i} className="rt-float" src={coinArt.url} alt="" draggable={false} style={{ left: `${left}%`, top: `${top}%`, width: `${width}cqw`, '--i': i } as CSSProperties} />)}
        <p className="rt-say">{L('Hai să văd cât de rapid ești!', 'Давай посмотрим, насколько ты быстрый!')}</p>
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

      {phase === 'result' && score && <div className="rt-result" data-verdict={verdict}>
        <span className="rt-medal"><img src={coinArt.url} alt="" width={384} height={384} draggable={false} /><i className="rt-coin-shine" aria-hidden="true" /></span>
        <h2 className="rt-verdict">{verdictText}</h2>
        <p className="rt-note">{verdictNote}</p>
        <dl className="rt-stats">
          <div><dt>{L('Reacție medie', 'Средняя реакция')}</dt><dd>{score.hits > 0 ? `${reactionSeconds(score.average)} ${L('s', 'с')}` : '—'}</dd></div>
          <div><dt>{L('Monede prinse', 'Поймано монет')}</dt><dd>{score.hits} / {REACTION_ROUNDS}</dd></div>
        </dl>
        <button type="button" className="rt-button" onClick={close}>{L('CONTINUĂ', 'ДАЛЕЕ')}</button>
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
      <div><h2 className="text-xl">{L('Antrenament de reacție', 'Тренировка реакции')}</h2><p className="text-sm text-muted-foreground">{L('O dată pe zi, după roată și cub, jucătorii prind 10 monede. Administratorii nu văd roata, cubul și antrenamentul la intrare.', 'Раз в день после колеса и куба игроки ловят 10 монет. Администраторы не видят колесо, куб и тренировку при входе.')}</p></div>
    </div>
    <Button type="button" onClick={requestReactionPreview}>{L('Probează acum', 'Попробовать сейчас')}</Button>
  </section>;
}
