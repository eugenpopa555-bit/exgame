import { describe, expect, it } from 'vitest';
import { isPcApp, playedSideways } from '@/lib/pc-app';

describe('computer build screen', () => {
  it('widens the window only for games played sideways', () => {
    expect(playedSideways('/gaming/diamond-racing')).toBe(true);
    expect(playedSideways('/gaming/dame')).toBe(true);
    expect(playedSideways('/kwroom/abc')).toBe(true);
    expect(playedSideways('/gaming/race-room/abc')).toBe(true);
    expect(playedSideways('/')).toBe(false);
    expect(playedSideways('/gaming')).toBe(false);
    expect(playedSideways('/gaming/ex-jump')).toBe(false);
    expect(playedSideways('/kwroom/')).toBe(false);
  });
  it('is never detected in a browser or the phone app', () => {
    expect(isPcApp()).toBe(false);
  });
});

import { apkChannel } from '@/lib/apk-info';
describe('installer channel', () => {
  it('sends only the -pc build to the computer slot', () => {
    expect(apkChannel('2.4-pc')).toBe('pc');
    expect(apkChannel(' 2.5-PC ')).toBe('pc');
    expect(apkChannel('2.4')).toBe('phone');
    expect(apkChannel('2.4-pc1')).toBe('phone');
  });
});
