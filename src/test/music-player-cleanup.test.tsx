import { act, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MusicProvider, MusicVideo, useMusic } from '@/components/exg/MusicPlayer';
import { musicPlayerIsVisible, recommendedMusic } from '@/lib/music';

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'player' }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('@/components/exg/VoiceCalls', () => ({ useVoiceCalls: () => ({ busy: false }) }));
vi.mock('@/components/exg/MusicShare', () => ({ MusicShare: () => null }));
afterEach(() => { delete window.YT; vi.restoreAllMocks(); Reflect.deleteProperty(document, 'elementFromPoint'); });

it('keeps the visible bubble playing beneath its own return control, but not other overlays', () => {
  const host = document.createElement('div');
  const iframe = document.createElement('iframe'); host.append(iframe);
  const open = document.createElement('button');
  const icon = document.createElement('span'); open.append(icon);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ x: 330, y: 700, width: 84, height: 84, top: 700, right: 414, bottom: 784, left: 330, toJSON: () => ({}) });
  // jsdom does not supply browser hit testing.
  const hit = vi.fn();
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: hit });
  hit.mockReturnValue(iframe);
  expect(musicPlayerIsVisible(host, null)).toBe(true);
  hit.mockReturnValue(open);
  expect(musicPlayerIsVisible(host, open)).toBe(true);
  hit.mockReturnValue(icon);
  expect(musicPlayerIsVisible(host, open)).toBe(true);
  hit.mockReturnValue(document.createElement('div'));
  expect(musicPlayerIsVisible(host, open)).toBe(false);
  hit.mockReturnValue(open);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  expect(musicPlayerIsVisible(host, open)).toBe(false);
});

it('leaves music safely even when the YouTube iframe is detached and pause throws', async () => {
  const destroy = vi.fn();
  const pauseVideo = vi.fn(() => { throw new Error('The player iframe is not attached'); });
  window.YT = { Player: class {
    loadVideoById = vi.fn(); playVideo = vi.fn(); pauseVideo = pauseVideo; destroy = destroy;
    getCurrentTime = vi.fn(() => 0); getDuration = vi.fn(() => 0); seekTo = vi.fn();
  } };
  let select: ReturnType<typeof useMusic>['select'] = () => {};
  function Scene() { select = useMusic().select; return <MusicVideo docked onOpen={() => {}} />; }
  const view = render(<MusicProvider><Scene /></MusicProvider>);
  const track = recommendedMusic[0];
  if (!track) throw new Error('Missing test song');
  act(() => select(track));
  await waitFor(() => expect(view.container.querySelector('[aria-label="Închide playerul"]')).not.toBeNull());
  await act(async () => {});
  expect(() => view.unmount()).not.toThrow();
  expect(destroy).toHaveBeenCalledTimes(1);
});