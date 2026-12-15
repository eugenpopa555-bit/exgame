import type { ReactNode } from 'react';
import { useI18n } from '@/lib/i18n';
import { BackButton } from './BackButton';
import { FlameMascot } from './FlameMascot';
import { FlameWardrobe } from './OutfitSpin';

/** The flame's own page, opened from the Home circle: only the flame, its effects and how many days in a row were active. */
export function FlameScreen({ streak, loaded, failed, onBack, rewardControls }: { streak: number; loaded: boolean; failed: boolean; onBack: () => void; rewardControls?: ReactNode }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  return <div className="activity-journey theme-dark fixed inset-0 z-[65] flex flex-col bg-background text-foreground" role="dialog" aria-modal="true" aria-label={L('Flacăra ta', 'Твоё пламя')}>
    <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackButton onBack={onBack} />
      <h1 className="min-w-0 flex-1 text-lg">{L('Flacăra ta', 'Твоё пламя')}</h1>
    </header>
    <div className="activity-flame-page min-h-0 flex-1">
      <div className="activity-flame-content">
        <FlameMascot active />
        <FlameWardrobe />
        {loaded ? <>
          <strong className="activity-flame-count font-display text-gold" data-testid="flame-streak">{streak}</strong>
          <p className="text-base text-muted-foreground">{streak === 1 ? L('zi activă consecutivă', 'активный день подряд') : L('zile active consecutive', 'активных дней подряд')}</p>
          <div className="activity-flame-milestones" aria-label={L('Progres spre 7 zile', 'Прогресс до 7 дней')}>{Array.from({ length: 7 }, (_, i) => <span key={i} className={i < streak ? 'activity-flame-day-done' : ''}>{i + 1}</span>)}</div>
        </> : <p className="text-muted-foreground">{failed ? L('Activitatea nu poate fi citită acum. Încearcă din nou.', 'Активность сейчас недоступна. Попробуй ещё раз.') : L('Se verifică activitatea…', 'Проверяем активность…')}</p>}
        <div className="w-full max-w-sm space-y-3 px-4">{rewardControls ?? <p className="text-sm text-muted-foreground">{L('5 minute pe zi în aplicație țin flacăra aprinsă. 7 zile la rând = 110 💎, care intră singure în portofel.', '5 минут в день в приложении поддерживают пламя. 7 дней подряд = 110 💎, которые сами попадают в кошелёк.')}</p>}</div>
      </div>
    </div>
  </div>;
}
