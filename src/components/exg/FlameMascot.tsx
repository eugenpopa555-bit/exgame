import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { createFlameAudio, type FlameAudio } from '@/lib/flame-audio';
import flame from '@/assets/activity-flame.webp';
import continuous from '@/assets/activity-flame-continuous.mp4.asset.json';
import type { FlamePose } from '@/lib/outfit-spin';
import { Turnable, flamePicture, useFlameOutfit } from './OutfitSpin';

const scenes = [
  { id: 'hello', start: 0, ro: 'Salut, ce faci? 👋', ru: 'Привет, как дела? 👋' },
  { id: 'diamond', start: 5.292, ro: 'Ooo! Ce strălucește acolo? 💎', ru: 'Ого! Что там блестит? 💎' },
  { id: 'curious', start: 14.833, ro: 'Cum ești azi? 😊', ru: 'Как ты сегодня? 😊' },
  { id: 'dance', start: 20.375, ro: 'Jucăm azi? 🎮', ru: 'Сегодня играем? 🎮' },
  { id: 'cheer', start: 25.917, ro: 'Hai, echipă! 🔥', ru: 'Вперёд, команда! 🔥' },
  { id: 'peek', start: 31.458, ro: 'Sunt aici! M-ai văzut? 👀', ru: 'Я здесь! Ты меня заметил? 👀' },
  { id: 'diamond', start: 37, ro: 'Uite ce am găsit! 💎', ru: 'Смотри, что я нашёл! 💎' },
  { id: 'dance', start: 46.542, ro: 'Un dans înainte de joc? ✨', ru: 'Потанцуем перед игрой? ✨' },
] as const;
/** What the dressed flame says in each still pose. */
const POSE_LINES: Record<FlamePose, [string, string]> = {
  hello: ['Salut, ce faci? 👋', 'Привет, как дела? 👋'], hips: ['Jucăm azi? 🎮', 'Сегодня играем? 🎮'],
  diamond: ['Uite ce am găsit! 💎', 'Смотри, что я нашёл! 💎'], lean: ['Sunt aici! M-ai văzut? 👀', 'Я здесь! Ты меня заметил? 👀'],
};

/** Presentation only: never reports activity, awards diamonds or changes calendar state. */
export function FlameMascot({ active }: { active: boolean }) {
  const { lang } = useI18n();
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<FlameAudio | null>(null);
  const scene = scenes[index % scenes.length] ?? scenes[0];
  // Only the bare flame is animated. A dressed flame is one finished picture in the pose the player chose, never clothes laid over the clip.
  const outfit = useFlameOutfit().data;
  const pose = outfit?.pose ?? 'hello';
  const dressed = flamePicture(outfit?.worn ?? [], pose);
  const playing = active && visible && !reduced && !dressed;
  const line = dressed ? POSE_LINES[pose][lang === 'ru' ? 1 : 0] : lang === 'ru' ? scene.ru : scene.ro;
  const syncScene = () => {
    const time = video.current?.currentTime ?? 0;
    let nextIndex = 0;
    scenes.forEach((item, position) => { if (time >= item.start) nextIndex = position; });
    setIndex(nextIndex);
  };

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { setVisible(document.visibilityState === 'visible'); setReduced(preference.matches); };
    sync(); document.addEventListener('visibilitychange', sync); preference.addEventListener('change', sync);
    return () => { document.removeEventListener('visibilitychange', sync); preference.removeEventListener('change', sync); };
  }, []);
  useEffect(() => {
    const player = video.current;
    if (!player) return;
    // Strict-mode setup can interrupt the first play() with AbortError; that is not a broken video.
    // Only the media error event selects the still fallback, so an interrupted start never removes the animation.
    if (playing) void player.play().catch(() => undefined);
    else player.pause();
    return () => player.pause();
  }, [playing, dressed]);
  // Sound belongs to the flame page only: it starts with the animation and stops the moment the page is left.
  useEffect(() => {
    if (!playing) return;
    try { audio.current ??= createFlameAudio(); } catch { audio.current = null; }
    const sound = audio.current;
    sound?.start();
    return () => sound?.stop();
  }, [playing]);
  useEffect(() => { if (playing) audio.current?.cue(scene.id); }, [playing, index, scene.id]);
  useEffect(() => () => { audio.current?.dispose(); audio.current = null; }, []);
  return <div className={`activity-flame-stage ${playing || (dressed && active && visible) ? '' : 'activity-flame-still'}`} data-flame-scene={dressed ? `pose-${pose}` : scene.id}>
    <div className="activity-flame-speech-space">
      <p key={line} className="activity-flame-speech font-display" aria-live={active ? 'polite' : 'off'}>{line}</p>
    </div>
    <div className="activity-flame-scene">
      <div className="activity-flame-actor">
        <Turnable>
          {dressed ? <img key={dressed} className="of-doll of-doll-posed" src={dressed} alt={lang === 'ru' ? 'Твоё пламя' : 'Flacăra ta'} width={640} height={640} draggable={false} />
            : !reduced && !videoFailed ? <video ref={video} src={continuous.url} poster={flame} muted loop playsInline preload={active ? 'auto' : 'none'} disablePictureInPicture aria-label={lang === 'ru' ? 'Анимация твоего пламени' : 'Animația flăcării tale'} onTimeUpdate={syncScene} onError={() => setVideoFailed(true)} />
              : <img src={flame} alt={lang === 'ru' ? 'Твоё пламя' : 'Flacăra ta'} width={1024} height={1024} draggable={false} />}
        </Turnable>
      </div>
    </div>
  </div>;
}
