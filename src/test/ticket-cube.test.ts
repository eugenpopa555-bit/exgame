import { describe, expect, it } from 'vitest';
import { asCubeResult, averageTickets, exchangeLots, pickCubeTickets, ticketsToNextLot, validCubeChances } from '@/lib/ticket-cube';

const chances = { two: 15, three: 6, four: 3, five: 1 };

describe('daily ticket cube rules', () => {
  it('always gives at least one ticket and never more than five', () => {
    for (let roll = 0; roll < 100; roll += 0.5) { const n = pickCubeTickets(roll, chances); expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(5); }
    expect(pickCubeTickets(99.9, { two: 0, three: 0, four: 0, five: 0 })).toBe(1);
  });
  it('follows the owner percentages for X2 to X5', () => {
    expect(pickCubeTickets(0.5, chances)).toBe(5);
    expect(pickCubeTickets(1, chances)).toBe(4);
    expect(pickCubeTickets(4, chances)).toBe(3);
    expect(pickCubeTickets(10, chances)).toBe(2);
    expect(pickCubeTickets(25, chances)).toBe(1);
    expect(averageTickets(chances)).toBeCloseTo(1.4, 5);
  });
  it('refuses percentages above 100 in total or below zero', () => {
    expect(validCubeChances(chances)).toBe(true);
    expect(validCubeChances({ two: 60, three: 30, four: 10, five: 1 })).toBe(false);
    expect(validCubeChances({ two: -1, three: 0, four: 0, five: 0 })).toBe(false);
  });
  it('exchanges only whole lots of 10 tickets', () => {
    expect(exchangeLots(9, 10)).toBe(0);
    expect(exchangeLots(10, 10)).toBe(1);
    expect(exchangeLots(37, 10)).toBe(3);
    expect(ticketsToNextLot(3, 10)).toBe(7);
  });
  it('ignores a cube answer outside X1 to X5', () => {
    expect(asCubeResult({ won: 6, tickets: 6 })).toBeNull();
    expect(asCubeResult({ won: 5, tickets: 12, done: true })).toEqual({ won: 5, tickets: 12, done: true });
  });
});
