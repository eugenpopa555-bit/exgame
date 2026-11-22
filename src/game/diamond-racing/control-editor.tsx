import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import { Check, Move, RotateCcw, Settings, X, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pedal, SteeringArrows, SteeringWheel, TiltSteering } from './controls';
import type { RaceInput, RaceSettings } from './rules';
import { CONTROL_LAYOUT_KEY, controlBox, defaultControlLayout, normalizeControlLayout, type ControlId, type ControlLayout } from './control-layout';

export function useControlLayout(side: 'left' | 'right' = 'left') {
  const [layout, setLayout] = useState(() => defaultControlLayout(side));
  useEffect(() => {
    try { setLayout(normalizeControlLayout(JSON.parse(localStorage.getItem(CONTROL_LAYOUT_KEY) ?? 'null'), side)); }
    catch { setLayout(defaultControlLayout(side)); }
  }, [side]);
  const save = (next: ControlLayout) => {
    const normalized = normalizeControlLayout(next, side);
    localStorage.setItem(CONTROL_LAYOUT_KEY, JSON.stringify(normalized));
    setLayout(normalized);
  };
  return { layout, save };
}
function useSurface() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 844, height: 390 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    setSize({ width: el.clientWidth, height: el.clientHeight });
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}
type Props = { input: MutableRefObject<RaceInput>; steering: RaceSettings['steering']; layout: ControlLayout; lang: string };
const idsFor = (steering: RaceSettings['steering']): ControlId[] => steering === 'arrows' ? ['left', 'right', 'brake', 'throttle'] : ['steer', 'brake', 'throttle'];
const labelFor = (id: ControlId, lang: string) => ({ steer: lang === 'ru' ? 'Руль' : 'Volan', left: lang === 'ru' ? 'Влево' : 'Stânga', right: lang === 'ru' ? 'Вправо' : 'Dreapta', brake: lang === 'ru' ? 'ТОРМОЗ' : 'FRÂNĂ', throttle: lang === 'ru' ? 'ГАЗ' : 'GAZ' })[id];
function Control({ id, input, steering, lang }: Omit<Props, 'layout'> & { id: ControlId }) {
  if (id === 'steer') return steering === 'tilt' ? <TiltSteering input={input} /> : <SteeringWheel input={input} />;
  if (id === 'left' || id === 'right') return <SteeringArrows input={input} direction={id === 'left' ? -1 : 1} />;
  return <Pedal input={input} kind={id} label={labelFor(id, lang)} />;
}
export function RaceControls(props: Props) {
  const { ref, size } = useSurface();
  useEffect(() => () => { props.input.current = { throttle: 0, brake: 0, steer: 0 }; }, [props.input, props.steering]);
  return <div ref={ref} className="race-custom-controls">{idsFor(props.steering).map(id => <div key={id} data-race-control={id} className="race-custom-control" style={{ ...controlBox(id, props.layout[id], size.width, size.height, props.steering === 'tilt'), opacity: props.layout[id].opacity }}><Control {...props} id={id} /></div>)}</div>;
}
export function ControlSetupPrompt({ lang, busy, onEdit, onContinue, onClose }: { lang: string; busy: boolean; onEdit: () => void; onContinue: () => void; onClose: () => void }) {
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  return <section className="race-layout-prompt race-modal-backdrop"><div className="race-settings" role="dialog" aria-modal="true" aria-label={L('Butoanele tale', 'Твоё управление')}>
    <div className="race-settings-heading"><Settings /><h2>{L('BUTOANELE TALE', 'ТВОЁ УПРАВЛЕНИЕ')}</h2><Button variant="ghost" size="icon" onClick={onClose} disabled={busy} aria-label={L('Înapoi', 'Назад')}><X /></Button></div>
    <div className="race-layout-prompt-actions"><Button variant="outline" onClick={onEdit} disabled={busy}><Move />{L('PERSONALIZEAZĂ', 'НАСТРОИТЬ')}</Button><Button className="race-resume" onClick={onContinue} disabled={busy}><Check />{busy ? '…' : L('CONTINUĂ', 'ПРОДОЛЖИТЬ')}</Button></div>
  </div></section>;
}
export function ControlEditor({ layout, steering, lang, side = 'left', onSave, onCancel }: Omit<Props, 'input'> & { side?: 'left' | 'right'; onSave: (value: ControlLayout) => void; onCancel: () => void }) {
  const { ref, size } = useSurface();
  const [draft, setDraft] = useState(layout);
  const [selected, setSelected] = useState<ControlId>(steering === 'arrows' ? 'left' : 'steer');
  const dummy = useRef<RaceInput>({ throttle: 0, brake: 0, steer: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ id: ControlId; x: number; y: number; placement: ControlLayout[ControlId]; distance: number; resize: boolean } | null>(null);
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const patch = (id: ControlId, change: Partial<ControlLayout[ControlId]>) => setDraft(old => normalizeControlLayout({ ...old, [id]: { ...old[id], ...change } }));
  const down = (id: ControlId, resize = false) => (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setSelected(id);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const points = [...pointers.current.values()];
    const a = points[0], b = points[1];
    gesture.current = { id, x: e.clientX, y: e.clientY, placement: draft[id], distance: a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0, resize };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const points = [...pointers.current.values()], a = points[0], b = points[1];
    if (a && b && g.distance > 0) { patch(g.id, { scale: g.placement.scale * Math.hypot(a.x - b.x, a.y - b.y) / g.distance }); return; }
    if (g.resize) { patch(g.id, { scale: g.placement.scale + (e.clientX - g.x + e.clientY - g.y) / 150 }); return; }
    patch(g.id, { x: g.placement.x + (e.clientX - g.x) / size.width, y: g.placement.y + (e.clientY - g.y) / size.height });
  };
  const release = (e: PointerEvent<HTMLDivElement>) => { pointers.current.delete(e.pointerId); gesture.current = null; pointers.current.clear(); };
  return <section ref={ref} className="race-control-editor" role="dialog" aria-modal="true" aria-label={L('Editează butoanele', 'Редактор управления')}>
    <div className="race-editor-grid" />
    {idsFor(steering).map(id => <div key={id} role="group" aria-label={labelFor(id, lang)} data-editor-control={id} className={`race-custom-control race-edit-control ${selected === id ? 'is-selected' : ''}`} style={{ ...controlBox(id, draft[id], size.width, size.height, steering === 'tilt'), opacity: draft[id].opacity }} onPointerDown={down(id)} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <div className="race-editor-preview" inert><Control id={id} input={dummy} steering={steering} lang={lang} /></div>
      {selected === id && <><span className="race-editor-control-name">{labelFor(id, lang)}</span><div role="slider" tabIndex={0} aria-label={L('Redimensionează', 'Изменить размер')} aria-valuemin={65} aria-valuemax={180} aria-valuenow={Math.round(draft[id].scale * 100)} className="race-editor-resize" onPointerDown={down(id, true)} onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowRight') patch(id, { scale: draft[id].scale + .05 }); if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') patch(id, { scale: draft[id].scale - .05 }); }}><Maximize2 /></div></>}
    </div>)}
    <div className="race-editor-toolbar">
      <div className="race-editor-heading"><Move /><strong>{L('EDITARE BUTOANE', 'РЕДАКТОР КНОПОК')}</strong><Button variant="ghost" size="icon" title={L('Resetează', 'Сбросить')} aria-label={L('Resetează', 'Сбросить')} onClick={() => setDraft(defaultControlLayout(side))}><RotateCcw /></Button><Button variant="ghost" size="icon" aria-label={L('Anulează', 'Отмена')} onClick={onCancel}><X /></Button><Button onClick={() => onSave(draft)}><Check />{L('SALVEAZĂ', 'СОХРАНИТЬ')}</Button></div>
      <div className="race-editor-sliders"><label>{L('Mărime', 'Размер')}<input aria-label={L('Mărime', 'Размер')} type="range" min={65} max={180} value={Math.round(draft[selected].scale * 100)} onChange={e => patch(selected, { scale: Number(e.target.value) / 100 })} /><output>{Math.round(draft[selected].scale * 100)}%</output></label><label>{L('Opacitate', 'Прозрачность')}<input aria-label={L('Opacitate', 'Прозрачность')} type="range" min={35} max={100} value={Math.round(draft[selected].opacity * 100)} onChange={e => patch(selected, { opacity: Number(e.target.value) / 100 })} /><output>{Math.round(draft[selected].opacity * 100)}%</output></label></div>
    </div>
  </section>;
}