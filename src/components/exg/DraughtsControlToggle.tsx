import { MousePointerClick, MoveUpRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { setDraughtsControl, useDraughtsControl, type DraughtsControl } from '@/lib/draughts-control';

/** Top-of-board setting: swipe a piece towards its square, or tap the piece and then the square. Saved on the device. */
export function DraughtsControlToggle() {
  const { lang } = useI18n(), mode = useDraughtsControl();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const options: { id: DraughtsControl; icon: typeof MoveUpRight; label: string; hint: string }[] = [
    { id: 'swipe', icon: MoveUpRight, label: L('Glisare', 'Свайп'), hint: L('Trage piesa cu degetul spre pătratul dorit', 'Проведи шашкой в нужную сторону') },
    { id: 'tap', icon: MousePointerClick, label: L('Apăsare', 'Нажатие'), hint: L('Apasă piesa, apoi pătratul marcat', 'Нажми шашку, затем отмеченную клетку') },
  ];
  return <div className="draughts-control" role="radiogroup" aria-label={L('Mod de mutare', 'Способ хода')}>
    {options.map(({ id, icon: Icon, label, hint }) => <button key={id} type="button" role="radio" aria-checked={mode === id} title={hint} aria-label={`${label} · ${hint}`} onClick={() => setDraughtsControl(id)}><Icon aria-hidden/><span>{label}</span></button>)}
  </div>;
}
