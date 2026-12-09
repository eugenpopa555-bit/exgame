import { describe, expect, it } from 'vitest';
import { isNewerVersion, needsReinstall, parseUpdateFeed, SITE_FEED_URL } from '@/lib/app-update';

describe('app update feed', () => {
  it('uses only the public Admin release feed', () => {
    expect(SITE_FEED_URL).toBe('/api/public/android-version');
  });

  it('parses a valid feed with a changes list', () => {
    const feed = parseUpdateFeed({
      versionCode: 2,
      versionName: '1.1',
      changes: ['Notificări îmbunătățite', 'Corecturi KW'],
      apkUrl: 'https://exgame.app/Exgame.apk',
    });
    expect(feed).toEqual({
      versionCode: 2,
      versionName: '1.1',
      changes: ['Notificări îmbunătățite', 'Corecturi KW'],
      apkUrl: 'https://exgame.app/Exgame.apk',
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

  it('compares installed build against the Admin feed versionCode', () => {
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

describe('update screen inside the installed app', () => {
  const feed = { versionCode: 9, versionName: '1.8', changes: [], apkUrl: 'https://exgame.app/Exgame.apk' };
  it('offers an older installed build the Admin update and allows Mai târziu', async () => {
    const { updateStatus } = await import('@/lib/app-update');
    expect(updateStatus(true, 7, feed)).toMatchObject({ required: true, canSkip: true, feed });
    expect(updateStatus(true, 5, feed)).toMatchObject({ required: true, canSkip: true });
  });
  it('keeps the legacy reinstall notice mandatory when no Admin release can be read', async () => {
    const { updateStatus } = await import('@/lib/app-update');
    expect(updateStatus(true, 5, null)).toMatchObject({ required: true, canSkip: false });
  });
  it('does not show the screen for current builds, browsers or unknown builds', async () => {
    const { updateStatus } = await import('@/lib/app-update');
    expect(updateStatus(true, 9, feed).required).toBe(false);
    expect(updateStatus(true, 10, feed).required).toBe(false);
    expect(updateStatus(true, 7, null).required).toBe(false);
    expect(updateStatus(true, null, feed).required).toBe(false);
    expect(updateStatus(false, 7, feed).required).toBe(false);
    expect(updateStatus(false, null, feed).feed).toBe(feed);
  });
});
