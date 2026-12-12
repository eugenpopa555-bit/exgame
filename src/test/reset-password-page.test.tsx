import { fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ session: vi.fn(), update: vi.fn(), navigate: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options, useNavigate: () => mocks.navigate }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: mocks.session, updateUser: mocks.update } } }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro', t: (key: string) => key }) }));
vi.mock('@/components/exg/AppFrame', () => ({ PageHeader: () => null }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
import { Route } from '@/routes/reset-password';
const Reset = (Route as unknown as { component: ComponentType }).component;
beforeEach(() => { mocks.session.mockResolvedValue({ data: { session: { user: { id: 'player' } } }, error: null }); mocks.update.mockResolvedValue({ error: null }); });
afterEach(() => { cleanup(); window.location.hash = ''; vi.clearAllMocks(); });
it('does not let a normal signed-in session submit a recovery password', () => {
  render(<Reset />);
  expect(screen.getByRole('button', { name: 'savePassword' })).toBeDisabled();
  expect(mocks.session).not.toHaveBeenCalled();
});
it('accepts a recovery session and omits current_password', async () => {
  window.location.hash = '#type=recovery';
  render(<Reset />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'savePassword' })).toBeEnabled());
  fireEvent.change(screen.getByPlaceholderText('newPassword'), { target: { value: 'Noua-Sigura-123!' } });
  fireEvent.submit(screen.getByRole('button', { name: 'savePassword' }).closest('form')!);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: '/profil' }));
  expect(mocks.update).toHaveBeenCalledWith({ password: 'Noua-Sigura-123!' });
});
it('keeps an expired recovery link disabled', async () => {
  window.location.hash = '#type=recovery';
  mocks.session.mockResolvedValue({ data: { session: null }, error: null });
  render(<Reset />);
  await waitFor(() => expect(mocks.session).toHaveBeenCalled());
  expect(screen.getByRole('button', { name: 'savePassword' })).toBeDisabled();
  expect(mocks.update).not.toHaveBeenCalled();
});