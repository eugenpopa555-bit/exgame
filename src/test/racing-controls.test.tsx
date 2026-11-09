import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { Pedal, SteeringArrows } from '@/game/diamond-racing/controls';
import type { RaceInput } from '@/game/diamond-racing/rules';

afterEach(cleanup);

describe('racing touch controls', () => {
  it('holds gas and right steering together, then releases both cleanly', () => {
    Element.prototype.setPointerCapture = vi.fn();
    const input = createRef<RaceInput>() as React.MutableRefObject<RaceInput>;
    input.current = { throttle: 0, brake: 0, steer: 0 };
    render(<><SteeringArrows input={input} /><Pedal input={input} kind="throttle" label="GAZ" /></>);
    const gas = screen.getByRole('button', { name: 'GAZ' });
    const right = screen.getByRole('button', { name: 'Dreapta' });

    fireEvent.pointerDown(gas, { pointerId: 11 });
    fireEvent.pointerDown(right, { pointerId: 12 });
    expect(input.current).toEqual({ throttle: 1, brake: 0, steer: 1 });
    expect(gas).toHaveAttribute('aria-pressed', 'true');

    fireEvent.pointerUp(gas, { pointerId: 11 });
    fireEvent.pointerUp(right, { pointerId: 12 });
    expect(input.current).toEqual({ throttle: 0, brake: 0, steer: 0 });
    expect(gas).toHaveAttribute('aria-pressed', 'false');
  });

  it('releases the pedal if the phone takes away pointer capture', () => {
    Element.prototype.setPointerCapture = vi.fn();
    const input = createRef<RaceInput>() as React.MutableRefObject<RaceInput>;
    input.current = { throttle: 0, brake: 0, steer: 0 };
    render(<Pedal input={input} kind="throttle" label="GAZ" />);
    const gas = screen.getByRole('button', { name: 'GAZ' });
    fireEvent.pointerDown(gas, { pointerId: 7 });
    expect(input.current.throttle).toBe(1);
    fireEvent.lostPointerCapture(gas, { pointerId: 7 });
    expect(input.current.throttle).toBe(0);
  });
});
