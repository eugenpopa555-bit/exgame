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

  it('asks builds older than 1.5 (code 6) to reinstall, and no one else', () => {
    expect(needsReinstall(4)).toBe(true);
    expect(needsReinstall(1)).toBe(true);
    expect(needsReinstall(5)).toBe(true);
    expect(needsReinstall(6)).toBe(false);
    expect(needsReinstall(Number.NaN)).toBe(false);
  });
});

describe('installer published from Admin', () => {
  it('offers the newest build, whichever place published it', async () => {
    const { newestFeed } = await import('@/lib/app-update');
    const github = { versionCode: 7, versionName: '1.6', changes: [], apkUrl: 'https://example.com/a.apk' };
    const uploaded = { versionCode: 9, versionName: '1.8', changes: [], apkUrl: 'https://exgame.app/Exgame.apk' };
    expect(newestFeed([github, uploaded])).toBe(uploaded);
    expect(newestFeed([uploaded, github])).toBe(uploaded);
    expect(newestFeed([null, github])).toBe(github);
    expect(newestFeed([null, null])).toBeNull();
  });
  it('accepts only a readable version with a positive whole build number', async () => {
    const { validRelease, APK_PATH } = await import('@/lib/apk-info');
    expect(validRelease('1.8', 9)).toBe(true);
    expect(validRelease('', 9)).toBe(false);
    expect(validRelease('1.8', 0)).toBe(false);
    expect(validRelease('1.8', 1.5)).toBe(false);
    expect(validRelease('<b>', 3)).toBe(false);
    expect(APK_PATH.test('android/0b0e7c1a-1111-4222-8333-444455556666.apk')).toBe(true);
    expect(APK_PATH.test('android/../avatars/x.apk')).toBe(false);
  });
});

describe('required update inside the installed app', () => {
  const feed = { versionCode: 9, versionName: '1.8', changes: [], apkUrl: 'https://exgame.app/Exgame.apk' };
  it('keeps an older installed build out until the new version is installed', async () => {
    const { updateStatus } = await import('@/lib/app-update');
    expect(updateStatus(true, 7, feed).required).toBe(true);
    expect(updateStatus(true, 5, null).required).toBe(true);
  });
  it('lets the current build, browsers and unknown builds in', async () => {
    const { updateStatus } = await import('@/lib/app-update');
    expect(updateStatus(true, 9, feed).required).toBe(false);
    expect(updateStatus(true, 10, feed).required).toBe(false);
    expect(updateStatus(true, 7, null).required).toBe(false);
    expect(updateStatus(true, null, feed).required).toBe(false);
    expect(updateStatus(false, 7, feed).required).toBe(false);
    expect(updateStatus(false, null, feed).feed).toBe(feed);
  });
});
