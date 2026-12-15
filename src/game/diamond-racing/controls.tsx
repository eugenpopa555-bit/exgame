import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { RaceInput } from './rules';
import { clamp } from './rules';
import iceSnowflakeWheel from '@/assets/racing-ice-snowflake-wheel.webp';
import { Button } from '@/components/ui/button';

interface ControlProps {
  input: React.MutableRefObject<RaceInput>;
}

export function SteeringWheel({ input }: ControlProps) {
  const wheel = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const previousAngle = useRef(0);
  const [angle, setAngle] = useState(0);

  const pointerAngle = (event: ReactPointerEvent) => {
    const rect = wheel.current?.getBoundingClientRect();
    if (!rect) return 0;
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
      <img className="race-wheel-ice" src={iceSnowflakeWheel} alt="" draggable={false} width={816} height={816} />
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
  return <Button variant="ghost"
    type="button"
    className={`race-pedal race-pedal-${kind} ${pressed ? 'is-pressed' : ''}`}
    aria-label={label}
    onContextMenu={event => event.preventDefault()}
    aria-pressed={pressed}
    onPointerDown={event => {
      event.preventDefault();
      if (active.current !== null) return;
      active.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      input.current[kind] = 1;
      setPressed(true);
    }}
    onPointerUp={release}
    onPointerCancel={release}
    onLostPointerCapture={release}
  >{label}</Button>;
}

/** Two hold-to-steer arrow buttons: left arrow steers left, right arrow steers right. */
export function SteeringArrows({ input, direction }: ControlProps & { direction?: -1 | 1 }) {
  const [held, setHeld] = useState<-1 | 0 | 1>(0);
  const press = (dir: -1 | 1) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setHeld(dir);
    input.current.steer = dir;
  };
  const release = () => { setHeld(0); input.current.steer = 0; };
  const arrow = (dir: -1 | 1, label: string) => <Button variant="ghost"
    type="button"
    aria-label={label}
    className={`race-arrow ${held === dir ? 'is-held' : ''}`}
    onPointerDown={press(dir)}
    onPointerUp={release}
    onPointerCancel={release}
    onLostPointerCapture={release}
    onContextMenu={event => event.preventDefault()}
  >{dir < 0 ? '‹' : '›'}</Button>;
  return <div className="race-arrows">{direction !== 1 && arrow(-1, 'Stânga')}{direction !== -1 && arrow(1, 'Dreapta')}</div>;
}

type OrientationPermission = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iOS only grants motion sensors after a tap; other browsers resolve immediately. */
export async function requestTiltPermission() {
  try {
    const request = (globalThis.DeviceOrientationEvent as OrientationPermission | undefined)?.requestPermission;
    return request ? (await request()) === 'granted' : true;
  } catch {
    return false;
  }
}

/** Converts a landscape phone tilt (in degrees) into steering: tilt the screen right to steer right. */
export function tiltToSteer(beta: number, screenAngle: number, sensitivityDeg = 22) {
  const sign = screenAngle === 270 || screenAngle === -90 ? -1 : 1;
  const dead = 2.5;
  const raw = beta * sign;
  const value = Math.abs(raw) < dead ? 0 : (raw - Math.sign(raw) * dead) / sensitivityDeg;
  return clamp(value, -1, 1);
}

/** Tilt steering; the on-screen arrows still work while the phone is held flat. */
export function TiltSteering({ input }: ControlProps) {
  const [tilt, setTilt] = useState(0);
  const arrows = useRef(0);
  useEffect(() => {
    const handle = (event: DeviceOrientationEvent) => {
      if (event.beta === null) return;
      const angle = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 90;
      const steer = tiltToSteer(event.beta, angle);
      setTilt(steer);
      if (arrows.current === 0) input.current.steer = steer;
    };
    window.addEventListener('deviceorientation', handle);
    return () => { window.removeEventListener('deviceorientation', handle); input.current.steer = 0; };
  }, [input]);
  const hold = (dir: -1 | 0 | 1) => { arrows.current = dir; input.current.steer = dir; };
  return <div className="race-tilt">
    <div className="race-tilt-meter" aria-label="Înclinare"><span style={{ transform: `translateX(${tilt * 100}%)` }} /></div>
    <div className="race-arrows">
      {([-1, 1] as const).map(dir => <button
        key={dir}
        type="button"
        aria-label={dir < 0 ? 'Stânga' : 'Dreapta'}
        className="race-arrow"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); hold(dir); }}
        onPointerUp={() => hold(0)}
        onPointerCancel={() => hold(0)}
        onContextMenu={event => event.preventDefault()}
      >{dir < 0 ? '‹' : '›'}</button>)}
    </div>
  </div>;
}
