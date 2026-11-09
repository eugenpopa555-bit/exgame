import { useEffect, useState } from 'react';
import marshalAsset from '@/assets/ex-race-marshal.png.asset.json';
import { raceIntroStage, type RaceCinematic } from './rules';

/** Shared DIAMOND/DEMO presentation. The supplied marshal artwork itself is unchanged. */
export function RaceStartCeremony({ intro, lang }: { intro: RaceCinematic; lang: string }) {
  const [elapsed, setElapsed] = useState(() => performance.now() - intro.startedAt);
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed(performance.now() - intro.startedAt), 50);
    return () => window.clearInterval(timer);
  }, [intro]);
  const stage = raceIntroStage(elapsed, intro.racers.length);
  if (stage.stage === 'done') return null;
  const racer = intro.racers[stage.index];
  return <div className={`race-cinematic is-${stage.stage}`} data-intro-stage={stage.stage} aria-live="polite">
    {stage.stage === 'cars' && racer && <div className="race-cinematic-name">
      <span>{lang === 'ru' ? 'ПИЛОТ' : 'PILOT'} {stage.index + 1}/{intro.racers.length}</span>
      <strong>{racer.name}</strong>
    </div>}
    <img
      className={`race-marshal ${stage.stage === 'marshal' ? 'is-visible' : ''}`}
      src={marshalAsset.url}
      alt=""
      width={1086}
      height={1448}
      draggable={false}
      aria-hidden="true"
    />
    {stage.stage === 'marshal' && <div className="race-cinematic-start">START!</div>}
  </div>;
}
