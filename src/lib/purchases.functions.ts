import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { purchaseFilters, safeReceipt } from './purchases';

export const listPurchases = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => purchaseFilters.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    if (data.admin) {
      const role = await db.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
      if (role.error || !role.data) throw new Error('Forbidden');
    }
    let q = db.from('xsolla_orders').select('*', { count: 'exact' }).eq('sandbox', data.mode === 'sandbox');
    if (!data.admin) q = q.eq('user_id', context.userId);
    if (data.status) q = q.eq('status', data.status);
    if (data.delivery) q = q.eq('delivery_status', data.delivery);
    if (data.from) q = q.gte('created_at', `${data.from}T00:00:00Z`);
    if (data.until) q = q.lte('created_at', `${data.until}T23:59:59.999Z`);
    const search = data.search.trim().replace(/[^\p{L}\p{N} _-]/gu, '');
    if (search && data.admin) {
      const people = await db.from('profiles').select('id').or(`ff_nickname.ilike.%${search}%,ff_uid.ilike.%${search}%`).limit(200);
      if (people.error) throw new Error('Purchase search unavailable');
      const parts = [`recipient_uid.ilike.%${search}%`];
      if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(search)) parts.push(`id.eq.${search}`, `user_id.eq.${search}`);
      if (/^\d+$/.test(search)) parts.push(`xsolla_transaction_id.eq.${search}`, `xsolla_order_id.eq.${search}`);
      if (people.data?.length) parts.push(`user_id.in.(${people.data.map(p => p.id).join(',')})`);
      q = q.or(parts.join(','));
    }
    const result = await q.order('created_at', { ascending: false }).order('id', { ascending: false }).range(data.page * 30, data.page * 30 + 29);
    if (result.error) throw new Error('Purchase history unavailable');
    const orders = result.data ?? [];
    // Only sign image paths from orders the caller has just been authorized to read.
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const rows = await Promise.all(orders.map(async order => {
      const image = order.product_image_path ? await supabaseAdmin.storage.from('site-media').createSignedUrl(order.product_image_path, 3600) : null;
      return { ...order, imageUrl: image?.data?.signedUrl ?? null, receipt_url: safeReceipt(order.receipt_url) };
    }));
    return { rows, count: result.count ?? 0 };
  });