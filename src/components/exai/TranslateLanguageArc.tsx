import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { TRANSLATE_LANGS, type TranslateLang } from '@/lib/ex-ai-translate';

type Props = {
  value: TranslateLang;
  onChange: (code: TranslateLang) => void;
  label: string;
  hint: string;
  labelFor: (code: TranslateLang) => string;
  lower?: boolean;
};

/** Both translators use the same hand-turned, keyboard-accessible half-wheel. */
export function TranslateLanguageArc({ value, onChange, label, hint, labelFor, lower = false }: Props) {
  const index = Math.max(0, TRANSLATE_LANGS.findIndex((lang) => lang.code === value));
  const [position, setPosition] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; index: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const wheel = useRef(0);
  const select = (next: number) => {
    const lang = TRANSLATE_LANGS[((next % TRANSLATE_LANGS.length) + TRANSLATE_LANGS.length) % TRANSLATE_LANGS.length];
    if (lang) onChange(lang.code);
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (gesture.current?.id !== event.pointerId) return;
    suppressClick.current = gesture.current.moved;
    gesture.current = null;
    setPosition(null);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return <section className="translate-arc-section" data-lower={lower}>
    {!lower && <h3>{label}</h3>}
    <div className="translate-arc" role="group" aria-label={label} aria-description={hint} data-dragging={position !== null}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        suppressClick.current = false;
        gesture.current = { id: event.pointerId, x: event.clientX, index, moved: false };
      }}
      onPointerMove={(event) => {
        const start = gesture.current;
        if (!start || start.id !== event.pointerId) return;
        const dx = event.clientX - start.x;
        if (!start.moved && Math.abs(dx) < 10) return;
        start.moved = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        const next = start.index - dx / 48;
        setPosition(next);
        select(Math.round(next));
      }}
      onPointerUp={end}
      onPointerCancel={() => { gesture.current = null; setPosition(null); suppressClick.current = true; }}
      onClickCapture={(event) => {
        if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); event.stopPropagation(); }
      }}
      onWheel={(event) => {
        wheel.current += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (Math.abs(wheel.current) < 45) return;
        select(index + Math.sign(wheel.current));
        wheel.current = 0;
      }}
    >
      <svg className="translate-arc-track" viewBox="0 0 340 138" fill="none" aria-hidden="true">
        <path d={lower ? 'M18 15 Q170 231 322 15' : 'M18 123 Q170 -93 322 123'} />
        <path className="translate-arc-track-inner" d={lower ? 'M35 10 Q170 202 305 10' : 'M35 128 Q170 -64 305 128'} />
      </svg>
      {TRANSLATE_LANGS.map((lang, langIndex) => {
        const count = TRANSLATE_LANGS.length;
        const offset = ((langIndex - (position ?? index) + count * 100 + count / 2) % count) - count / 2;
        const selected = lang.code === value;
        const visible = Math.abs(offset) <= 2.25;
        const angle = offset * Math.PI / 5;
        const x = Math.sin(angle) * 43;
        const y = (lower ? 94 : 18) + (lower ? -1 : 1) * (1 - Math.cos(angle)) * 110;
        return <button key={lang.code} type="button" className="translate-arc-language" data-distance={Math.round(Math.abs(offset))} hidden={!visible}
          style={{ '--arc-x': `${50 + x}%`, '--arc-y': `${y}px` } as CSSProperties}
          aria-pressed={selected} aria-label={labelFor(lang.code)} tabIndex={selected ? 0 : -1}
          onClick={() => select(selected ? index + 1 : langIndex)}
          onKeyDown={(event) => {
            if (['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
              event.preventDefault();
              select(event.key === 'Home' ? 0 : event.key === 'End' ? TRANSLATE_LANGS.length - 1
                : index + (event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1));
            }
          }}
        >{Math.abs(offset) >= 1.5 ? <span aria-hidden="true">{lang.code.toUpperCase()}</span> : labelFor(lang.code)}</button>;
      })}
    </div>
    {lower && <h3>{label}</h3>}
  </section>;
}