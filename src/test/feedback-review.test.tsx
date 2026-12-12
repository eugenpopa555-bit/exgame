import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn(), error: vi.fn(), success: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/feedback.functions', () => ({ sendAppReview: mocks.send, sendFeedback: vi.fn(), feedbackStatus: vi.fn() }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'player' }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('@/components/exg/ChatComposer', () => ({ ChatComposer: () => null }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, success: mocks.success } }));
import { ReviewCard } from '@/components/exg/Feedback';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('keeps an unsaved review open instead of saying it reached the administrator', async () => {
  mocks.send.mockResolvedValue({ ok: false });
  const onClose = vi.fn();
  const client = new QueryClient();
  client.setQueryData(['feedback-status', 'player'], { ask: false, rated: false });
  render(<QueryClientProvider client={client}><ReviewCard onClose={onClose} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole('radio', { name: '5 / 5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Trimite recenzia' }));
  await waitFor(() => expect(mocks.error).toHaveBeenCalled());
  expect(onClose).not.toHaveBeenCalled();
  expect(mocks.success).not.toHaveBeenCalled();
  expect(client.getQueryData(['feedback-status', 'player'])).toEqual({ ask: false, rated: false });
});