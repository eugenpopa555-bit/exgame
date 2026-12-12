import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ update: vi.fn(), finish: vi.fn(), refresh: vi.fn(), error: vi.fn(), success: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/exg.functions', () => ({ finishTempPassword: mocks.finish }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { updateUser: mocks.update, refreshSession: mocks.refresh } } }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ userId: 'player', session: { user: { app_metadata: { temp_password: true } } }, signOut: vi.fn() }) }));
vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, success: mocks.success } }));
import { TempPasswordGate } from '@/components/exg/TempPasswordGate';

beforeEach(() => { mocks.update.mockResolvedValue({ error: null }); mocks.finish.mockResolvedValue({ ok: true }); mocks.refresh.mockResolvedValue({ error: null }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function form() {
  render(<TempPasswordGate><p>Aplicația deschisă</p></TempPasswordGate>);
  fireEvent.change(screen.getByLabelText('Parolă nouă'), { target: { value: 'Noua-Sigura-123!' } });
  fireEvent.change(screen.getByLabelText('Repetă parola'), { target: { value: 'Noua-Sigura-123!' } });
}
it('requires the temporary password and sends it with the new one before opening the app', async () => {
  form();
  expect(screen.getByRole('button', { name: 'Salvează parola' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Parola temporară'), { target: { value: 'ABCD2345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvează parola' }));
  await screen.findByText('Aplicația deschisă');
  expect(mocks.update).toHaveBeenCalledWith({ password: 'Noua-Sigura-123!', current_password: 'ABCD2345' });
  expect(mocks.finish).toHaveBeenCalledTimes(1);
});
it('keeps the gate closed and explains a wrong temporary password', async () => {
  mocks.update.mockResolvedValue({ error: { code: 'invalid_credentials', message: 'Invalid login credentials' } });
  form();
  fireEvent.change(screen.getByLabelText('Parola temporară'), { target: { value: 'wrong' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvează parola' }));
  await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Introdu corect parola temporară cu care ai intrat.'));
  expect(mocks.finish).not.toHaveBeenCalled();
  expect(screen.queryByText('Aplicația deschisă')).not.toBeInTheDocument();
});
it('explains weak new passwords without clearing the temporary-password mark', async () => {
  mocks.update.mockResolvedValue({ error: { code: 'weak_password', message: 'Password is known to be weak' } });
  form();
  fireEvent.change(screen.getByLabelText('Parola temporară'), { target: { value: 'ABCD2345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvează parola' }));
  await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Parola nouă este prea ușor de ghicit. Alege una mai sigură.'));
  expect(mocks.finish).not.toHaveBeenCalled();
});