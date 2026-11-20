import { useEffect, useRef, useState } from 'react';
import { Gem, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import flame from '@/assets/activity-flame.png';
import greeting from '@/assets/activity-flame-waving-full.mp4.asset.json';

const scenes = [
  { id: 'hello', seconds: 7, ro: 'Salut, ce faci? 👋', ru: 'Привет, как дела? 👋', video: true },
  { id: 'diamond', seconds: 12, ro: 'Ooo! Ce strălucește acolo? 💎', ru: 'Ого! Что там блестит? 💎', video: false },
  { id: 'curious', seconds: 7, ro: 'Cum ești azi? 😊', ru: 'Как ты сегодня? 😊', video: true },
  { id: 'dance', seconds: 8, ro: 'Jucăm azi? 🎮', ru: 'Сегодня играем? 🎮', video: false },
  { id: 'cheer', seconds: 7, ro: 'Hai, echipă! 🔥', ru: 'Вперёд, команда! 🔥', video: true },
  { id: 'peek', seconds: 7, ro: 'Sunt aici! M-ai văzut? 👀', ru: 'Я здесь! Ты меня заметил? 👀', video: false },
  { id: 'diamond', seconds: 12, ro: 'Uite ce am găsit! 💎', ru: 'Смотри, что я нашёл! 💎', video: false },
  { id: 'dance', seconds: 8, ro: 'Un dans înainte de joc? ✨', ru: 'Потанцуем перед игрой? ✨', video: false },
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

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { setVisible(document.visibilityState === 'visible'); setReduced(preference.matches); };
    sync(); document.addEventListener('visibilitychange', sync); preference.addEventListener('change', sync);
    return () => { document.removeEventListener('visibilitychange', sync); preference.removeEventListener('change', sync); };
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex(value => value + 1), scene.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [index, playing, scene.seconds]);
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
    <div key={`${index}-${reduced}`} className={`activity-flame-scene activity-flame-scene-${scene.id}`}>
      <div className="activity-flame-actor">
        {scene.video && !reduced && !videoFailed ? <video ref={video} src={greeting.url} poster={flame} muted loop playsInline preload="metadata" disablePictureInPicture aria-label={lang === 'ru' ? 'Пламя машет и улыбается' : 'Flacăra salută și zâmbește'} onError={() => setVideoFailed(true)} /> : <img src={flame} alt={lang === 'ru' ? 'Твоё пламя' : 'Flacăra ta'} width={1024} height={1024} draggable={false} />}
      </div>
      {scene.id === 'diamond' && <div className="activity-flame-gem" aria-hidden="true"><Gem /><Sparkles className="activity-flame-glint" /><span className="activity-flame-gem-trail">✦</span></div>}
      {(scene.id === 'dance' || scene.id === 'cheer') && <div className="activity-flame-sparks" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span></div>}
    </div>
  </div>;
}