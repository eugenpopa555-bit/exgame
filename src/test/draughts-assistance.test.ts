import { expect, it, vi } from 'vitest';
import { adminPracticeHint } from '@/lib/draughts-assistance.server';
import { applyDraughtsMove, initialDraughts, legalDraughtsMoves } from '@/lib/draughts-rules';

const access = () => ({ hasSuperadmin: vi.fn(async () => true), canPlay: vi.fn(async () => true) });
it('code 55 never authorizes an ordinary player', async () => {
  const checks = access(); checks.hasSuperadmin.mockResolvedValue(false);
  expect(await adminPracticeHint({ code: '55', state: initialDraughts() }, checks)).toEqual({ ok: false, error: 'forbidden' });
  expect(checks.canPlay).not.toHaveBeenCalled();
});
it('administrator must enter exactly 55, not another code', async () => {
  expect(await adminPracticeHint({ code: '54', state: initialDraughts() }, access())).toEqual({ ok: false, error: 'wrong_code' });
  const result = await adminPracticeHint({ code: '55', state: initialDraughts() }, access());
  expect(result.ok).toBe(true); if (!result.ok) throw Error('No authorization');
  expect(result.move).not.toBeNull(); expect(legalDraughtsMoves(initialDraughts())).toContainEqual(result.move);
});
it('hidden games or banned accounts cannot receive hints even after activation', async () => {
  const checks = access(); checks.canPlay.mockResolvedValue(false);
  expect(await adminPracticeHint({ code: '55', state: initialDraughts() }, checks)).toEqual({ ok: false, error: 'unavailable' });
});
it('role is rechecked on every recommended move, including after revocation', async () => {
  const checks = access(); const state = initialDraughts();
  expect((await adminPracticeHint({ code: '55', state }, checks)).ok).toBe(true);
  checks.hasSuperadmin.mockResolvedValue(false);
  expect(await adminPracticeHint({ code: '55', state }, checks)).toEqual({ ok: false, error: 'forbidden' });
  expect(checks.hasSuperadmin).toHaveBeenCalledTimes(2);
});
it('assistance shows the compulsory winning capture and its continuation', async () => {
  const state = { ...initialDraughts(), repetitions: [], pieces: [{ x: 1, y: 2, side: 'white' as const, king: false }, { x: 2, y: 3, side: 'black' as const, king: false }, { x: 4, y: 5, side: 'black' as const, king: false }] };
  const copy = JSON.stringify(state);
  expect(await adminPracticeHint({ code: '55', state }, access())).toEqual({ ok: true, move: { from: 17, to: 35, capture: 26 } });
  expect(await adminPracticeHint({ code: '55', state: applyDraughtsMove(state, 17, 35) }, access())).toEqual({ ok: true, move: { from: 35, to: 53, capture: 44 } });
  expect(JSON.stringify(state)).toBe(copy);
});
it('robot turn and completed games have no move hints', async () => {
  expect(await adminPracticeHint({ code: '55', state: { ...initialDraughts(), turn: 'black' } }, access())).toEqual({ ok: true, move: null });
  expect(await adminPracticeHint({ code: '55', state: { ...initialDraughts(), winner: 'white' } }, access())).toEqual({ ok: true, move: null });
});