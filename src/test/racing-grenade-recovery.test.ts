import { describe, expect, it } from 'vitest';
import { createRaceState, startRace, stepRace } from '@/game/diamond-racing/rules';
const idle = { throttle: 0, brake: 0, steer: 0 };
function race() {
  const s = createRaceState(); s.bots = []; s.obstacles = []; s.powerUps = [];
  s.grenades = [{ progress: 350, lateral: 0, taken: false }, { progress: 650, lateral: 0, taken: false }];
  startRace(s); return s;
}
function explode(s: ReturnType<typeof race>, progress = 350) {
  s.progress = progress; s.lateral = 0; stepRace(s, idle, 0);
  for (let i = 0; i < 21; i++) stepRace(s, idle, .05);
}
describe('grenade recovery rules', () => {
  it('has no recovery clocks before a grenade is taken', () => { expect(race().recoveryClocks).toHaveLength(0); });
  it('explodes, replaces the selected car at the start and does not reset the timer', () => {
    const s = race(); s.car = 'sedan'; s.timeLeft = 40;
    s.progress = 350; stepRace(s, idle, 0);
    expect(s.events).toContain('explosion'); expect(s.explosionTime).toBe(1);
    for (let i = 0; i < 20; i++) stepRace(s, idle, .05);
    expect(s.progress).toBe(0); expect(s.carGeneration).toBe(1); expect(s.car).toBe('sedan'); expect(s.timeLeft).toBeCloseTo(39);
  });
  it('preserves collected totals, removes passed gems and allows only gems ahead of the old high-water mark', () => {
    const s = race(); s.collected = 1; s.diamonds = [{ progress: 100, lateral: 0, collected: true }, { progress: 150, lateral: 0, collected: false }, { progress: 400, lateral: 0, collected: false }];
    explode(s); s.progress = 150; stepRace(s, idle, 0); expect(s.collected).toBe(1); expect(s.diamonds[1]?.missed).toBe(true);
    s.progress = 400; stepRace(s, idle, 0); expect(s.collected).toBe(2);
  });
  it('creates exactly two clocks after damage, each gives two seconds once', () => {
    const s = race(); explode(s); expect(s.recoveryClocks).toHaveLength(2);
    for (const clock of s.recoveryClocks) { s.progress = clock.progress; const before = s.timeLeft; stepRace(s, idle, 0); expect(s.timeLeft).toBe(before + 2); stepRace(s, idle, 0); expect(s.timeLeft).toBe(before + 2); }
  });
  it('does not replenish clocks or grenades after a second explosion', () => {
    const s = race(); explode(s); s.progress = 75; stepRace(s, idle, 0); explode(s, 650);
    expect(s.recoveryClocks).toHaveLength(2); expect(s.recoveryClocks[0]?.taken).toBe(true); expect(s.carGeneration).toBe(2); expect(s.grenades.every(g => g.taken)).toBe(true);
  });
  it('loses if remaining time expires during the explosion', () => { const s = race(); s.timeLeft = .2; explode(s); expect(s.phase).toBe('lost'); expect(s.timeLeft).toBe(0); });
  it('keeps shared versus racing free from solo traps', () => { const s = createRaceState('versus'); expect(s.grenades).toHaveLength(0); expect(s.recoveryClocks).toHaveLength(0); });
});