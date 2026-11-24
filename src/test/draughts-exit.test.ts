import { expect, it } from 'vitest';
import { draughtsExitPolicy } from '@/lib/draughts-exit';

it('requires confirmation before ending an active robot DEMO without lost diamonds', () => {
  expect(draughtsExitPolicy('robot', true)).toEqual({ confirm: true, forfeitsMatch: false, diamondsLost: 0 });
});
it('warns an active human player of match forfeiture, never inventing diamond stakes', () => {
  expect(draughtsExitPolicy('player', true)).toEqual({ confirm: true, forfeitsMatch: true, diamondsLost: 0 });
});
it('spectators may leave without awarding an opponent a win', () => {
  expect(draughtsExitPolicy('player', true, true).forfeitsMatch).toBe(false);
});
it('leaving a lobby or completed match does not forfeit it', () => {
  expect(draughtsExitPolicy('player', false)).toEqual({ confirm: false, forfeitsMatch: false, diamondsLost: 0 });
});