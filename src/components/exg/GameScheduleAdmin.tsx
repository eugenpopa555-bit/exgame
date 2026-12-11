import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useI18n } from '@/lib/i18n';
import { saveGameVisibility, useGameSchedules, type GameSchedule } from '@/lib/game-schedule';
import { useQueryClient } from '@tanstack/react-query';
import { field } from './ui';
import { Button } from '@/components/ui/button';
import { Eye, EyeOff, Gem, FlaskConical } from 'lucide-react';

const NAMES: Record<string, string> = { 'diamond-racing': 'EX DIAMOND RACING', 'lucky-wheel': 'Roata norocului', 'piano-tiles': 'EX PIANO TILES', 'ex-runner': 'EX RUNNER', 'ex-jump': 'EX FLAME JUMP', 'ex-dash': 'EX PENGUIN DASH', 'ex-swing': 'EX DRAGON SWING', 'ex-puzzle': 'EX PUZZLE', 'last-zone': 'EX LAST ZONE', 'combat-3d':'EX COMBAT 3D', 'retakes-io':'RETAKES.IO', 'russian-draughts':'EX DAME · 1 VS 1' };

export function GameScheduleAdmin() {
  const q = useGameSchedules();
  const client = useQueryClient();
  const onSaved = () => {
    void client.invalidateQueries({ queryKey: ['game-schedules'] });
    void client.invalidateQueries({ queryKey: ['game-open'] });
  };
  return <div className="space-y-3">{q.data?.map(s => <Row key={s.game} s={s} onSaved={onSaved} />)}</div>;
}

function Row({ s, onSaved }: { s: GameSchedule; onSaved: () => void }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [v, setV] = useState(s);
  const [busy, setBusy] = useState(false);
  useEffect(() => setV(s), [s]);
  const days = ru ? ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'] : ['Lu','Ma','Mi','Jo','Vi','Sâ','Du'];
  const save = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.from('game_schedules').update({ enabled: v.enabled, visible: v.visible, mode: v.mode, reward_mode: v.reward_mode, always_open: v.always_open, open_from: v.open_from, open_until: v.open_until, days: v.days, updated_at: new Date().toISOString() }).eq('game', s.game).select('game');
      if (error || !data?.length) throw new Error('Settings not saved');
      toast.success(ru ? 'Сохранено' : 'Salvat'); onSaved();
    } catch {
      toast.error(ru ? 'Не удалось сохранить настройки.' : 'Setările nu au putut fi salvate.');
    } finally { setBusy(false); }
  };
  const setVisibility = async (visible: boolean) => {
    if (busy || visible === s.visible) return;
    setBusy(true);
    try {
      await saveGameVisibility(s.game, visible);
      setV(current => ({ ...current, visible }));
      onSaved();
      toast.success(visible ? (ru ? 'Игра видна игрокам' : 'Jocul este vizibil pentru jucători') : (ru ? 'Игра скрыта от игроков' : 'Jocul este ascuns de jucători'));
    } catch {
      toast.error(ru ? 'Не удалось сохранить. Видимость игры не изменена.' : 'Nu s-a putut salva. Vizibilitatea jocului nu a fost schimbată.');
    } finally { setBusy(false); }
  };
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-xs ${on ? 'bg-primary text-primary-foreground' : 'border border-border'}`;
  return (
    <div className="glass-card space-y-3 p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <b>{NAMES[s.game] ?? s.game}</b>
          {!v.visible && <span className="rounded-full bg-destructive/20 px-2 py-0.5 text-[11px] font-medium text-destructive">{ru ? 'Скрыта' : 'Ascuns'}</span>}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.enabled} onChange={e => setV({ ...v, enabled: e.target.checked })} />{ru ? 'Включена' : 'Activ'}</label></div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} size="sm" variant={v.visible ? 'default' : 'outline'} aria-pressed={v.visible} onClick={() => void setVisibility(true)}><Eye />{ru ? 'Показывать в Играх' : 'Vizibil în Jocuri'}</Button>
        <Button disabled={busy} size="sm" variant={!v.visible ? 'destructive' : 'outline'} aria-pressed={!v.visible} onClick={() => void setVisibility(false)}><EyeOff />{ru ? 'Скрыть от игроков' : 'Ascunde de jucători'}</Button>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" className={chip(v.mode === 'daily')} onClick={() => setV({ ...v, mode: 'daily' })}>{ru ? '1 раз в день' : 'O dată pe zi'}</Button>
        <Button variant="ghost" size="sm" className={chip(v.mode === 'unlimited')} onClick={() => setV({ ...v, mode: 'unlimited' })}>{ru ? 'Без лимита' : 'Nelimitat'}</Button>
      </div>
      {s.game!=='combat-3d'&&s.game!=='retakes-io'&&<fieldset className="space-y-2 border-y border-border py-3" disabled={busy}>
        <legend className="font-semibold">{ru ? 'Режим призов' : 'Modul premiilor'}</legend>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={v.reward_mode === 'real' ? 'default' : 'outline'} aria-pressed={v.reward_mode === 'real'} onClick={() => setV({ ...v, reward_mode: 'real' })}><Gem />{ru ? 'Реальные призы' : 'Premii reale'}</Button>
          <Button size="sm" variant={v.reward_mode === 'test' ? 'secondary' : 'outline'} aria-pressed={v.reward_mode === 'test'} onClick={() => setV({ ...v, reward_mode: 'test' })}><FlaskConical />{ru ? 'Только проба' : 'Doar de probă'}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{s.game==='diamond-racing' && v.reward_mode==='real' ? (ru ? 'Финиш минимум со 100 алмазами: гонка проверяется сервером, и собранные алмазы (100–160) сами попадают в кошелёк игрока. ДЕМО с друзьями — без призов.' : 'Finiș cu cel puțin 100 de diamante: cursa este verificată de server, iar diamantele strânse (100–160) intră singure în portofelul jucătorului. DEMO cu prietenii rămâne fără premii.') : s.game==='russian-draughts' ? (v.reward_mode==='real' ? (ru ? 'Бесплатная победа над роботом: недельный ваучер с ручной доставкой. Матчи между игроками и тренировка без призов.' : 'Victoria gratuită contra robotului: voucher săptămânal, cu livrare manuală. Meciurile între jucători și antrenamentul rămân fără premii.') : (ru ? 'Робот и матчи между игроками без призов. Баланс не меняется.' : 'Robotul și meciurile între jucători sunt fără premii. Soldul nu se schimbă.')) : v.reward_mode === 'test' ? (ru ? 'Без реальных призов и игровых уведомлений в Telegram. Лимит попыток выбирается отдельно.' : 'Fără premii reale și fără notificări de joc pe Telegram. Numărul încercărilor se alege separat.') : (ru ? 'Выигрыши записываются для ручной доставки. Уведомления в Telegram включены.' : 'Câștigurile se înregistrează pentru livrare manuală. Notificările de joc pe Telegram sunt active.')}</p>
      </fieldset>}
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" className={chip(v.always_open)} onClick={() => setV({ ...v, always_open: true })}>24/7</Button>
        <Button variant="ghost" size="sm" className={chip(!v.always_open)} onClick={() => setV({ ...v, always_open: false })}>{ru ? 'По расписанию' : 'Program'}</Button>
      </div>
      {!v.always_open && <>
        <div className="flex flex-wrap gap-1">{days.map((d, i) => { const n = i + 1; const on = v.days.includes(n); return <Button variant="ghost" size="sm" key={n} className={chip(on)} onClick={() => setV({ ...v, days: on ? v.days.filter(x => x !== n) : [...v.days, n].sort() })}>{d}</Button>; })}</div>
        <div className="grid grid-cols-2 gap-2">
          <label>{ru ? 'С' : 'De la'}<input type="time" className={field} value={v.open_from.slice(0, 5)} onChange={e => setV({ ...v, open_from: e.target.value })} /></label>
          <label>{ru ? 'До' : 'Până la'}<input type="time" className={field} value={v.open_until.slice(0, 5)} onChange={e => setV({ ...v, open_until: e.target.value })} /></label>
        </div>
        <p className="text-xs text-muted-foreground">{ru ? 'Время Молдовы' : 'Ora Moldovei'}</p>
      </>}
      <Button disabled={busy} onClick={save} className="w-full">{busy ? (ru ? 'Сохранение…' : 'Se salvează…') : (ru ? 'Сохранить' : 'Salvează')}</Button>
    </div>
  );
}
