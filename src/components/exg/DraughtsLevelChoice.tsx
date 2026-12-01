import { Feather, Shield } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { DraughtsLevel } from '@/lib/draughts-bot';

/** Robot strength picked before START; presentation only, the caller decides what each level starts. */
export function DraughtsLevelChoice({ level, onChange, disabled }: { level: DraughtsLevel; onChange: (level: DraughtsLevel) => void; disabled?: boolean }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const options = [
    { id: 'easy' as const, icon: <Feather/>, name: L('UȘOR', 'ЛЕГКО'), note: L('Gândește, dar poate fi învins', 'Думает, но его можно победить') },
    { id: 'hard' as const, icon: <Shield/>, name: L('GREU', 'ТРУДНО'), note: L('Expert, foarte puternic', 'Эксперт, очень сильный') },
  ];
  return <div className="draughts-level" role="radiogroup" aria-label={L('Dificultatea robotului', 'Сложность робота')}>
    {options.map(o => <button key={o.id} type="button" role="radio" aria-checked={level === o.id} disabled={disabled} className="draughts-level-option" onClick={() => onChange(o.id)}>
      {o.icon}<strong>{o.name}</strong><span>{o.note}</span>
    </button>)}
  </div>;
}
