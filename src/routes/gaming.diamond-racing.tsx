import { GameClosedNotice } from '@/components/exg/GameClosedNotice';
import { perfTier } from '@/lib/perf-engine';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import '@/game/diamond-racing/racing.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Flag, Gauge, Gem, Pause, Play, RotateCcw, Settings, Trophy } from 'lucide-react';
import { GamePlayTracker } from '@/components/exg/GamePlayTracker';
import { BackButton } from '@/components/exg/BackButton';
import { WheelWinners } from '@/components/exg/WheelWinners';
import { GamePrizeChoices } from '@/components/exg/GamePrizeChoices';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import { DiamondScene, type RaceHud } from '@/game/diamond-racing/scene';
import { RaceVideo, type RaceClip } from '@/game/diamond-racing/cinematic';
import { CarPicker } from '@/game/diamond-racing/cars';
import { finishCinematic } from '@/game/diamond-racing/cinematic-rules';
import { requestTiltPermission } from '@/game/diamond-racing/controls';
import { ControlEditor, ControlSetupPrompt, RaceControls, useControlLayout } from '@/game/diamond-racing/control-editor';
import { finishRacing, getRacingStatus, startRacingAttempt, type RacingResult } from '@/lib/racing-limit.functions';
import { packRaceFrame, readRaceFrame } from '@/game/diamond-racing/replay';
import { createRaceAudio, type RaceAudio } from '@/game/diamond-racing/audio';
import iceSnowflakeWheel from '@/assets/racing-ice-snowflake-wheel.webp';
import {
  DEFAULT_RACE_SETTINGS,
  DIAMOND_COUNT,
  MIN_PRIZE_DIAMONDS,
  RACE_SECONDS,
  TRACK_LENGTH,
  createRaceState,
  finishPrize,
  normalizeRaceSettings,
  pauseRace,
  resumeRace,
  seedCourse,
  startRace,
  stepRace,
  trackPosition,
  type RaceCinematic,
  type RaceInput,
  type RaceSettings,
  type RaceState,
  type RaceCar,
} from '@/game/diamond-racing/rules';

export const Route = createFileRoute('/gaming/diamond-racing')({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [
    { title: 'EX Diamond Racing 3D | EX GAMING' },
    { name: 'description', content: 'Cursă 3D de 60 de secunde: colectează minimum 100 dintre cele 160 de diamante și ajunge la finiș. Diamantele câștigate intră automat în portofel.' },
    { property: 'og:title', content: 'EX Diamond Racing 3D | EX GAMING' },
    { property: 'og:description', content: 'Condu pe traseul de cristal, colectează diamante și ajunge la finiș înainte de expirarea timpului.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' }, { property: 'og:image', content: 'https://exgame.app/__l5e/assets-v1/f9ce9220-1f4b-4ab9-bf6c-58037c928944/diamond-racing-cover.jpg' }, { name: 'twitter:image', content: 'https://exgame.app/__l5e/assets-v1/f9ce9220-1f4b-4ab9-bf6c-58037c928944/diamond-racing-cover.jpg' },
  ] }),
  component: TrackedGame,
});

const emptyInput: RaceInput = { throttle: 0, brake: 0, steer: 0 };
const initialHud: RaceHud = { phase: 'ready', speed: 0, timeLeft: RACE_SECONDS, progress: 0, collected: 0, boostTime: 0, magnetTime: 0, bots: [] };
const miniPath = Array.from({ length: 35 }, (_, index) => {
  const progress = index / 34 * TRACK_LENGTH;
  const point = trackPosition(progress);
  return `${index ? 'L' : 'M'} ${50 + point.x * 1.3} ${126 - index / 34 * 116}`;
}).join(' ');

function useLandscape() {
  const [landscape, setLandscape] = useState(true);
  useEffect(() => {
    const query = window.matchMedia('(orientation: landscape)');
    const update = () => setLandscape(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return landscape;
}

function DiamondRacingPage() {
  const winter = useWinter();
  const { lang } = useI18n();
  const { userId, ready, profile } = useAuth();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const game = useRef<RaceState>(createRaceState());
  const intro = useRef<RaceCinematic | null>(null);
  const [introActive, setIntroActive] = useState(false);
  const [clip, setClip] = useState<RaceClip | null>(null);
  const finishPlayed = useRef(false);
  const input = useRef<RaceInput>({ ...emptyInput });
  // The server-issued race and its recorded frames; the prize comes only from the server's replay of them.
  const session = useRef<string | null>(null);
  const record = useRef<number[] | null>(null);
  const keys = useRef(new Set<string>());
  const settings = useRef<RaceSettings>({ ...DEFAULT_RACE_SETTINGS });
  const audio = useRef<RaceAudio | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<RaceHud>(initialHud);
  const [assetsReady, setAssetsReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasSavedSteering, setHasSavedSteering] = useState<boolean | null>(null);
  const [showSteeringSetup, setShowSteeringSetup] = useState(false);
  const [car, setCar] = useState<RaceCar>('coupe');
  const [carPicker, setCarPicker] = useState<'diamond' | 'versus' | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  const [quality, setQuality] = useState<RaceSettings['quality']>('medium');
  const [controlSide, setControlSide] = useState<'left' | 'right'>('left');
  const controlLayout = useControlLayout(controlSide);
  const [editingControls, setEditingControls] = useState(false);
  const [controlPrompt, setControlPrompt] = useState<'diamond' | 'versus' | null>(null);
  const [, setSettingsRevision] = useState(0);
  const landscape = useLandscape();
  const [nextAt, setNextAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [limitChecked, setLimitChecked] = useState(false);
  const [realPrizes, setRealPrizes] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    getRacingStatus().then(r => { if (!alive) return; setRealPrizes(r.realPrizes); setNextAt(r.nextAt ? Date.now() + Date.parse(r.nextAt) - Date.parse(r.serverNow) : null); setLimitChecked(true); }).catch(() => setLimitChecked(true));
    return () => { alive = false; };
  }, [userId]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const lockedMs = nextAt ? Math.max(0, nextAt - now) : 0;
  const lockText = `${String(Math.floor(lockedMs / 3600000)).padStart(2, '0')}:${String(Math.floor(lockedMs / 60000) % 60).padStart(2, '0')}:${String(Math.floor(lockedMs / 1000) % 60).padStart(2, '0')}`;

  const onHud = useCallback((next: RaceHud) => setHud(next), []);
  const onReady = useCallback(() => setAssetsReady(true), []);
  const launchIntro = useCallback(() => {
    intro.current = null;
    setClip('solo');
    setIntroActive(true);
  }, []);

  useEffect(() => {
    try {
      const savedCar = localStorage.getItem('exg-racing-car');
      if (savedCar === 'sedan' || savedCar === 'coupe') { setCar(savedCar); game.current.car = savedCar; }
      const saved = JSON.parse(localStorage.getItem('exg-racing-settings-v1') ?? 'null') as Partial<RaceSettings> | null;
      settings.current = normalizeRaceSettings(saved);
      // A weak phone or the computer build starts on light graphics until the player picks a quality.
      if (!saved?.quality && perfTier() === 'low') settings.current = { ...settings.current, quality: 'low' };
      const savedSteering = saved?.steering === 'wheel' || saved?.steering === 'arrows' || saved?.steering === 'tilt';
      setHasSavedSteering(savedSteering);
      setShowSteeringSetup(!savedSteering);
      setQuality(settings.current.quality);
      setControlSide(settings.current.controls);
    } catch {
      setHasSavedSteering(false);
      setShowSteeringSetup(true);
    }
    return () => { audio.current?.dispose(); audio.current = null; };
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      keys.current.add(event.code);
      if (event.code === 'Escape' && game.current.phase === 'running') {
        pauseRace(game.current);
        setSettingsOpen(true);
      }
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    const hidden = () => { if (document.hidden) pauseRace(game.current); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);

  useEffect(() => {
    if (!landscape) pauseRace(game.current);
  }, [landscape]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const debug = window as typeof window & { __game?: unknown };
    debug.__game = {
      get state() { return { ...game.current, diamonds: undefined, obstacles: undefined }; },
      get input() { return { ...input.current }; },
      get race() { return game.current; },
      get recording() { return { id: session.current, frames: record.current }; },
      start: () => { intro.current = null; setIntroActive(false); startRace(game.current); },
      ceremony: launchIntro,
      garage: () => setCarPicker('diamond'),
      inspectTrap: (kind: 'fence' | 'grenade' | 'clock') => {
        intro.current = null; setIntroActive(false); setClip(null); game.current.bots = [];
        startRace(game.current);
        resumeRace(game.current);
        if (kind === 'fence') { game.current.progress = 270; game.current.obstacles = [{ progress: 292, lateral: 0, surprise: true, revealed: true, hit: false }]; }
        if (kind === 'grenade') { game.current.progress = 330; game.current.lateral = 0; game.current.grenades = [{ progress: 350, lateral: 0, taken: false }]; }
        if (kind === 'clock') { game.current.progress = 50; game.current.lateral = 0; game.current.recoveryUnlocked = true; game.current.recoveryClocks = [{ progress: 75, lateral: 0, taken: false }, { progress: 175, lateral: 0, taken: false }]; }
      },
      inspectFinish: () => {
        intro.current = null;
        setIntroActive(false);
        game.current.progress = TRACK_LENGTH - 22;
        game.current.lateral = 0;
        game.current.bots = [];
        game.current.obstacles = [];
        startRace(game.current);
      },
      pause: () => pauseRace(game.current),
      resume: () => resumeRace(game.current),
      restart: () => { const selected = game.current.car; game.current = createRaceState(); game.current.car = selected; },
      setInput: (next: RaceInput) => { input.current = { ...next }; },
      sim: (seconds: number, next: RaceInput = { throttle: 1, brake: 0, steer: 0 }) => {
        const steps = Math.ceil(seconds * 60);
        for (let index = 0; index < steps && game.current.phase === 'running'; index++) {
          const frame = packRaceFrame(1 / 60, next), step = readRaceFrame(frame);
          record.current?.push(frame);
          stepRace(game.current, step.input, step.dt);
        }
        return { phase: game.current.phase, timeLeft: game.current.timeLeft, progress: game.current.progress, collected: game.current.collected };
      },
      audio: { available: () => !!audio.current },
    };
    return () => { delete debug.__game; };
  }, [launchIntro]);

  const updateSettings = (patch: Partial<RaceSettings>) => {
    if (patch.steering === 'tilt') void requestTiltPermission();
    settings.current = normalizeRaceSettings({ ...settings.current, ...patch });
    setQuality(settings.current.quality);
    setControlSide(settings.current.controls);
    setSettingsRevision(value => value + 1);
    audio.current?.volumes(settings.current.engineVolume, settings.current.effectsVolume);
    localStorage.setItem('exg-racing-settings-v1', JSON.stringify(settings.current));
    if (patch.steering) setHasSavedSteering(true);
  };

  const begin = async () => {
    if (!assetsReady || !landscape || !userId || lockedMs > 0 || introActive) return;
    try {
      const attempt = await startRacingAttempt();
      if (attempt.nextAt) setNextAt(Date.now() + Date.parse(attempt.nextAt) - Date.parse(attempt.serverNow));
      if (!attempt.allowed) { setCarPicker(null); return; }
      setRealPrizes(attempt.realPrizes);
      // A fresh race on the server's course, recorded from its first step.
      game.current = createRaceState();
      game.current.car = car;
      seedCourse(game.current, attempt.seed, attempt.rulesVersion);
      session.current = attempt.id;
      record.current = attempt.id ? [] : null;
    } catch { setCarPicker(null); return; }
    if (!audio.current) audio.current = createRaceAudio(settings.current.engineVolume, settings.current.effectsVolume);
    try { await audio.current.update(game.current.speed, 0); } catch { /* audio remains optional */ }
    try {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
      await orientation.lock?.('landscape');
    } catch { /* browsers without orientation locking use the rotation gate */ }
    if (settings.current.steering === 'tilt') await requestTiltPermission();
    input.current = { ...emptyInput };
    setCarPicker(null);
    launchIntro();
  };

  const [demoBusy, setDemoBusy] = useState(false);
  const navigate = useNavigate();
  const openDemo = async () => {
    setDemoBusy(true);
    try {
      const { data } = await supabase.rpc('create_race_room');
      if (data) navigate({ to: '/gaming/race-room/$id', params: { id: data } });
    } finally { setDemoBusy(false); }
  };

  const restart = () => {
    finishPlayed.current = false;
    setClip(null);
    session.current = null;
    record.current = null;
    game.current = createRaceState();
    game.current.car = car;
    intro.current = null;
    setIntroActive(false);
    input.current = { ...emptyInput };
    setHud({ ...initialHud, bots: game.current.bots.map(bot => ({ progress: bot.progress, lateral: bot.lateral })) });
    setShowSteeringSetup(!hasSavedSteering);
    setSettingsOpen(false);
  };

  const openSettings = () => {
    pauseRace(game.current);
    input.current = { ...emptyInput }; keys.current.clear();
    setSettingsOpen(true);
    setHud(previous => ({ ...previous, phase: game.current.phase }));
  };
  const closeSettings = () => {
    resumeRace(game.current);
    setSettingsOpen(false);
    setHud(previous => ({ ...previous, phase: game.current.phase }));
  };

  const seconds = Math.max(0, Math.ceil(hud.timeLeft));
  const demoPrize = finishPrize(game.current);
  useEffect(() => {
    const ending = finishCinematic(hud.phase, demoPrize, false, null, userId ?? '');
    if (!ending || finishPlayed.current) return;
    finishPlayed.current = true;
    setClip(ending);
  }, [hud.phase, demoPrize, userId]);
  const reported = useRef(false);
  const [verdict, setVerdict] = useState<RacingResult | 'failed' | null>(null);
  const prizeRecorded = verdict !== null && verdict !== 'failed' && verdict.prize;
  const paid = verdict !== null && verdict !== 'failed' ? verdict.collected : 0;
  useEffect(() => {
    if (hud.phase !== 'won' || demoPrize <= 0) { if (hud.phase === 'ready') { reported.current = false; setVerdict(null); } return; }
    if (reported.current) return;
    reported.current = true;
    const id = session.current, frames = record.current;
    if (!id || !frames) { setVerdict('failed'); return; }
    let alive = true;
    // The settle is idempotent per race, so a dropped connection is retried with the same recording.
    const send = (left: number): Promise<void> => finishRacing({ data: { id, frames } }).then(result => { if (alive) { setVerdict(result); if (result.test) setRealPrizes(false); } }).catch(() => {
      if (left > 0) return new Promise<void>(resolve => setTimeout(resolve, 1500)).then(() => send(left - 1));
      if (alive) setVerdict('failed');
      return undefined;
    });
    void send(3);
    return () => { alive = false; };
  }, [hud.phase, demoPrize]);
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const speed = Math.round(hud.speed * 3.6);
  const progress = Math.min(100, hud.progress / TRACK_LENGTH * 100);
  const racing = hud.phase === 'running';
  const controls = <RaceControls input={input} steering={settings.current.steering} layout={controlLayout.layout} lang={lang} />;

  return <main ref={wrapper} className={`racing-game ${winter ? 'is-winter' : ''}`} data-scene-ready="false">
    <DiamondScene car={car} game={game} input={input} record={record} keys={keys} settings={settings} audio={audio} quality={quality} winter={winter} onHud={onHud} onReady={onReady} wrapper={wrapper} intro={intro} onIntroDone={() => setIntroActive(false)} />
    {carPicker && landscape && <CarPicker lang={lang} value={car} busy={startBusy} onChange={value => { setCar(value); game.current.car = value; localStorage.setItem('exg-racing-car', value); }} onClose={() => setCarPicker(null)} onConfirm={() => {
      setControlPrompt(carPicker); setCarPicker(null);
    }} />}
    {controlPrompt && !editingControls && landscape && <ControlSetupPrompt lang={lang} busy={startBusy} onClose={() => setControlPrompt(null)} onEdit={() => setEditingControls(true)} onContinue={() => {
      setStartBusy(true);
      const action = controlPrompt === 'diamond' ? begin() : openDemo();
      void action.finally(() => { setStartBusy(false); setControlPrompt(null); });
    }} />}
    {editingControls && landscape && <ControlEditor lang={lang} layout={controlLayout.layout} steering={settings.current.steering} side={controlSide} onSave={value => { controlLayout.save(value); setEditingControls(false); }} onCancel={() => setEditingControls(false)} />}
    {clip && landscape && <RaceVideo key={clip} clip={clip} lang={lang} onDone={() => {
      setClip(null);
      if (clip === 'solo') { input.current = { ...emptyInput }; keys.current.clear(); setIntroActive(false); startRace(game.current); }
    }} />}

    <div className="race-topbar">
      <div className="race-top-left"><BackButton to="/gaming" /><span className="race-brand">EX <b>DIAMOND</b> RACING</span></div>
      {userId && <WheelWinners />}
      {(racing || hud.phase === 'paused') && <button className="race-icon-button" onClick={openSettings} aria-label={L('Setări și pauză', 'Настройки и пауза')}><Settings /></button>}
    </div>

    {hud.phase !== 'ready' && <div className="race-hud" aria-live="polite">
      <div className="race-hud-item"><span>{L('TIMP', 'ВРЕМЯ')}</span><strong>{time}</strong></div>
      <div className="race-hud-item"><span>{L('VITEZĂ', 'СКОРОСТЬ')}</span><strong>{speed}<small> km/h</small></strong></div>
      {hud.boostTime > 0 && <div className="race-hud-item race-power is-boost">⚡ {hud.boostTime.toFixed(1)}s</div>}
      {hud.magnetTime > 0 && <div className="race-hud-item race-power is-magnet">🧲 {hud.magnetTime.toFixed(1)}s</div>}
      <div className={`race-hud-item race-gem-count ${hud.collected >= MIN_PRIZE_DIAMONDS ? 'is-qualified' : ''}`}><Gem /><strong>{hud.collected}<small> / {MIN_PRIZE_DIAMONDS}</small></strong></div>
      <div className="race-progress"><span style={{ width: `${progress}%` }} /><Flag aria-hidden="true" /></div>
    </div>}

    {racing && <>
      {game.current.explosionTime > 0 && <div className="race-damage-notice" role="status">💥 {L('MAȘINĂ DISTRUSĂ', 'МАШИНА РАЗБИТА')}<span>{L('Mașină nouă la start', 'Новая машина на старте')}</span></div>}
      {controls}
      <RaceMinimap progress={hud.progress} lateral={game.current.lateral} bots={hud.bots} />
      <div className="race-demo-chip">{realPrizes ? L('PREMII REALE · ÎN PORTOFEL', 'РЕАЛЬНЫЕ ПРИЗЫ · В КОШЕЛЁК') : L('DOAR DE PROBĂ · FĂRĂ PREMII', 'ТОЛЬКО ПРОБА · БЕЗ ПРИЗОВ')}</div>
    </>}

    {hud.phase === 'ready' && landscape && !introActive && !carPicker && !controlPrompt && !editingControls && <section className="race-start-panel">
      <p className="race-kicker">EX GAMING · WINTERLANDS</p>
      <h1>EX DIAMOND<br /><span>RACING</span></h1>
      <p className="race-demo-note">{L('DIFICULTATE EXTREMĂ · DIAMOND', 'ЭКСТРЕМАЛЬНАЯ СЛОЖНОСТЬ · DIAMOND')}</p>
      <p className="race-start-copy">{L(`60 secunde. Colectează minimum ${MIN_PRIZE_DIAMONDS} din ${DIAMOND_COUNT} de diamante și ajunge la finiș. Sub 100 primești 0.`, `60 секунд. Собери минимум ${MIN_PRIZE_DIAMONDS} из ${DIAMOND_COUNT} алмазов и финишируй. Меньше 100 — приз 0.`)}</p>
      <p className="race-demo-note">{realPrizes ? L('DIAMOND: premii reale de 100–160 💎. La finiș cursa este verificată, iar diamantele intră automat în portofelul tău. DEMO cu prietenii rămâne fără premii reale.', 'DIAMOND: реальные призы 100–160 💎. На финише гонка проверяется, и алмазы автоматически попадают в твой кошелёк. ДЕМО с друзьями остаётся без реальных призов.') : L('DOAR DE PROBĂ: diamantele sunt un rezultat de joc, nu un premiu real. Fără notificări de joc pe Telegram.', 'ТОЛЬКО ПРОБА: алмазы — игровой результат, не реальный приз. Без игровых уведомлений в Telegram.')}</p>
      {(hasSavedSteering === false || showSteeringSetup) && <SteeringPicker value={settings.current.steering} onChange={steering => updateSettings({ steering })} lang={lang} />}
      {hasSavedSteering === true && !showSteeringSetup && <button type="button" className="race-change-controls" onClick={() => setShowSteeringSetup(true)}><Settings />{L('Comenzi', 'Управление')}: <b>{settings.current.steering === 'arrows' ? L('Săgeți', 'Стрелки') : settings.current.steering === 'tilt' ? L('Telefon', 'Телефон') : L('Volan', 'Руль')}</b> · {L('Schimbă', 'Изменить')}</button>}
      {!userId && ready ? <Button asChild className="race-start-button"><Link to="/auth" search={{ next: '/gaming/diamond-racing' }}>{L('AUTENTIFICĂ-TE', 'ВОЙТИ')}</Link></Button> : <div className="race-mode-choice">
        {lockedMs > 0 ? <p className="race-start-copy">{L('Diamond: o dată pe zi', 'Diamond: раз в день')} · {lockText}</p> : <Button className="race-start-button" disabled={!assetsReady || !ready || !limitChecked} onClick={() => setCarPicker('diamond')}><Play />{assetsReady ? '💎 DIAMOND' : L('SE ÎNCARCĂ 3D…', 'ЗАГРУЗКА 3D…')}</Button>}
        <Button className="race-start-button" variant="secondary" disabled={demoBusy} onClick={() => setCarPicker('versus')}><Flag />{L('DEMO · CU PRIETENII', 'ДЕМО · С ДРУЗЬЯМИ')}</Button>
      </div>}
      <div className={`race-load-track ${assetsReady ? 'is-ready' : ''}`}><span /></div>
      <p className="race-control-hint"><Gauge />{L('Volan / A D · Gaz / W · Frână / S', 'Руль / A D · Газ / W · Тормоз / S')}</p>
    </section>}

    {!landscape && <section className="race-rotate-screen" role="alert">
      <div className="race-phone-stage" aria-hidden="true"><div className="race-phone"><span /></div></div>
      <h1>{L('ÎNTOARCE TELEFONUL', 'ПОВЕРНИ ТЕЛЕФОН')}</h1>
      <p>{L('Întoarce telefonul pe orizontală pentru a începe cursa!', 'Поверни телефон горизонтально, чтобы начать гонку!')}</p>
      <Button asChild variant="ghost"><Link to="/gaming">{L('Înapoi la jocuri', 'Назад к играм')}</Link></Button>
    </section>}

    {settingsOpen && !editingControls && <section className="race-modal-backdrop">
      <div className="race-settings" role="dialog" aria-modal="true" aria-label={L('Setări cursă', 'Настройки гонки')}>
        <div className="race-settings-heading"><Pause /><h2>{L('PAUZĂ', 'ПАУЗА')}</h2><span>{time}</span></div>
        <label>{L('Poziția volanului', 'Положение руля')}<select value={settings.current.controls} onChange={event => updateSettings({ controls: event.target.value as 'left' | 'right' })}><option value="left">{L('Stânga', 'Слева')}</option><option value="right">{L('Dreapta', 'Справа')}</option></select></label>
        <SteeringPicker value={settings.current.steering} onChange={steering => updateSettings({ steering })} lang={lang} />
        <Button variant="outline" className="w-full" onClick={() => setEditingControls(true)}><Settings />{L('EDITEAZĂ BUTOANELE', 'НАСТРОИТЬ КНОПКИ')}</Button>
        <RangeSetting label={L('Sensibilitate volan', 'Чувствительность руля')} value={settings.current.sensitivity} min={0.55} max={1.6} step={0.05} onChange={value => updateSettings({ sensitivity: value })} />
        <RangeSetting label={L('Volum motor', 'Громкость мотора')} value={settings.current.engineVolume} min={0} max={1} step={0.05} onChange={value => updateSettings({ engineVolume: value })} />
        <RangeSetting label={L('Volum efecte', 'Громкость эффектов')} value={settings.current.effectsVolume} min={0} max={1} step={0.05} onChange={value => updateSettings({ effectsVolume: value })} />
        <label>{L('Calitate grafică', 'Качество графики')}<select value={settings.current.quality} onChange={event => updateSettings({ quality: event.target.value as RaceSettings['quality'] })}><option value="low">LOW</option><option value="medium">MEDIUM</option><option value="high">HIGH</option></select></label>
        <div className="race-settings-actions"><Button className="race-resume" onClick={closeSettings}><Play />{L('CONTINUĂ', 'ПРОДОЛЖИТЬ')}</Button><Button asChild variant="ghost"><Link to="/gaming">{L('IEȘI DIN CURSĂ', 'ВЫЙТИ ИЗ ГОНКИ')}</Link></Button></div>
      </div>
    </section>}

    {!clip && (hud.phase === 'won' || hud.phase === 'lost') && <section className="race-modal-backdrop">
      <div className="race-result" role="dialog" aria-modal="true" aria-label={L('Rezultat cursă', 'Результат гонки')}>
        {hud.phase === 'won' && demoPrize > 0 ? <Trophy /> : <RotateCcw />}
        <h2>{hud.phase === 'won' ? demoPrize > 0 ? L('FELICITĂRI!', 'ПОЗДРАВЛЯЕМ!') : L('FINIȘ FĂRĂ PREMIU', 'ФИНИШ БЕЗ ПРИЗА') : L('TIMP EXPIRAT!', 'ВРЕМЯ ВЫШЛО!')}</h2>
        <p className={demoPrize === 0 ? 'is-zero' : ''}>{hud.phase === 'won' ? `${realPrizes && demoPrize > 0 ? L('PREMIU', 'ПРИЗ') : L('REZULTAT DE PROBĂ', 'ПРОБНЫЙ РЕЗУЛЬТАТ')}: ${demoPrize} 💎` : `${L('REZULTAT', 'РЕЗУЛЬТАТ')}: 0 💎`}</p>
        <span>{!realPrizes ? L('Încercare de probă: nu se acordă diamante reale și nu se trimit notificări de joc pe Telegram.', 'Пробная попытка: реальные алмазы не выдаются, игровые уведомления в Telegram не отправляются.') : hud.phase === 'won' && demoPrize === 0 ? L(`Ai strâns ${game.current.collected} 💎. Sunt necesare minimum ${MIN_PRIZE_DIAMONDS} 💎 pentru un premiu.`, `Ты собрал ${game.current.collected} 💎. Для приза нужно минимум ${MIN_PRIZE_DIAMONDS} 💎.`) : hud.phase === 'won' && demoPrize > 0 ? (verdict === null ? L('Se verifică cursa…', 'Проверяем гонку…') : prizeRecorded ? L(`${paid} 💎 au intrat în portofelul tău!`, `${paid} 💎 зачислены в твой кошелёк!`) : verdict === 'failed' ? L('Nu am putut verifica cursa. Verifică internetul; premiul nu a fost înregistrat.', 'Не удалось проверить гонку. Проверь интернет; приз не записан.') : !verdict.verified || verdict.collected === 0 ? L('Cursa nu a trecut verificarea, deci premiul nu se acordă.', 'Гонка не прошла проверку, приз не выдаётся.') : L('Ai câștigat deja premiul cursei în ultimele 24 de ore.', 'Ты уже получил приз гонки за последние 24 часа.')) : L('Nu ai câștigat diamante de data asta.', 'В этот раз алмазы не выиграны.')}</span>
        {realPrizes && prizeRecorded && <GamePrizeChoices game="diamond-racing" />}
        <div><Button className="race-resume" onClick={restart}><RotateCcw />{lockedMs > 0 ? L('ÎNAPOI', 'НАЗАД') : L('CURSĂ NOUĂ', 'НОВАЯ ГОНКА')}</Button><Button asChild variant="ghost"><Link to="/gaming">{L('JOCURI', 'ИГРЫ')}</Link></Button></div>
      </div>
    </section>}
  </main>;
}

function SteeringPicker({ value, onChange, lang }: { value: RaceSettings['steering']; onChange: (value: RaceSettings['steering']) => void; lang: string }) {
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const choice = (kind: RaceSettings['steering'], label: string) => <button
    type="button"
    className={`race-steering-choice ${value === kind ? 'is-selected' : ''}`}
    aria-label={label}
    aria-pressed={value === kind}
    onClick={() => onChange(kind)}
  >
    {kind === 'arrows' ? <span className="race-arrows-preview" aria-hidden="true"><b>‹</b><b>›</b></span> : kind === 'wheel' ? <span className="race-wheel-preview" aria-hidden="true"><img className="race-wheel-art" src={iceSnowflakeWheel} alt="" loading="lazy" width={816} height={816} /></span> : <span className="race-tilt-preview" aria-hidden="true"><b>‹</b><span className="race-mini-phone"><i /></span><b>›</b></span>}
    <span className="race-steering-name">{label}</span>
    <span className="race-steering-dot" aria-hidden="true" />
  </button>;
  return <div className="race-steering-setup">
    <p>{L('ALEGE CUM CONDUCI', 'ВЫБЕРИ УПРАВЛЕНИЕ')}</p>
    <div className="race-steering-picker" role="group" aria-label={L('Tip comenzi', 'Тип управления')}>
      {choice('arrows', L('Săgeți', 'Стрелки'))}
      {choice('wheel', L('Volan', 'Руль'))}
      {choice('tilt', L('Înclinare telefon', 'Наклон телефона'))}
    </div>
  </div>;
}

function RangeSetting({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return <label>{label}<span className="race-range"><input type="range" value={value} min={min} max={max} step={step} onChange={event => onChange(Number(event.target.value))} /><b>{Math.round(value * 100)}%</b></span></label>;
}

function RaceMinimap({ progress, lateral, bots }: { progress: number; lateral: number; bots: RaceHud['bots'] }) {
  const ratio = Math.min(1, progress / TRACK_LENGTH);
  const point = trackPosition(progress, lateral);
  return <svg className="race-minimap" viewBox="0 0 100 132" role="img" aria-label="Mini-hartă">
    <path d={miniPath} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" opacity={0.35} />
    <path d={miniPath} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    {bots.map((bot, index) => {
      const botPoint = trackPosition(bot.progress, bot.lateral);
      return <circle key={index} cx={50 + botPoint.x * 1.3} cy={126 - Math.min(1, bot.progress / TRACK_LENGTH) * 116} r="1.8" className="race-map-bot" />;
    })}
    <circle cx={50 + point.x * 1.3} cy={126 - ratio * 116} r="3.4" className="race-map-player" />
    <Flag x="43" y="2" width="14" height="14" />
  </svg>;
}

function TrackedGame() {
  return <><GamePlayTracker game="diamond-racing" /><GameClosedNotice game="diamond-racing" /><DiamondRacingPage /></>;
}
