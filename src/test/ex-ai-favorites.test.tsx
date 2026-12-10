import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { AiVideoFavorite } from '@/components/exai/AiVideoFavorite';
import { aiVideoTracks } from '@/lib/ex-ai';

const mocks = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn() }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'player' }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/music.functions', () => ({ listMusicFavorites: mocks.list, saveMusicFavorite: mocks.save }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => vi.resetAllMocks());
const track = { videoId: 'abcdefghijk', title: 'Artist — Song', channelTitle: '' };

it('preserves the song link title and deduplicates the video without inventing an artist', () => {
  expect(aiVideoTracks('[Artist — Song](https://youtu.be/abcdefghijk) [YouTube](https://youtube.com/watch?v=abcdefghijk)')).toEqual([track]);
  expect(aiVideoTracks('https://youtu.be/abcdefghijk')).toEqual([{ ...track, title: 'abcdefghijk' }]);
  expect(aiVideoTracks('[Fake](https://evil.example/watch?v=abcdefghijk)')).toEqual([]);
});

it('saves and removes the recommended song through the existing music favorites', async () => {
  let saved = false;
  mocks.list.mockImplementation(async () => saved ? [track] : []);
  mocks.save.mockImplementation(async ({ data }: { data: { favorite: boolean } }) => { saved = data.favorite; return { saved }; });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><AiVideoFavorite track={track} ru={false} /></QueryClientProvider>);
  const add = screen.getByRole('button', { name: 'Salvează în Favorite: Artist — Song' });
  await waitFor(() => expect(add.hasAttribute('disabled')).toBe(false));
  fireEvent.click(add);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Scoate din Favorite: Artist — Song' }).getAttribute('aria-pressed')).toBe('true'));
  expect(mocks.save).toHaveBeenCalledWith({ data: { track, favorite: true } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Scoate din Favorite: Artist — Song' }).hasAttribute('disabled')).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Scoate din Favorite: Artist — Song' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Salvează în Favorite: Artist — Song' }).getAttribute('aria-pressed')).toBe('false'));
  expect(mocks.save).toHaveBeenLastCalledWith({ data: { track, favorite: false } });
});

it('keeps a failed save unliked, instead of claiming the song reached favorites', async () => {
  mocks.list.mockResolvedValue([]);
  mocks.save.mockRejectedValue(new Error('offline'));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><AiVideoFavorite track={track} ru /></QueryClientProvider>);
  const button = screen.getByRole('button', { name: 'Сохранить в избранное: Artist — Song' });
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  expect(button.getAttribute('aria-pressed')).toBe('false');
});