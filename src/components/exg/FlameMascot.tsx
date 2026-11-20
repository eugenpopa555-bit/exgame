import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import flame from '@/assets/activity-flame.png';
import greeting from '@/assets/activity-flame-waving-full.mp4.asset.json';
import diamond from '@/assets/activity-flame-diamond-pickup.mp4.asset.json';
import dance from '@/assets/activity-flame-jump-dance.mp4.asset.json';
import chat from '@/assets/activity-flame-chat-gestures.mp4.asset.json';

const scenes = [
  { id: 'hello', seconds: 6.1, ro: 'Salut, ce faci? 👋', ru: 'Привет, как дела? 👋', video: chat.url },
  { id: 'diamond', seconds: 10.1, ro: 'Ooo! Ce strălucește acolo? 💎', ru: 'Ого! Что там блестит? 💎', video: diamond.url },
  { id: 'curious', seconds: 6.1, ro: 'Cum ești azi? 😊', ru: 'Как ты сегодня? 😊', video: chat.url },
  { id: 'dance', seconds: 6.1, ro: 'Jucăm azi? 🎮', ru: 'Сегодня играем? 🎮', video: dance.url },
  { id: 'cheer', seconds: 6.1, ro: 'Hai, echipă! 🔥', ru: 'Вперёд, команда! 🔥', video: greeting.url },
  { id: 'peek', seconds: 6.1, ro: 'Sunt aici! M-ai văzut? 👀', ru: 'Я здесь! Ты меня заметил? 👀', video: chat.url },
  { id: 'diamond', seconds: 10.1, ro: 'Uite ce am găsit! 💎', ru: 'Смотри, что я нашёл! 💎', video: diamond.url },
  { id: 'dance', seconds: 6.1, ro: 'Un dans înainte de joc? ✨', ru: 'Потанцуем перед игрой? ✨', video: dance.url },
] as const;

/** Presentation only: never reports activity, awards diamonds or changes calendar state. */
export function FlameMascot({ active }: { active: boolean }) {
  const { lang } = useI18n();
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const scene = scenes[index % scenes.length] ?? scenes[0];
  const playing = active && visible && !reduced;
  const next = () => { setVideoFailed(false); setIndex(value => value + 1); };

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { setVisible(document.visibilityState === 'visible'); setReduced(preference.matches); };
    sync(); document.addEventListener('visibilitychange', sync); preference.addEventListener('change', sync);
    return () => { document.removeEventListener('visibilitychange', sync); preference.removeEventListener('change', sync); };
  }, []);
  useEffect(() => {
    if (!playing || !videoFailed) return;
    const timer = window.setTimeout(() => { setVideoFailed(false); setIndex(value => value + 1); }, scene.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [index, playing, scene.seconds, videoFailed]);
  useEffect(() => {
    const player = video.current;
    if (!player) return;
    if (playing) void player.play().catch(() => setVideoFailed(true));
    else player.pause();
    return () => player.pause();
  }, [playing, index]);

  return <div className={`activity-flame-stage ${playing ? '' : 'activity-flame-still'}`} data-flame-scene={scene.id}>
    <div className="activity-flame-speech-space">
      <p key={index} className="activity-flame-speech font-display" aria-live={active ? 'polite' : 'off'}>{lang === 'ru' ? scene.ru : scene.ro}</p>
    </div>
    <div key={`${index}-${reduced}`} className="activity-flame-scene">
      <div className="activity-flame-actor">
        {!reduced && !videoFailed ? <video ref={video} src={scene.video} poster={flame} muted playsInline preload={active ? 'auto' : 'none'} disablePictureInPicture aria-label={lang === 'ru' ? 'Анимация твоего пламени' : 'Animația flăcării tale'} onEnded={next} onError={() => setVideoFailed(true)} /> : <img src={flame} alt={lang === 'ru' ? 'Твоё пламя' : 'Flacăra ta'} width={1024} height={1024} draggable={false} />}
      </div>
    </div>
  </div>;
}