import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Crown, Music, RotateCcw, SkipForward, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGameVisible, useGameOpen, useGameSchedules } from '@/lib/game-schedule';
import { recordGamePlay } from '@/lib/game-plays.functions';
import {
  COUNTDOWN_SECONDS,
  COUNTDOWN_STEP_MS,
  CROWNS_FOR_VOUCHER,
  PIANO_SONGS,
  crownsForScore,
  isWeeklyVoucherWon,
  nextSongIndex,
  speedForProgress,
  trophiesForScore,
} from '@/game/piano-tiles/songs';
import { playApplause, playCountdownTick, playCrownFanfare, playTrackNote, playWrongNote } from '@/game/piano-tiles/audio';
import { pauseBackingTrack, setBackingTrackMuted, startBackingTrack, stopBackingTrack } from '@/game/piano-tiles/backing-track';
import '@/game/piano-tiles/piano.css';
import { readNextPianoSong, rememberPianoSong } from '@/game/piano-tiles/song-history';

export const Route = createFileRoute('/gaming/piano-tiles')({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: 'EX Piano Tiles | EX GAMING' },
      { name: 'description', content: 'Joc de pian EX GAMING pe 4 coloane: 3 coroane la viteză maximă pentru Voucher săptămânal.' },
      { property: 'og:title', content: 'EX Piano Tiles | EX GAMING' },
      { property: 'og:description', content: 'Apasă clapele negre în ritm, adună 3 coroane la viteză maximă și câștigă un Voucher săptămânal.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: PianoTilesPage,
});

interface Tile {
  id: number;
  lane: number;
  row: number; // 0 = bottom start row, increases upward
  noteIndex: number;
  hit: boolean;
  missed?: boolean;
}

type Phase = 'ready' | 'countdown' | 'playing' | 'lost' | 'celebrating';
type CountdownReason = 'start' | 'trophies';
type VoucherResult = null | 'recorded' | 'test' | 'alreadyWon' | 'error';

const VISIBLE_ROWS = 4.25;

function buildInitialTiles(songLength: number): Tile[] {
  const tiles: Tile[] = [];
  let prevLane = -1;
  for (let r = 0; r < 9; r++) {
    let lane = Math.floor(Math.random() * 4);
    if (lane === prevLane) lane = (lane + 1 + Math.floor(Math.random() * 3)) % 4;
    prevLane = lane;
    tiles.push({ id: r, lane, row: r, noteIndex: r % songLength, hit: false });
  }
  return tiles;
}

function PianoTilesPage() {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const { userId } = useAuth();
  const schedules = useGameSchedules();
  const openQuery = useGameOpen('piano-tiles');
  const visible = isGameVisible(schedules.data, 'piano-tiles');
  const trackPlay = useServerFn(recordGamePlay);
  const queryClient = useQueryClient();

  const schedule = schedules.data?.find((s) => s.game === 'piano-tiles');
  const isTestMode = schedule?.reward_mode === 'test';
  const isClosed = openQuery.data === false || schedule?.enabled === false;

  const [songIdx, setSongIdx] = useState(0);
  const song = PIANO_SONGS[songIdx] ?? PIANO_SONGS[0];
  if (!song) throw new Error('Piano song catalog is empty');
  const [phase, setPhase] = useState<Phase>('ready');
  const [countdown, setCountdown] = useState<number>(COUNTDOWN_SECONDS);
  const [countdownReason, setCountdownReason] = useState<CountdownReason>('start');
  const [score, setScore] = useState(0);
  const [muted, setMuted] = useState(false);
  const [wrongLane, setWrongLane] = useState<number | null>(null);
  const [voucherResult, setVoucherResult] = useState<VoucherResult>(null);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const [songReady, setSongReady] = useState(false);
  const initializedPlayer = useRef<string | null>(null);

  const tilesRef = useRef<Tile[]>(buildInitialTiles(song.notes.length));
  const scrollRowsRef = useRef(0); // how many rows have scrolled down
  const nextIdRef = useRef(9);
  const scoreRef = useRef(0);
  const crownsRef = useRef(0);
  const phaseRef = useRef<Phase>('ready');
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (userId) void trackPlay({ data: { game: 'piano-tiles' } })
      .then(() => queryClient.invalidateQueries({ queryKey: ['game-play-counts'] }))
      .catch(() => {});
  }, [userId, trackPlay, queryClient]);

  const resetRound = useCallback((nextIndex: number, remember = true) => {
    const targetSong = PIANO_SONGS[nextIndex] ?? PIANO_SONGS[0];
    if (!targetSong) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    stopBackingTrack();
    tilesRef.current = buildInitialTiles(targetSong.notes.length);
    nextIdRef.current = 9;
    scrollRowsRef.current = 0;
    scoreRef.current = 0;
    crownsRef.current = 0;
    phaseRef.current = 'ready';
    setSongIdx(nextIndex);
    if (remember && userId) rememberPianoSong(window.localStorage, userId, nextIndex);
    setScore(0);
    setCountdown(COUNTDOWN_SECONDS);
    setCountdownReason('start');
    setWrongLane(null);
    setVoucherResult(null);
    setBlockedMsg(null);
    setPhase('ready');
    setRenderTick((t) => t + 1);
  }, [userId]);

  useEffect(() => {
    if (!userId || initializedPlayer.current === userId) return;
    initializedPlayer.current = userId;
    resetRound(readNextPianoSong(window.localStorage, userId), false);
    setSongReady(true);
  }, [userId, resetRound]);

  useEffect(() => {
    if (!userId || !songReady) return;
    const save = () => rememberPianoSong(window.localStorage, userId, songIdx);
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [userId, songReady, songIdx]);

  const leaveGame = () => {
    stopBackingTrack();
    if (userId && songReady) rememberPianoSong(window.localStorage, userId, songIdx);
    void navigate({ to: '/gaming' });
  };

  const finishWin = useCallback(async (finalScore: number, songId: string) => {
    if (!userId) {
      setVoucherResult('test');
      return;
    }
    try {
      const { data, error } = await supabase.rpc('report_piano_voucher', {
        _crowns: CROWNS_FOR_VOUCHER,
        _score: finalScore,
        _song_id: songId,
      });
      if (error) {
        setVoucherResult('error');
        return;
      }
      const res = data as { recorded?: boolean; test?: boolean; alreadyWon?: boolean } | null;
      if (res?.recorded) setVoucherResult('recorded');
      else if (res?.alreadyWon) setVoucherResult('alreadyWon');
      else setVoucherResult('test');
    } catch {
      setVoucherResult('error');
    }
  }, [userId]);

  const triggerLoss = useCallback((lane?: number) => {
    if (phaseRef.current !== 'playing') return;
    phaseRef.current = 'lost';
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (lane !== undefined) setWrongLane(lane);
    stopBackingTrack();
    playWrongNote(mutedRef.current);
    setPhase('lost');
    setRenderTick((t) => t + 1);
  }, []);

  const startLoop = useCallback(() => {
    lastTimeRef.current = performance.now();
    const step = (now: number) => {
      if (phaseRef.current !== 'playing') return;
      const dt = Math.min((now - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = now;
      const speed = speedForProgress(song.baseSpeed, scoreRef.current, song.notes.length);
      scrollRowsRef.current += speed * dt;

      // Spawn new tiles ahead
      const highestRow = tilesRef.current[tilesRef.current.length - 1]?.row ?? 0;
      while (highestRow - scrollRowsRef.current < VISIBLE_ROWS + 3) {
        const lastTile = tilesRef.current[tilesRef.current.length - 1];
        const prevLane = lastTile?.lane ?? -1;
        let lane = Math.floor(Math.random() * 4);
        if (lane === prevLane) lane = (lane + 1 + Math.floor(Math.random() * 3)) % 4;
        const nextRow = (lastTile?.row ?? 0) + 1;
        const id = nextIdRef.current++;
        tilesRef.current.push({
          id,
          lane,
          row: nextRow,
          noteIndex: id % song.notes.length,
          hit: false,
        });
        if (tilesRef.current.length > 16) tilesRef.current.shift();
        if (nextRow - scrollRowsRef.current >= VISIBLE_ROWS + 3) break;
      }

      // Check if an unhit tile fell completely below the screen
      const missed = tilesRef.current.find((t) => !t.hit && t.row + 1 < scrollRowsRef.current - 0.08);
      if (missed) {
        missed.missed = true;
        triggerLoss();
        return;
      }

      setRenderTick((t) => t + 1);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, [song.baseSpeed, song.notes.length, triggerLoss]);

  useEffect(() => {
    if (phase !== 'celebrating') return;
    pauseBackingTrack();
    const timer = window.setTimeout(() => {
      setCountdownReason('trophies');
      setCountdown(COUNTDOWN_SECONDS);
      phaseRef.current = 'countdown';
      setPhase('countdown');
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'countdown') return;
    playCountdownTick(countdown, mutedRef.current);
    const timer = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown((c) => c - 1);
      } else {
        if (song.audioUrl) startBackingTrack(song.audioUrl, countdownReason === 'start');
        phaseRef.current = 'playing';
        setPhase('playing');
        startLoop();
      }
    }, COUNTDOWN_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [phase, countdown, startLoop]);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stopBackingTrack();
  }, []);

  useEffect(() => {
    setBackingTrackMuted(muted);
  }, [muted]);

  const handleLaneDown = async (lane: number) => {
    if (!songReady || isClosed || blockedMsg) return;
    if (phaseRef.current === 'lost' || phaseRef.current === 'celebrating' || phaseRef.current === 'countdown') return;

    const nextTile = tilesRef.current.find((t) => !t.hit);
    if (!nextTile) return;

    if (phaseRef.current === 'ready') {
      if (nextTile.lane !== lane) return;
      if (userId) {
        const { data } = await supabase.rpc('start_piano_attempt');
        const res = data as { ok?: boolean; reason?: string } | null;
        if (res && res.ok === false) {
          setBlockedMsg(
            res.reason === 'daily'
              ? L('Ai jucat deja azi. Revino peste 24 de ore.', 'Ты уже играл сегодня. Возвращайся через 24 часа.')
              : L('Jocul este închis momentan.', 'Игра сейчас закрыта.')
          );
          return;
        }
      }
      nextTile.hit = true;
      if (userId) rememberPianoSong(window.localStorage, userId, songIdx);
      scoreRef.current = 1;
      setScore(1);
      playTrackNote(
        song.notes[nextTile.noteIndex] ?? 69,
        song.style,
        nextTile.noteIndex,
        song.bassNotes?.[nextTile.noteIndex],
        mutedRef.current
      );
      setCountdownReason('start');
      setCountdown(COUNTDOWN_SECONDS);
      phaseRef.current = 'countdown';
      setPhase('countdown');
      return;
    }

    if (nextTile.lane !== lane) {
      triggerLoss(lane);
      return;
    }

    nextTile.hit = true;
    const newScore = scoreRef.current + 1;
    scoreRef.current = newScore;
    setScore(newScore);
    playTrackNote(
      song.notes[nextTile.noteIndex] ?? 69,
      song.style,
      nextTile.noteIndex,
      song.bassNotes?.[nextTile.noteIndex],
      mutedRef.current
    );

    const newCrowns = crownsForScore(newScore, song.notes.length);
    if (newCrowns > crownsRef.current) {
      crownsRef.current = newCrowns;
      if (newCrowns === CROWNS_FOR_VOUCHER) {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        phaseRef.current = 'celebrating';
        setPhase('celebrating');
        playApplause(mutedRef.current);
        void finishWin(newScore, song.id);
      } else {
        playCrownFanfare(mutedRef.current);
      }
    }
    if (trophiesForScore(newScore, song.notes.length) > trophiesForScore(newScore - 1, song.notes.length)) {
      playCrownFanfare(mutedRef.current);
    }
  };

  const crowns = crownsForScore(score, song.notes.length);
  const trophyStage = isWeeklyVoucherWon(score, song.notes.length);
  const trophies = trophiesForScore(score, song.notes.length);
  const AwardIcon = trophyStage ? Trophy : Crown;
  const tileHeightPct = 100 / VISIBLE_ROWS;
  void renderTick;

  return (
    <main className="piano-stage" aria-label="EX Piano Tiles">
      {!visible && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 p-6">
          <div className="glass-card max-w-xs space-y-3 p-6 text-center">
            <div className="text-4xl">🔒</div>
            <h2 className="text-xl">{L('Jocul nu este disponibil', 'Игра недоступна')}</h2>
            <Link to="/gaming" className="inline-block text-primary">{L('Înapoi la jocuri', 'Назад к играм')}</Link>
          </div>
        </div>
      )}
      <div className="piano-topbar">
        <Button
          variant="secondary"
          size="sm"
          onClick={leaveGame}
          aria-label={L('Înapoi la jocuri', 'Назад к играм')}
        >
          <ArrowLeft className="h-4 w-4" />
          {L('Înapoi', 'Назад')}
        </Button>
        <Button
          variant="secondary"
          size="icon"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? L('Pornește sunetul', 'Включить звук') : L('Oprește sunetul', 'Выключить звук')}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </Button>
      </div>

      <div className="piano-hud">
        <div className="piano-score" aria-live="polite">{score}</div>
        <div className="piano-crowns" aria-label={trophyStage ? L(`${trophies} trofee`, `${trophies} трофеев`) : L(`${crowns} din 3 coroane`, `${crowns} из 3 корон`)}>
          {[1, 2, 3].map((n) => (
            <AwardIcon
              key={n}
              className={`h-5 w-5 transition-transform ${(trophyStage ? trophies : crowns) >= n ? 'scale-110 fill-gold text-gold' : 'text-foreground/30'}`}
            />
          ))}
          {trophyStage && <span className="font-display text-sm text-gold">{trophies}</span>}
        </div>
        <div className="piano-song-pill">
          {lang === 'ru' ? song.titleRu : song.titleRo} · {lang === 'ru' ? song.difficultyRu : song.difficultyRo}
          {isTestMode ? ` · ${L('PROBĂ', 'ПРОБА')}` : ''}
          {trophyStage ? ` · ${L('TROFEE', 'ТРОФЕИ')}` : ''}
        </div>
      </div>

      <div className="piano-lanes">
        {[0, 1, 2, 3].map((lane) => (
          <div
            key={lane}
            className={`piano-lane ${wrongLane === lane ? 'piano-lane-wrong' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              void handleLaneDown(lane);
            }}
            role="button"
            tabIndex={0}
            aria-label={L(`Coloana ${lane + 1}`, `Дорожка ${lane + 1}`)}
          />
        ))}
      </div>

      {tilesRef.current.map((tile) => {
        const bottomPct = (tile.row - scrollRowsRef.current) * tileHeightPct;
        if (bottomPct > 115 || bottomPct + tileHeightPct < -15) return null;
        const isStartTile = phase === 'ready' && tile.id === 0;
        return (
          <div
            key={tile.id}
            className={`piano-tile ${tile.hit ? 'piano-tile-hit' : ''} ${tile.missed ? 'piano-tile-missed' : ''}`}
            style={{
              left: `${tile.lane * 25}%`,
              height: `${tileHeightPct}%`,
              bottom: `${bottomPct}%`,
            }}
          >
            {isStartTile && <span className="piano-tile-start">START</span>}
          </div>
        );
      })}

      {(isClosed || blockedMsg) && (
        <div className="piano-overlay">
          <div className="glass-card w-full max-w-xs space-y-4 p-5 text-center">
            <Music className="mx-auto h-10 w-10 text-primary" />
            <h1 className="font-display text-xl">{L('EX PIANO TILES', 'EX PIANO TILES')}</h1>
            <p className="text-sm text-muted-foreground">{blockedMsg ?? L('Jocul este închis momentan.', 'Игра сейчас закрыта.')}</p>
            <Button className="w-full" onClick={leaveGame}>{L('Înapoi la jocuri', 'Назад к играм')}</Button>
          </div>
        </div>
      )}

      {phase === 'celebrating' && (
        <div className="piano-overlay pointer-events-none" role="status">
          <div className="glass-card w-full max-w-xs space-y-4 p-5 text-center">
            <div className="flex justify-center gap-2 text-gold">{[1, 2, 3].map(n => <Crown key={n} className="h-9 w-9 fill-gold" />)}</div>
            <h2 className="font-display text-2xl">{L('BRAVO! 3 COROANE', 'БРАВО! 3 КОРОНЫ')}</h2>
            <Trophy className="mx-auto h-12 w-12 text-gold" />
            <p className="font-display text-sm">{L('URMEAZĂ TROFEELE!', 'ВПЕРЕДИ ТРОФЕИ!')}</p>
          </div>
        </div>
      )}

      {phase === 'countdown' && (
        <div className="piano-overlay pointer-events-none" role="status" aria-live="assertive">
          <div className="space-y-2 text-center">
            <p className="font-display text-sm tracking-widest text-gold uppercase">
              {countdownReason === 'trophies'
                ? L('TROFEE · VITEZĂ MAXIMĂ', 'ТРОФЕИ · МАКС. СКОРОСТЬ')
                : L('PREGĂTEȘTE-TE', 'ПРИГОТОВЬСЯ')}
            </p>
            <div key={countdown} className="piano-countdown-digit">{countdown}</div>
          </div>
        </div>
      )}

      {phase === 'lost' && (
        <div className="piano-overlay">
          <div className="glass-card w-full max-w-xs space-y-4 p-5 text-center">
            <div className="flex justify-center gap-2">
              {[1, 2, 3].map((n) => (
                <AwardIcon key={n} className={`h-8 w-8 ${(trophyStage ? trophies : crowns) >= n ? 'fill-gold text-gold' : 'text-muted-foreground/30'}`} />
              ))}
            </div>
            <h2 className="font-display text-2xl">
              {L('AI PIERDUT', 'ИГРА ОКОНЧЕНА')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {lang === 'ru' ? song.titleRu : song.titleRo} · {L('Scor', 'Счёт')}: <strong className="text-foreground">{score}</strong>
            </p>
            {trophyStage && <p className="font-display text-gold">{L(`${trophies} TROFEE`, `${trophies} ТРОФЕЕВ`)}</p>}
            {trophyStage && (
              <p className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-foreground">
                {voucherResult === 'recorded'
                  ? L('Voucher săptămânal înregistrat! Administratorul EX GAMING îl va livra pe ID-ul tău Free Fire.', 'Недельный ваучер записан! Администратор EX GAMING доставит его на твой Free Fire ID.')
                  : voucherResult === 'error'
                    ? L('Premiul nu a putut fi confirmat.', 'Не удалось подтвердить приз.')
                  : voucherResult === null
                    ? L('Se verifică premiul…', 'Проверяем приз…')
                  : voucherResult === 'alreadyWon'
                    ? L('Ai câștigat deja Voucherul săptămânal în ultimele 7 zile. Bravo pentru 3 coroane!', 'Ты уже выигрывал недельный ваучер за последние 7 дней. Отличный результат!')
                    : L('Mod de probă · 3 coroane atinse! Fără premii reale sau notificări Telegram în modul probă.', 'Пробный режим · 3 короны взяты! Без реальных призов и уведомлений Telegram.')}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => resetRound(songIdx)}>
                <RotateCcw className="mr-1.5 h-4 w-4" />
                {L('Din nou', 'Снова')}
              </Button>
              <Button onClick={() => resetRound(nextSongIndex(songIdx))}>
                <SkipForward className="mr-1.5 h-4 w-4" />
                {L('Altă piesă', 'Другая песня')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}