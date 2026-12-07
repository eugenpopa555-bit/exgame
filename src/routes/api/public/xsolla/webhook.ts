import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { deliveryFor } from '@/lib/xsolla';

const err = (code: string, status = 400) => Response.json({ error: { code, message: code } }, { status });
const payload = z.object({
  notification_type: z.string(),
  user: z.object({ id: z.string() }).passthrough().optional(),
  transaction: z.object({ id: z.number(), dry_run: z.union([z.number(), z.boolean()]).optional() }).passthrough().optional(),
  custom_parameters: z.object({ exg_order_id: z.string().uuid() }).passthrough().optional(),
}).passthrough();

export const Route = createFileRoute('/api/public/xsolla/webhook')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const secret = process.env['XSOLLA_WEBHOOK_SECRET'];
    if (!secret) return err('INVALID_SIGNATURE', 503);
    const body = await request.text();
    if (body.length > 64000) return err('INVALID_PARAMETER', 413);
    const { createHash, timingSafeEqual } = await import('node:crypto');
    const expected = `Signature ${createHash('sha1').update(body + secret).digest('hex')}`;
    const got = request.headers.get('authorization') ?? '';
    if (got.length !== expected.length || !timingSafeEqual(Buffer.from(got), Buffer.from(expected))) return err('INVALID_SIGNATURE', 401);
    let parsed;
    try { parsed = payload.safeParse(JSON.parse(body)); } catch { return err('INVALID_PARAMETER'); }
    if (!parsed.success) return err('INVALID_PARAMETER');
    const n = parsed.data;
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    if (n.notification_type === 'user_validation') {
      const { data, error } = await db.from('profiles').select('id').eq('id', n.user?.id ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
      if (error) return err('INTERNAL_ERROR', 500);
      return data ? new Response(null, { status: 204 }) : err('INVALID_USER');
    }
    const orderId = n.custom_parameters?.exg_order_id;
    if (!orderId || !n.transaction) return new Response(null, { status: 204 });
    const { data: order, error: orderError } = await db.from('xsolla_orders').select('id,user_id,sandbox,status').eq('id', orderId).maybeSingle();
    if (orderError) return err('INTERNAL_ERROR', 500);
    if (!order || (n.user && n.user.id !== order.user_id)) return err('INVALID_PARAMETER');
    const dry = n.transaction.dry_run === 1 || n.transaction.dry_run === true;
    if (!order.sandbox && dry) return err('INVALID_PARAMETER'); // test payment must never pay a live order
    const now = new Date().toISOString();
    if (n.notification_type === 'payment' || n.notification_type === 'order_paid') {
      if (order.status === 'created' || order.status === 'failed') {
        const { error } = await db.from('xsolla_orders').update({ status: 'paid', paid_at: now, updated_at: now, xsolla_transaction_id: n.transaction.id, delivery_status: deliveryFor(order.sandbox, dry) }).eq('id', order.id).in('status', ['created', 'failed']);
        if (error) return err('INTERNAL_ERROR', 500);
      }
    } else if (n.notification_type === 'refund' || n.notification_type === 'order_canceled') {
      const { error } = await db.from('xsolla_orders').update({ status: 'refunded', updated_at: now }).eq('id', order.id);
      if (error) return err('INTERNAL_ERROR', 500);
    }
    return new Response(null, { status: 204 });
  } } },
});
