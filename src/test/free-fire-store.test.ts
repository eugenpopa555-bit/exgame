import { describe, expect, it } from 'vitest';
import { FREE_FIRE_APP_STORE, FREE_FIRE_PLAY_STORE, FREE_FIRE_SITE, freeFireStoreUrl } from '@/lib/free-fire-store';

describe('FREE TO PLAY destination by phone', () => {
  it('sends iPhones to the App Store', () => {
    expect(freeFireStoreUrl('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1')).toBe(FREE_FIRE_APP_STORE);
  });
  it('sends iPads that report as Mac to the App Store', () => {
    expect(freeFireStoreUrl('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5)).toBe(FREE_FIRE_APP_STORE);
  });
  it('sends Android phones to Google Play', () => {
    expect(freeFireStoreUrl('Mozilla/5.0 (Linux; Android 14; SM-A546B) Chrome/126 Mobile Safari/537.36')).toBe(FREE_FIRE_PLAY_STORE);
  });
  it('sends computers to the official Garena site', () => {
    expect(freeFireStoreUrl('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36')).toBe(FREE_FIRE_SITE);
    expect(freeFireStoreUrl('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0)).toBe(FREE_FIRE_SITE);
  });
});
