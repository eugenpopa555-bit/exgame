import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Check, Heart, MessageCircle, PlusCircle, Target, UserCheck, UserPlus, Video, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGamePath } from '@/lib/feedback';
import { missionSounds, reactSounds } from '@/lib/menu-sounds';
import { requestMissionsIntro, useGatesSettled, useMissionsIntroRequest } from '@/lib/entry-flow';
import { useEntryCover, usePreloadImages } from '@/lib/perf-engine';
import { bankPileCount, formatCoins } from '@/lib/coin-bank';
import { coinBankKey, useCoinBalance } from '@/lib/use-coin-bank';
import { claimMission, missionsStatus } from '@/lib/missions.functions';
import { FF_MISSIONS, MISSION_COINS, chisinauDay, claimButton, exMissionsFor, missionDone, missionShare, missionText, missionsIntroKey, missionsKey, type Mission, type MissionGroup, type MissionKind, type MissionPlan, type MissionsStatus } from '@/lib/missions';
import { BackButton } from './BackButton';
import { BankArt, coinImage } from './CoinBank';
import blueFrame from '@/assets/missions/mission-blue.webp.asset.json';
import goldFrame from '@/assets/missions/mission-gold.webp.asset.json';
import violetFrame from '@/assets/missions/mission-violet.webp.asset.json';

type Tone = 'blue' | 'gold' | 'violet';
const FRAME: Record<Tone, string> = { blue: blueFrame.url, gold: goldFrame.url, violet: violetFrame.url };
const ICON: Partial<Record<MissionKind, LucideIcon>> = { videos: Video, stories: PlusCircle, likes: Heart, friends: UserPlus, comments: MessageCircle, follows: UserCheck };
const toneOf = (kind: MissionKind): Tone => (kind === 'kills' ? 'blue' : kind === 'games' ? 'gold' : 'violet');
const titleSize = (text: string) => (text.length <= 15 ? 5.6 : text.length <= 18 ? 4.8 : text.length <= 22 ? 4.1 : 3.6);

/** One mission inside the owner's frame: the label, the task, the count and the bar are drawn over the supplied artwork. */
export function MissionCard({ mission, lang, order = 0, loading = false, enter = false }: { mission: Mission; lang: 'ro' | 'ru'; order?: number; loading?: boolean; enter?: boolean }) {
  const tone = toneOf(mission.kind), text = missionText(mission.kind, mission.target, lang), Icon = ICON[mission.kind] ?? Target;
  const done = missionDone(mission);
  return <div className={`ms-card ms-${tone} ${enter ? 'ms-enter' : ''}`} data-done={done ? 'true' : undefined} data-mission={mission.kind}
    style={{ '--ms-order': order, '--ms-title': `${titleSize(text)}cqw`, '--ms-share': `${missionShare(mission) * 100}%` } as CSSProperties}>
    <img className="ms-frame" src={FRAME[tone]} alt="" width={1440} height={480} draggable={false} />
    <span className="ms-label">{lang === 'ru' ? 'ТВОЯ МИССИЯ' : 'MISIUNEA TA'}</span>
    {tone === 'violet' && <span className="ms-icon" aria-hidden="true"><Icon /></span>}
    <strong className="ms-title">{text}</strong>
    <span className="ms-count">{mission.progress === null ? '—' : Math.min(mission.progress, mission.target)} / {mission.target}</span>
    <span className="ms-bar" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={mission.target} aria-valuenow={Math.min(mission.progress ?? 0, mission.target)}><i className={loading ? 'ms-bar-load' : ''} /></span>
    {done && <span className="ms-done" aria-hidden="true"><Check /></span>}
  </div>;
}

/** The claimed coins fall into the bank, counted as they land. */
function BankDrop({ coins, before, onDone }: { coins: number; before: number; onDone: () => void }) {
  const shown = Math.min(12, coins);
  const [landed, setLanded] = useState(0);
  const finish = useRef(onDone);
  finish.current = onDone;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The bank sits at the end of the page: bring it into view so the falling coins are seen.
    box.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
    const ids: number[] = [];
    for (let i = 0; i < shown; i += 1) ids.push(window.setTimeout(() => { reactSounds.clink(i); setLanded(Math.round(((i + 1) / shown) * coins)); try { navigator.vibrate?.(8); } catch { /* no vibration on this phone */ } }, 150 + i * 170 + 350));
    ids.push(window.setTimeout(() => finish.current(), 150 + shown * 170 + 500 + 1900));
    return () => { ids.forEach((id) => window.clearTimeout(id)); };
  }, [shown, coins]);
  return <div className="ms-bank" data-testid="mission-bank" ref={box}>
    <p className="ms-bank-count" aria-live="polite"><img src={coinImage} alt="" width={64} height={64} draggable={false} />+{landed}</p>
    <div className="ms-bank-art"><BankArt coins={Math.min(18, bankPileCount(before))} dropping={shown} firstDropMs={150} stepMs={170} /></div>
  </div>;
}

/** The missions page that replaced the calendar: Free Fire first, then EX GAME, and one claim button for both. */
export function MissionsPage({ onBack }: { onBack: () => void }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const load = useServerFn(missionsStatus), claim = useServerFn(claimMission);
  const client = useQueryClient();
  const query = useQuery({ queryKey: missionsKey(userId), queryFn: (): Promise<MissionsStatus> => load(), enabled: !!userId, staleTime: 0, refetchInterval: 60_000, retry: 1 });
  const bank = useCoinBalance();
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<{ group: MissionGroup; coins: number; before: number } | null>(null);
  const [problem, setProblem] = useState(false);
  const [refused, setRefused] = useState(0);
  const status = query.data;
  const button = status ? claimButton(status) : null;
  const cards = status ? status.ff.missions.length + status.ex.missions.length : 0;

  // Each card arrives with its own sound, one after another.
  useEffect(() => {
    if (!cards) return;
    const ids = Array.from({ length: cards }, (_, i) => window.setTimeout(() => missionSounds.card(i), 100 + i * 320));
    return () => { ids.forEach((id) => window.clearTimeout(id)); };
  }, [cards]);
  const ready = !!button?.ready && !paid;
  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => missionSounds.ready(), 1500);
    return () => window.clearTimeout(id);
  }, [ready, button?.group]);

  const press = async () => {
    if (!button || busy) return;
    if (!button.ready) { missionSounds.locked(); setRefused((n) => n + 1); return; }
    setBusy(true); setProblem(false);
    try {
      const result = await claim({ data: { group: button.group } });
      client.setQueryData(missionsKey(userId), result.status);
      if (result.ok) {
        missionSounds.claim();
        setPaid({ group: button.group, coins: result.coins, before: Math.max(0, result.balance - result.coins) });
        client.setQueryData(coinBankKey(userId), result.balance);
      } else if (result.reason === 'not-ready') { missionSounds.locked(); setRefused((n) => n + 1); }
    } catch { setProblem(true); } finally { setBusy(false); }
  };

  const unknown = !!status && status.ff.missions.some((mission) => mission.progress === null) && !status.ff.claimed;
  const waitText = (group: MissionGroup) => (group === 'ff' ? L('Termină cele două misiuni Free Fire ca să revendici.', 'Выполни обе миссии Free Fire, чтобы забрать.') : L('Termină misiunile EX GAME ca să revendici.', 'Выполни миссии EX GAME, чтобы забрать.'));
  return <div className="ms-page" role="dialog" aria-modal="true" aria-label={L('Misiuni', 'Миссии')}>
    <header className="ms-head">
      <BackButton onBack={onBack} />
      <h1>{L('Misiuni', 'Миссии')}</h1>
      <span className="ms-coins" data-testid="mission-balance"><img src={coinImage} alt="" width={64} height={64} draggable={false} />{bank.isSuccess ? formatCoins(bank.data) : '…'}</span>
    </header>
    <div className="ms-scroll"><div className="ms-inner">
      {query.isPending && <p className="ms-note">{L('Se verifică misiunile…', 'Проверяем миссии…')}</p>}
      {query.isError && !status && <p className="ms-note" role="alert">{L('Misiunile nu pot fi citite acum. Încearcă din nou.', 'Миссии сейчас недоступны. Попробуй ещё раз.')}</p>}
      {status && <>
        <section className="ms-list" aria-label="Free Fire">
          {status.ff.missions.map((mission, i) => <MissionCard key={mission.kind} mission={mission} lang={lang === 'ru' ? 'ru' : 'ro'} order={i} enter />)}
          <p className="ms-note">{unknown
            ? L('Statisticile Free Fire nu pot fi citite acum. Progresul apare imediat ce jocul le trimite.', 'Статистика Free Fire сейчас недоступна. Прогресс появится, как только игра её отдаст.')
            : L('Se numără kill-urile și meciurile Battle Royale făcute azi, după ce ai deschis aplicația. Jocul le trimite cu o mică întârziere.', 'Считаются киллы и матчи Battle Royale за сегодня, после входа в приложение. Игра отдаёт их с небольшой задержкой.')}</p>
        </section>
        <div className="ms-divider" role="separator" aria-label="EX GAME"><i /><span>EX GAME</span><i /></div>
        <section className="ms-list" aria-label="EX GAME">
          {status.ex.missions.map((mission, i) => <MissionCard key={mission.kind} mission={mission} lang={lang === 'ru' ? 'ru' : 'ro'} order={i + status.ff.missions.length} enter />)}
          <p className="ms-note">{L('Mâine apar misiuni noi.', 'Завтра появятся новые миссии.')}</p>
        </section>
        <div className="ms-claim-zone">
          {paid ? <>
            <BankDrop coins={paid.coins} before={paid.before} onDone={() => setPaid(null)} />
            <p className="ms-note">{L('Monedele cad în banca ta', 'Монеты падают в твой банк')}</p>
          </> : button ? <>
            <button key={refused} type="button" className={`ms-claim ${refused ? 'ms-refuse' : ''}`} data-group={button.group} data-ready={button.ready ? 'true' : 'false'} aria-disabled={!button.ready || busy} onClick={() => void press()}>
              <img src={coinImage} alt="" width={64} height={64} draggable={false} />{busy ? '…' : `${L('REVENDICĂ', 'ЗАБРАТЬ')} ${status.coins[button.group]}`}
            </button>
            <p className="ms-note" aria-live="polite">{button.ready ? L('Apasă și monedele intră în banca ta.', 'Нажми — и монеты упадут в твой банк.') : waitText(button.group)}</p>
            {problem && <p className="ms-note" role="alert">{L('Revendicarea nu a reușit. Încearcă din nou.', 'Не удалось забрать. Попробуй ещё раз.')}</p>}
          </> : <>
            <div className="ms-bank ms-bank-rest"><div className="ms-bank-art"><BankArt coins={bankPileCount(bank.data ?? 0)} /></div></div>
            <p className="ms-note">{L('Ai revendicat tot pe azi. Mâine vin misiuni noi.', 'На сегодня всё забрано. Завтра будут новые миссии.')}</p>
          </>}
        </div>
      </>}
    </div></div>
  </div>;
}

type Step = { kind: 'card'; plan: MissionPlan } | { kind: 'title' };
const CARD_MS = 3000, TITLE_MS = 2200;
const EARLIER = ['spin', 'cube', 'training', 'outfit', 'chest'] as const;

/** Once a day, after the reel, the cube and the training: today's missions pass one by one, each bar charging and emptying. */
export function MissionsIntroGate() {
  const { userId, profile, isAdmin } = useAuth();
  const { lang } = useI18n();
  const client = useQueryClient();
  const load = useServerFn(missionsStatus);
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const settled = useGatesSettled(EARLIER);
  const request = useMissionsIntroRequest();
  const seenRequest = useRef(0);
  const shownDay = useRef<string | null>(null);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [at, setAt] = useState(0);

  const start = (day: string) => {
    setSteps([...FF_MISSIONS.map((plan): Step => ({ kind: 'card', plan })), { kind: 'title' }, ...exMissionsFor(day).map((plan): Step => ({ kind: 'card', plan }))]);
    setAt(0);
  };
  useEffect(() => { setSteps(null); shownDay.current = null; }, [userId]);
  // Players: once per day on this phone. The first reading of the day also sets the Free Fire starting line.
  useEffect(() => {
    if (!userId || !profile || isAdmin || steps || !settled || inGame) return;
    const day = chisinauDay();
    if (shownDay.current === day) return;
    shownDay.current = day;
    try { if (localStorage.getItem(missionsIntroKey(userId)) === day) return; localStorage.setItem(missionsIntroKey(userId), day); } catch { /* shown once for this visit */ }
    start(day);
    void client.prefetchQuery({ queryKey: missionsKey(userId), queryFn: () => load() });
  }, [userId, profile, isAdmin, steps, settled, inGame]);
  // Administrators skip the entry screens; they see the intro only on request.
  useEffect(() => {
    if (request === seenRequest.current) return;
    seenRequest.current = request;
    if (isAdmin && !steps) start(chisinauDay());
  }, [request, isAdmin, steps]);

  useEffect(() => {
    if (!steps) return;
    const step = steps[at];
    if (!step) { setSteps(null); return; }
    const ids: number[] = [];
    if (step.kind === 'card') {
      missionSounds.card(at);
      ids.push(window.setTimeout(() => missionSounds.charge(), 540));
      ids.push(window.setTimeout(() => missionSounds.drain(), 2040));
    } else reactSounds.title();
    ids.push(window.setTimeout(() => setAt((n) => n + 1), step.kind === 'card' ? CARD_MS : TITLE_MS));
    return () => { ids.forEach((id) => window.clearTimeout(id)); };
  }, [steps, at]);

  const step = steps?.[at];
  usePreloadImages(!!userId && !isAdmin, [blueFrame.url, goldFrame.url, violetFrame.url]);
  useEntryCover(!!step);
  if (!step || typeof document === 'undefined') return null;
  return createPortal(<div className="ms-gate" role="dialog" aria-modal="true" aria-label={lang === 'ru' ? 'Миссии на сегодня' : 'Misiunile de azi'} data-step={step.kind}>
    <div className="ms-gate-stage" key={at}>
      {step.kind === 'card'
        ? <div className="ms-intro-card"><MissionCard mission={{ ...step.plan, progress: 0 }} lang={lang === 'ru' ? 'ru' : 'ro'} loading /></div>
        : <h2 className="ms-gate-title">EX GAME</h2>}
    </div>
  </div>, document.body);
}

/** Administrators never get the entry screens, so Admin has a button to watch the missions intro once; nothing is saved. */
export function MissionsAdmin() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  return <section className="glass-card mb-6 space-y-4 p-4">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Target className="size-6" /></span>
      <div><h2 className="text-xl">{L('Misiuni zilnice', 'Ежедневные миссии')}</h2><p className="text-sm text-muted-foreground">{L(`După antrenament, jucătorii văd misiunile zilei: 10 kill-uri și 5 meciuri Free Fire (${MISSION_COINS.ff} monede), apoi două misiuni EX GAME care se schimbă zilnic (${MISSION_COINS.ex} monede). Se revendică din Calendar.`, `После тренировки игроки видят миссии дня: 10 киллов и 5 матчей Free Fire (${MISSION_COINS.ff} монет), затем две миссии EX GAME, которые меняются каждый день (${MISSION_COINS.ex} монет). Забрать можно в Календаре.`)}</p></div>
    </div>
    <Button type="button" onClick={requestMissionsIntro}>{L('Probează acum', 'Попробовать сейчас')}</Button>
  </section>;
}
