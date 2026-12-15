import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { createFlameAudio, type FlameAudio } from '@/lib/flame-audio';
import flame from '@/assets/activity-flame.png';
import continuous from '@/assets/activity-flame-continuous.mp4.asset.json';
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
  const playing = active && visible && !reduced;
  // A dressed flame is a still figure (the clip has no clothes); it can be turned round with a finger either way.
  const dressed = flamePicture(useFlameOutfit().data?.worn ?? []);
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
    if (playing) void player.play().catch(() => setVideoFailed(true));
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
  // Without the clip's clock, the dressed flame changes its line on a timer.
  useEffect(() => {
    if (!dressed || !playing) return;
    const id = window.setInterval(() => setIndex((now) => (now + 1) % scenes.length), 6000);
    return () => window.clearInterval(id);
  }, [dressed, playing]);

  return <div className={`activity-flame-stage ${playing ? '' : 'activity-flame-still'}`} data-flame-scene={scene.id}>
    <div className="activity-flame-speech-space">
      <p key={index} className="activity-flame-speech font-display" aria-live={active ? 'polite' : 'off'}>{lang === 'ru' ? scene.ru : scene.ro}</p>
    </div>
    <div className="activity-flame-scene">
      <div className="activity-flame-actor">
        <Turnable>
          {dressed ? <img className="of-doll of-doll-dressed" src={dressed} alt={lang === 'ru' ? 'Твоё пламя' : 'Flacăra ta'} width={640} height={640} draggable={false} />
            : !reduced && !videoFailed ? <video ref={video} src={continuous.url} poster={flame} muted loop playsInline preload={active ? 'auto' : 'none'} disablePictureInPicture aria-label={lang === 'ru' ? 'Анимация твоего пламени' : 'Animația flăcării tale'} onTimeUpdate={syncScene} onError={() => setVideoFailed(true)} /> : <img src={flame} alt={lang === 'ru' ? 'Твоё пламя' : 'Flacăra ta'} width={1024} height={1024} draggable={false} />}
        </Turnable>
      </div>
    </div>
  </div>;
}