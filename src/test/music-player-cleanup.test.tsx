import { act, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MusicProvider, MusicVideo, useMusic } from '@/components/exg/MusicPlayer';
import { recommendedMusic } from '@/lib/music';

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'player' }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('@/components/exg/VoiceCalls', () => ({ useVoiceCalls: () => ({ busy: false }) }));
vi.mock('@/components/exg/MusicShare', () => ({ MusicShare: () => null }));
afterEach(() => { delete window.YT; });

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