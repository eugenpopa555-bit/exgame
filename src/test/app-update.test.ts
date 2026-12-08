import { describe, expect, it } from 'vitest';
import { isNewerVersion, needsReinstall, parseUpdateFeed, UPDATE_FEED_URL } from '@/lib/app-update';

describe('app update feed', () => {
  it('points at the public releases repository over HTTPS', () => {
    expect(UPDATE_FEED_URL).toBe(
      'https://raw.githubusercontent.com/eugenpopa555-bit/exgame-releases/main/version.json',
    );
  });

  it('parses a valid feed with a changes list', () => {
    const feed = parseUpdateFeed({
      versionCode: 2,
      versionName: '1.1',
      changes: ['Notificări îmbunătățite', 'Corecturi KW'],
      apkUrl: 'https://github.com/eugenpopa555-bit/exgame-releases/releases/download/v1.1/EX-GAMING-v1.1.apk',
    });
    expect(feed).toEqual({
      versionCode: 2,
      versionName: '1.1',
      changes: ['Notificări îmbunătățite', 'Corecturi KW'],
      apkUrl: 'https://github.com/eugenpopa555-bit/exgame-releases/releases/download/v1.1/EX-GAMING-v1.1.apk',
    });
  });

  it('accepts a single change string and filters empty entries', () => {
    expect(parseUpdateFeed({ versionCode: 3, versionName: '1.2', changes: 'Corecturi', apkUrl: 'https://x.test/a.apk' })?.changes).toEqual(['Corecturi']);
    expect(parseUpdateFeed({ versionCode: 3, versionName: '1.2', changes: ['', '  '], apkUrl: 'https://x.test/a.apk' })?.changes).toEqual([]);
  });

  it('rejects malformed feeds', () => {
    expect(parseUpdateFeed(null)).toBeNull();
    expect(parseUpdateFeed({ versionCode: 0, versionName: '1.0', apkUrl: 'https://x.test/a.apk' })).toBeNull();
    expect(parseUpdateFeed({ versionCode: 2, versionName: '', apkUrl: 'https://x.test/a.apk' })).toBeNull();
    expect(parseUpdateFeed({ versionCode: 2, versionName: '1.1', apkUrl: 'http://x.test/a.apk' })).toBeNull();
    expect(parseUpdateFeed({ versionCode: 2, versionName: '1.1', apkUrl: 'not-a-url' })).toBeNull();
  });

  it('compares installed build against the feed versionCode', () => {
    const feed = parseUpdateFeed({ versionCode: 2, versionName: '1.1', apkUrl: 'https://x.test/a.apk' })!;
    expect(isNewerVersion(1, feed)).toBe(true);
    expect(isNewerVersion(2, feed)).toBe(false);
    expect(isNewerVersion(3, feed)).toBe(false);
    expect(isNewerVersion(Number.NaN, feed)).toBe(false);
  });

  it('asks builds older than 1.4 (code 5) to reinstall, and no one else', () => {
    expect(needsReinstall(4)).toBe(true);
    expect(needsReinstall(1)).toBe(true);
    expect(needsReinstall(5)).toBe(false);
    expect(needsReinstall(6)).toBe(false);
    expect(needsReinstall(Number.NaN)).toBe(false);
  });
});
