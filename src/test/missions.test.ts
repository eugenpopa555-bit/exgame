import { describe, expect, it } from 'vitest';
import { FF_MISSIONS, MISSION_COINS, claimButton, exMissionsFor, ffProgress, groupDone, missionText, type Mission, type MissionsStatus } from '@/lib/missions';

const status = (ff: [number | null, number | null], ex: [number, number], claimed: { ff?: boolean; ex?: boolean } = {}): MissionsStatus => ({
  day: '2026-12-14',
  ff: { missions: [{ kind: 'kills', target: 10, progress: ff[0] }, { kind: 'games', target: 5, progress: ff[1] }], claimed: !!claimed.ff },
  ex: { missions: [{ kind: 'videos', target: 3, progress: ex[0] }, { kind: 'friends', target: 5, progress: ex[1] }], claimed: !!claimed.ex },
  coins: { ...MISSION_COINS },
});

describe('daily missions', () => {
  it('asks for 10 kills and 5 matches and pays 50 coins for Free Fire, 20 for EX GAME', () => {
    expect(FF_MISSIONS).toEqual([{ kind: 'kills', target: 10 }, { kind: 'games', target: 5 }]);
    expect(MISSION_COINS).toEqual({ ff: 50, ex: 20 });
  });
  it('counts only what was done since the first reading of the day and never guesses', () => {
    expect(ffProgress(1200, 1207)).toBe(7);
    expect(ffProgress(1200, 1190)).toBe(0);
    expect(ffProgress(null, 1207)).toBeNull();
    expect(ffProgress(1200, null)).toBeNull();
  });
  it('a group is finished only when every mission reached its target', () => {
    const done: Mission = { kind: 'kills', target: 10, progress: 10 }, short: Mission = { kind: 'games', target: 5, progress: 4 }, unknown: Mission = { kind: 'games', target: 5, progress: null };
    expect(groupDone([done, { ...short, progress: 5 }])).toBe(true);
    expect(groupDone([done, short])).toBe(false);
    expect(groupDone([done, unknown])).toBe(false);
  });
  it('is one button: locked on Free Fire until that group is done, then it pays it', () => {
    expect(claimButton(status([9, 5], [0, 0]))).toEqual({ group: 'ff', ready: false });
    expect(claimButton(status([10, 5], [0, 0]))).toEqual({ group: 'ff', ready: true });
  });
  it('turns to EX GAME when only that group is finished, and after Free Fire was paid', () => {
    expect(claimButton(status([2, 1], [3, 5]))).toEqual({ group: 'ex', ready: true });
    expect(claimButton(status([10, 5], [1, 5], { ff: true }))).toEqual({ group: 'ex', ready: false });
    expect(claimButton(status([null, null], [3, 5], { ex: true }))).toEqual({ group: 'ff', ready: false });
  });
  it('disappears once both groups were paid today', () => {
    expect(claimButton(status([10, 5], [3, 5], { ff: true, ex: true }))).toBeNull();
  });
  it('gives different app missions on consecutive days and repeats after a week', () => {
    const monday = exMissionsFor('2026-12-14'), tuesday = exMissionsFor('2026-12-15');
    expect(monday).toHaveLength(2);
    expect(tuesday).not.toEqual(monday);
    expect(exMissionsFor('2026-12-21')).toEqual(monday);
    for (let d = 14; d <= 20; d += 1) for (const plan of exMissionsFor(`2026-12-${d}`)) expect(plan.target).toBeGreaterThan(0);
  });
  it('writes the missions in Romanian and Russian', () => {
    expect(missionText('kills', 10, 'ro')).toBe('Fă 10 kill-uri');
    expect(missionText('games', 5, 'ro')).toBe('Joacă 5 meciuri');
    expect(missionText('kills', 10, 'ru')).toBe('Сделай 10 киллов');
    expect(missionText('games', 5, 'ru')).toBe('Сыграй 5 матчей');
    expect(missionText('friends', 5, 'ru')).toBe('Добавь 5 друзей');
  });
});
