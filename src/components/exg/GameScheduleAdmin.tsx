import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useI18n } from '@/lib/i18n';
import { useGameSchedules, type GameSchedule } from '@/lib/game-schedule';
import { field } from './ui';

const NAMES: Record<string, string> = { 'diamond-racing': 'EX DIAMOND RACING', 'lucky-wheel': 'Roata norocului' };

export function GameScheduleAdmin() {
  const q = useGameSchedules();
  return <div className="space-y-3">{q.data?.map(s => <Row key={s.game} s={s} onSaved={() => q.refetch()} />)}</div>;
}

function Row({ s, onSaved }: { s: GameSchedule; onSaved: () => void }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [v, setV] = useState(s);
  useEffect(() => setV(s), [s]);
  const days = ru ? ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'] : ['Lu','Ma','Mi','Jo','Vi','Sâ','Du'];
  const save = async () => {
    const { error } = await supabase.from('game_schedules').update({ enabled: v.enabled, mode: v.mode, always_open: v.always_open, open_from: v.open_from, open_until: v.open_until, days: v.days, updated_at: new Date().toISOString() }).eq('game', s.game);
    if (error) toast.error(error.message); else { toast.success(ru ? 'Сохранено' : 'Salvat'); onSaved(); }
  };
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-xs ${on ? 'bg-primary text-primary-foreground' : 'border border-border'}`;
  return (
    <div className="glass-card space-y-3 p-4 text-sm">
      <div className="flex items-center justify-between"><b>{NAMES[s.game]}</b>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.enabled} onChange={e => setV({ ...v, enabled: e.target.checked })} />{ru ? 'Включена' : 'Activ'}</label></div>
      <div className="flex gap-2">
        <button className={chip(v.mode === 'daily')} onClick={() => setV({ ...v, mode: 'daily' })}>{ru ? '1 раз в день' : 'O dată pe zi'}</button>
        <button className={chip(v.mode === 'unlimited')} onClick={() => setV({ ...v, mode: 'unlimited' })}>{ru ? 'Без лимита' : 'Nelimitat'}</button>
      </div>
      <div className="flex gap-2">
        <button className={chip(v.always_open)} onClick={() => setV({ ...v, always_open: true })}>24/7</button>
        <button className={chip(!v.always_open)} onClick={() => setV({ ...v, always_open: false })}>{ru ? 'По расписанию' : 'Program'}</button>
      </div>
      {!v.always_open && <>
        <div className="flex flex-wrap gap-1">{days.map((d, i) => { const n = i + 1; const on = v.days.includes(n); return <button key={n} className={chip(on)} onClick={() => setV({ ...v, days: on ? v.days.filter(x => x !== n) : [...v.days, n].sort() })}>{d}</button>; })}</div>
        <div className="grid grid-cols-2 gap-2">
          <label>{ru ? 'С' : 'De la'}<input type="time" className={field} value={v.open_from.slice(0, 5)} onChange={e => setV({ ...v, open_from: e.target.value })} /></label>
          <label>{ru ? 'До' : 'Până la'}<input type="time" className={field} value={v.open_until.slice(0, 5)} onChange={e => setV({ ...v, open_until: e.target.value })} /></label>
        </div>
        <p className="text-xs text-muted-foreground">{ru ? 'Время Молдовы' : 'Ora Moldovei'}</p>
      </>}
      <button onClick={save} className="w-full rounded-lg bg-primary py-2 text-primary-foreground">{ru ? 'Сохранить' : 'Salvează'}</button>
    </div>
  );
}
