import { X } from 'lucide-react';
import { DEFAULT_LAST_ZONE_SETTINGS, type LastZoneSettings } from './modes';

interface SettingsModalProps {
  lang: 'ro' | 'ru';
  settings: LastZoneSettings;
  onChange: (next: LastZoneSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ lang, settings, onChange, onClose }: SettingsModalProps) {
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const sliders: { key: keyof LastZoneSettings; ro: string; ru: string }[] = [
    { key: 'sensitivityGeneral', ro: 'Generală', ru: 'Общая' },
    { key: 'sensitivityX', ro: 'Cameră X', ru: 'Камера X' },
    { key: 'sensitivityY', ro: 'Cameră Y', ru: 'Камера Y' },
    { key: 'sensitivityRedDot', ro: 'Red Dot', ru: 'Коллиматор' },
    { key: 'sensitivity2x', ro: 'Lunetă 2x', ru: 'Прицел 2x' },
    { key: 'sensitivity4x', ro: 'Lunetă 4x', ru: 'Прицел 4x' },
    { key: 'sensitivitySniper', ro: 'Sniper Scope', ru: 'Снайперский прицел' },
  ];

  return (
    <div className="lz-modal-backdrop" role="dialog" aria-label={L('Setări Last Zone', 'Настройки Last Zone')}>
      <div className="mb-3 flex items-center justify-between border-b border-white/15 pb-2">
        <h2 className="font-display text-base uppercase tracking-wider text-amber-300">
          {L('SETĂRI & SENSIBILITATE', 'НАСТРОЙКИ И ЧУВСТВИТЕЛЬНОСТЬ')}
        </h2>
        <button type="button" onClick={onClose} aria-label={L('Închide', 'Закрыть')} className="lz-icon-btn">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto sm:grid-cols-2">
        <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/5 p-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            {L('SENSIBILITATE', 'ЧУВСТВИТЕЛЬНОСТЬ')}
          </p>
          {sliders.map(({ key, ro, ru }) => {
            const val = Number(settings[key]);
            return (
              <label key={key} className="block text-xs">
                <div className="mb-1 flex justify-between text-slate-200">
                  <span>{L(ro, ru)}</span>
                  <span className="font-bold text-amber-300">{val}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={val}
                  onChange={(e) => onChange({ ...settings, [key]: Number(e.target.value) })}
                  className="h-1.5 w-full accent-amber-400"
                />
              </label>
            );
          })}
        </div>

        <div className="space-y-3 rounded-lg border border-white/10 bg-white/5 p-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            {L('GRAFICĂ & COMENZI', 'ГРАФИКА И УПРАВЛЕНИЕ')}
          </p>
          <div className="flex gap-2">
            {(['low', 'medium', 'high'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onChange({ ...settings, graphics: g })}
                className={`flex-1 rounded py-1.5 text-xs font-extrabold uppercase ${
                  settings.graphics === g
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-white/15 bg-white/5 text-slate-200'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between text-xs text-slate-200">
            <span>{L('Auto Sprint', 'Автоспринт')}</span>
            <input
              type="checkbox"
              checked={settings.autoSprint}
              onChange={(e) => onChange({ ...settings, autoSprint: e.target.checked })}
              className="h-4 w-4 accent-amber-400"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-slate-200">
            <span>{L('Sunet activ', 'Звук включён')}</span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onChange({ ...settings, soundEnabled: e.target.checked })}
              className="h-4 w-4 accent-amber-400"
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_LAST_ZONE_SETTINGS)}
            className="w-full rounded border border-white/20 py-1.5 text-xs font-bold uppercase text-slate-300 hover:border-amber-400/60"
          >
            {L('Resetează setările', 'Сбросить настройки')}
          </button>
        </div>
      </div>
    </div>
  );
}