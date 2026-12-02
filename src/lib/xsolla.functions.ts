import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { shopPricing } from './shop-pricing';
import { getRequest } from '@tanstack/react-start/server';
import { payStationUrl, xsollaMode, xsollaReturnUrl } from './xsolla';

function requestHost() { try { return new URL(getRequest().url).host; } catch { return null; } }

export const createXsollaCheckout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ productId: z.string().uuid(), recipientUid: z.string().regex(/^\d{5,15}$/), returnUrl: z.string().url().max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const projectId = process.env['XSOLLA_PROJECT_ID'];
    const apiKey = process.env['XSOLLA_API_KEY'];
    const merchantId = process.env['XSOLLA_MERCHANT_ID'];
    if (!projectId || !apiKey || !merchantId || !/^\d+$/.test(projectId) || !/^\d+$/.test(merchantId)) return { error: 'Plata nu este configurată încă.' as const };
    const mode = xsollaMode(process.env['XSOLLA_MODE']);
    const sandbox = mode === 'sandbox';
    const ret = xsollaReturnUrl(data.returnUrl, requestHost());
    if (!ret) return { error: 'Adresă invalidă.' as const };
    const { data: p, error: productError } = await context.supabase.from('shop_products').select('id,name,image_path,region,diamonds,price_usd,active').eq('id', data.productId).maybeSingle();
    if (productError) throw new Error('Pachetele nu pot fi verificate momentan.');
    if (!p?.active || p.price_usd == null) return { error: 'Pachet indisponibil.' as const };
    const { count, error: historyError } = await context.supabase.from('xsolla_orders').select('id', { count: 'exact', head: true }).eq('status', 'paid').eq('sandbox', false);
    if (historyError) throw new Error('Istoricul plăților nu poate fi verificat momentan.');
    const amount = shopPricing(p.diamonds, Number(p.price_usd), (count ?? 0) > 0).price;
    if (amount == null) return { error: 'Pachet indisponibil.' as const };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: order, error } = await db.from('xsolla_orders').insert({ user_id: context.userId, product_id: p.id, product_name: p.name, product_image_path: p.image_path, recipient_region: p.region, diamonds: p.diamonds, recipient_uid: data.recipientUid, amount, sandbox }).select('id').single();
    if (error || !order) return { error: 'Comanda nu a putut fi creată.' as const };
    const res = await fetch(`https://api.xsolla.com/merchant/v2/merchants/${merchantId}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${btoa(`${merchantId}:${apiKey}`)}` },
      body: JSON.stringify({
        user: { id: { value: context.userId } },
        purchase: { checkout: { currency: 'USD', amount }, description: { value: `${p.diamonds} diamante Free Fire` } },
        settings: { project_id: Number(projectId), currency: 'USD', language: 'ro', return_url: `${ret}?order=${order.id}`, ...(sandbox ? { mode: 'sandbox' } : {}) },
        custom_parameters: { exg_order_id: order.id },
      }),
    });
    if (!res.ok) {
      console.error('xsolla token failed', res.status, (await res.text()).slice(0, 300));
      await db.from('xsolla_orders').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', order.id);
      return { error: 'Plata nu este disponibilă acum.' as const };
    }
    const json = (await res.json()) as { token?: string; order_id?: number };
    if (!json.token) return { error: 'Plata nu este disponibilă acum.' as const };
    if (json.order_id) await db.from('xsolla_orders').update({ xsolla_order_id: json.order_id }).eq('id', order.id);
    return { url: payStationUrl(json.token, mode), orderId: order.id, sandbox };
  });
