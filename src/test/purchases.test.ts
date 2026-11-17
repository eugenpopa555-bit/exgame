import { beforeEach, expect, it, vi } from 'vitest';
import { purchaseFilters, safeReceipt } from '@/lib/purchases';
const mock = vi.hoisted(() => ({ rpc: vi.fn(), eq: vi.fn(), or: vi.fn(), order: vi.fn(), range: vi.fn(), sign: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (f: unknown) => f }; return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { storage: { from: () => ({ createSignedUrl: mock.sign }) } } }));
import { listPurchases } from '@/lib/purchases.functions';
const chain = { select: () => chain, eq: mock.eq, or: mock.or, order: mock.order, range: mock.range };
const context = { userId: 'caller', supabase: { from: () => chain, rpc: mock.rpc } };
const call = listPurchases as unknown as (args: unknown) => Promise<unknown>;
beforeEach(() => { vi.clearAllMocks(); mock.eq.mockReturnValue(chain); mock.or.mockReturnValue(chain); mock.order.mockReturnValue(chain); mock.range.mockResolvedValue({ data: [], count: 0 }); });
it('always scopes user history to the authenticated owner, ignoring forged ownership input', async () => {
  await call({ data: purchaseFilters.parse({ userId: 'victim' }), context });
  expect(mock.eq).toHaveBeenCalledWith('user_id', 'caller');
});
it('denies all-transaction access before querying when the caller is not a superadmin', async () => {
  mock.rpc.mockResolvedValue({ data: false });
  await expect(call({ data: purchaseFilters.parse({ admin: true }), context })).rejects.toThrow('Forbidden');
  expect(mock.range).not.toHaveBeenCalled();
});
it('allows verified administrators to query all orders without a caller-only filter', async () => {
  mock.rpc.mockResolvedValue({ data: true });
  await call({ data: purchaseFilters.parse({ admin: true }), context });
  expect(mock.rpc).toHaveBeenCalledWith('has_role', { _user_id: 'caller', _role: 'superadmin' });
  expect(mock.eq).not.toHaveBeenCalledWith('user_id', 'caller');
});
it('separates Test from Live orders', async () => {
  await call({ data: purchaseFilters.parse({ mode: 'sandbox' }), context });
  expect(mock.eq).toHaveBeenCalledWith('sandbox', true);
  mock.eq.mockClear();
  await call({ data: purchaseFilters.parse({ mode: 'live' }), context });
  expect(mock.eq).toHaveBeenCalledWith('sandbox', false);
});
it('sorts latest first with bounded pages', async () => {
  await call({ data: purchaseFilters.parse({ page: 1 }), context });
  expect(mock.order).toHaveBeenCalledWith('created_at', { ascending: false });
  expect(mock.range).toHaveBeenCalledWith(30, 59);
});
it('never exposes unsafe receipt links', () => {
  expect(safeReceipt('javascript:alert(1)')).toBeNull();
  expect(safeReceipt('https://secret:password@example.com')).toBeNull();
  expect(safeReceipt('https://example.com/receipt')).toBe('https://example.com/receipt');
});