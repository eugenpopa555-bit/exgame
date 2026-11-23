import { useState } from 'react';
import { Crosshair, Flame, Shield, Swords, Target, Users, X } from 'lucide-react';
import { LAST_ZONE_MODES, type LastZoneModeId, type SquadSize } from './modes';

interface ModeSelectorProps {
  lang: 'ro' | 'ru';
  selectedMode: LastZoneModeId;
  squadSize: SquadSize;
  onSelect: (mode: LastZoneModeId, squad: SquadSize) => void;
  onClose: () => void;
}

export function ModeSelector({ lang, selectedMode, squadSize, onSelect, onClose }: ModeSelectorProps) {
  const [tab, setTab] = useState<'official' | 'custom'>('official');
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);

  const featured = LAST_ZONE_MODES.find((m) => m.featured);
  const gridModes = LAST_ZONE_MODES.filter((m) => !m.featured && m.category === tab && m.id !== 'training');
  const trainingMode = LAST_ZONE_MODES.find((m) => m.id === 'training')!;
  const current = LAST_ZONE_MODES.find((m) => m.id === selectedMode) ?? LAST_ZONE_MODES[1]!;

  const pickMode = (id: LastZoneModeId) => {
    const m = LAST_ZONE_MODES.find((x) => x.id === id) ?? current;
    const nextSquad = m.squads.includes(squadSize) ? squadSize : m.squads[0]!;
    onSelect(id, nextSquad);
  };

  return (
    <div className="lz-modal-backdrop" role="dialog" aria-label={L('Selectează modul de joc', 'Выбор режима игры')}>
      {/* Top tabs matching IMG_6219 */}
      <div className="mb-3 flex items-center justify-between border-b border-white/15 pb-2">
        <div className="w-8" />
        <div className="flex items-center gap-6 text-xs font-extrabold uppercase tracking-wider sm:text-sm">
          <button
            type="button"
            onClick={() => setTab('official')}
            className={`pb-1 transition-colors ${tab === 'official' ? 'border-b-2 border-amber-400 text-amber-300' : 'text-slate-400 hover:text-white'}`}
          >
            {L('MOD OFICIAL', 'ОФИЦИАЛЬНЫЙ РЕЖИМ')}
          </button>
          <span className="text-white/25">|</span>
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`pb-1 transition-colors ${tab === 'custom' ? 'border-b-2 border-amber-400 text-amber-300' : 'text-slate-400 hover:text-white'}`}
          >
            {L('INSULĂ PERSONALIZATĂ', 'ЛИЧНЫЙ ОСТРОВ')}
          </button>
        </div>
        <button type="button" onClick={onClose} aria-label={L('Închide', 'Закрыть')} className="lz-icon-btn">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Mode cards grid */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12">
        {tab === 'official' && featured && (
          <button
            type="button"
            onClick={() => pickMode(featured.id)}
            className={`lz-mode-card min-h-[150px] sm:col-span-5 ${selectedMode === featured.id ? 'lz-mode-card--selected' : ''}`}
            style={{ background: 'linear-gradient(155deg, rgba(124,58,237,0.72), rgba(30,27,75,0.92) 55%, rgba(15,23,42,0.96))' }}
          >
            <div className="mb-auto flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded bg-violet-500/40 px-2 py-0.5 text-[10px] font-extrabold uppercase text-violet-100">
                <Flame className="h-3 w-3 text-amber-300" />
                {L('SEZON ACTIV', 'АКТИВНЫЙ СЕЗОН')}
              </span>
              <Shield className="h-5 w-5 text-amber-300" />
            </div>
            <p className="font-display text-lg uppercase italic tracking-wide text-white sm:text-xl">
              {lang === 'ru' ? featured.titleRu : featured.titleRo}
            </p>
            <p className="text-xs text-violet-200">{lang === 'ru' ? featured.subtitleRu : featured.subtitleRo}</p>
          </button>
        )}

        <div className={`grid grid-cols-2 gap-2.5 ${tab === 'official' ? 'sm:col-span-7' : 'sm:col-span-12'}`}>
          {gridModes.map((m) => {
            const Icon = m.id === 'duel-1v1' ? Swords : m.id === 'clash-squad' ? Users : Crosshair;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => pickMode(m.id)}
                className={`lz-mode-card min-h-[108px] ${selectedMode === m.id ? 'lz-mode-card--selected' : ''}`}
                style={{
                  background:
                    m.accent === 'gold'
                      ? 'linear-gradient(135deg, rgba(217,119,6,0.45), rgba(15,23,42,0.94))'
                      : m.accent === 'cyan'
                        ? 'linear-gradient(135deg, rgba(14,116,144,0.5), rgba(15,23,42,0.94))'
                        : m.accent === 'rose'
                          ? 'linear-gradient(135deg, rgba(190,18,60,0.45), rgba(15,23,42,0.94))'
                          : 'linear-gradient(135deg, rgba(109,40,217,0.5), rgba(15,23,42,0.94))',
                }}
              >
                <Icon className="mb-auto h-5 w-5 text-amber-300" />
                <p className="font-display text-sm uppercase tracking-wide text-white">
                  {lang === 'ru' ? m.titleRu : m.titleRo}
                </p>
                <p className="text-[11px] text-slate-300">{lang === 'ru' ? m.subtitleRu : m.subtitleRo}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom bar: Squad size + Training shortcut + Confirm */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5">
        <div className="flex items-center gap-1.5">
          {(['solo', 'duo', 'squad'] as const).map((sq) => {
            const allowed = current.squads.includes(sq);
            return (
              <button
                key={sq}
                type="button"
                disabled={!allowed}
                onClick={() => onSelect(current.id, sq)}
                className={`rounded px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider transition-colors ${
                  squadSize === sq
                    ? 'bg-amber-400 text-slate-950'
                    : allowed
                      ? 'border border-white/20 bg-white/5 text-slate-200 hover:border-amber-400/60'
                      : 'cursor-not-allowed border border-white/10 bg-white/5 text-slate-500 opacity-40'
                }`}
              >
                {sq}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onSelect(trainingMode.id, 'solo');
              onClose();
            }}
            className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider ${
              selectedMode === 'training'
                ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                : 'border-white/20 bg-white/5 text-slate-200 hover:border-amber-400/60'
            }`}
          >
            <Target className="h-3.5 w-3.5 text-amber-300" />
            {L('ANTRENAMENT', 'ТРЕНИРОВКА')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-amber-400 px-4 py-1.5 font-display text-xs uppercase tracking-wider text-slate-950"
          >
            {L('CONFIRMĂ', 'ПОДТВЕРДИТЬ')}
          </button>
        </div>
      </div>
    </div>
  );
}