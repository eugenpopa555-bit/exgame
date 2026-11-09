import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { RaceInput } from './rules';
import { clamp } from './rules';

interface ControlProps {
  input: React.MutableRefObject<RaceInput>;
}

export function SteeringWheel({ input }: ControlProps) {
  const wheel = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const previousAngle = useRef(0);
  const [angle, setAngle] = useState(0);

  const pointerAngle = (event: ReactPointerEvent) => {
    const rect = wheel.current!.getBoundingClientRect();
    return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
  };
  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== null) return;
    pointer.current = event.pointerId;
    previousAngle.current = pointerAngle(event);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    const next = pointerAngle(event);
    let delta = next - previousAngle.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    previousAngle.current = next;
    const updated = clamp(angle + delta, -125, 125);
    setAngle(updated);
    input.current.steer = updated / 125;
  };
  const release = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setAngle(0);
    input.current.steer = 0;
  };

  return <div className="race-steering" aria-label="Volan">
    <div
      ref={wheel}
      role="slider"
      aria-label="Direcție"
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round(angle / 1.25)}
      tabIndex={0}
      className={`race-wheel ${pointer.current === null ? 'is-centered' : ''}`}
      style={{ transform: `rotate(${angle}deg)` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="race-wheel-spoke left" />
      <span className="race-wheel-spoke right" />
      <span className="race-wheel-spoke bottom" />
      <span className="race-wheel-hub">EX</span>
    </div>
  </div>;
}

export function Pedal({ input, kind, label }: ControlProps & { kind: 'throttle' | 'brake'; label: string }) {
  const active = useRef<number | null>(null);
  const [pressed, setPressed] = useState(false);
  const release = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (active.current !== event.pointerId) return;
    active.current = null;
    input.current[kind] = 0;
    setPressed(false);
  };
  return <button
    type="button"
    className={`race-pedal race-pedal-${kind} ${pressed ? 'is-pressed' : ''}`}
    aria-label={label}
    onContextMenu={event => event.preventDefault()}
    onPointerDown={event => {
      if (active.current !== null) return;
      active.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      input.current[kind] = 1;
      setPressed(true);
    }}
    onPointerUp={release}
    onPointerCancel={release}
  >{label}</button>;
}

/** Two hold-to-steer arrow buttons: left arrow steers left, right arrow steers right. */
export function SteeringArrows({ input }: ControlProps) {
  const [held, setHeld] = useState<-1 | 0 | 1>(0);
  const press = (dir: -1 | 1) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setHeld(dir);
    input.current.steer = dir;
  };
  const release = () => { setHeld(0); input.current.steer = 0; };
  const arrow = (dir: -1 | 1, label: string) => <button
    type="button"
    aria-label={label}
    className={`race-arrow ${held === dir ? 'is-held' : ''}`}
    onPointerDown={press(dir)}
    onPointerUp={release}
    onPointerCancel={release}
    onLostPointerCapture={release}
    onContextMenu={event => event.preventDefault()}
  >{dir < 0 ? '‹' : '›'}</button>;
  return <div className="race-arrows">{arrow(-1, 'Stânga')}{arrow(1, 'Dreapta')}</div>;
}
