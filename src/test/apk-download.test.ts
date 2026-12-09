import { describe, expect, it } from 'vitest';
import { looksLikeApk } from '@/lib/apk-info';
import { chromeIntentUrl, inAppBrowser } from '@/lib/in-app-browser';

describe('APK chosen from a phone', () => {
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  it('is accepted by its content, whatever the phone named it', () => {
    expect(looksLikeApk(zip, 80_000_000)).toBe(true);
  });
  it('refuses other files and oversized ones', () => {
    expect(looksLikeApk(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 80_000_000)).toBe(false);
    expect(looksLikeApk(zip, 500)).toBe(false);
    expect(looksLikeApk(zip, 400 * 1024 * 1024)).toBe(false);
  });
});

describe('download page inside another app', () => {
  it('recognises Instagram and TikTok browsers, not Chrome', () => {
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36 Instagram 310.0')).toBe('Instagram');
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 13) Chrome/119 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview')).toBe('TikTok');
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36')).toBeNull();
  });
  it('builds a Chrome link for the same page', () => {
    expect(chromeIntentUrl('https://exgame.app/descarca')).toBe('intent://exgame.app/descarca#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fexgame.app%2Fdescarca;end');
  });
});
