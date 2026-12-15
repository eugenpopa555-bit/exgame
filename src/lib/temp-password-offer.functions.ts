import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { allowAction, callerKey } from './rate-limit.server';

const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '').slice(0, 20);

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

type OfferRpc = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> };
/** The offer functions are service-only; this names them without depending on the generated types. */
async function offerDb() {
  return (await admin()) as unknown as OfferRpc;
}

/**
 * Superadmin-only: offers one player a temporary password on the sign-in screen.
 * Nothing changes on the account until the offer is claimed there.
 */
export const adminOfferTempPassword = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: { uid: string }) => ({ uid: digits(d.uid) }))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    if (data.uid.length < 5) return { ok: false as const, error: 'not_found' as const };
    if (!(await allowAction(`temp-password:${context.userId}`, 10, 3600))) return { ok: false as const, error: 'too_many' as const };
    const db = await admin();
    const { data: rows } = await db.from('profiles').select('id, ff_nickname').eq('ff_uid', data.uid).limit(2);
    const target = rows?.length === 1 ? rows[0] : null;
    if (!target) return { ok: false as const, error: 'not_found' as const };
    const { data: roles } = await db.from('user_roles').select('role').eq('user_id', target.id).eq('role', 'superadmin').limit(1);
    if (roles?.length) return { ok: false as const, error: 'protected' as const };
    const put = await (await offerDb()).rpc('temp_password_offer_put', { _admin: context.userId, _user: target.id, _ff_uid: data.uid });
    if (put.error || !put.data) return { ok: false as const, error: 'failed' as const };
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'temp_password_offer', target: data.uid, details: null });
    return { ok: true as const, uid: data.uid, nickname: target.ff_nickname as string | null, expiresAt: put.data as string };
  });

/** Signed-out sign-in screen: is an administrator's offer waiting for this ID right now? Reveals nothing else. */
export const tempPasswordOffer = createServerFn({ method: 'POST' })
  .validator((d: { uid: string }) => ({ uid: digits(d.uid) }))
  .handler(async ({ data }) => {
    if (data.uid.length < 5) return { open: false };
    if (!(await allowAction(`temp-offer-check:${callerKey()}`, 40, 60))) return { open: false };
    const { data: open, error } = await (await offerDb()).rpc('temp_password_offer_pending', { _ff_uid: data.uid });
    return { open: !error && open === true };
  });

/**
 * Signed-out sign-in screen: uses the administrator's offer once and returns the new temporary password.
 * The account is marked so the app asks for an own password right after entering.
 */
export const claimTempPassword = createServerFn({ method: 'POST' })
  .validator((d: { uid: string }) => ({ uid: digits(d.uid) }))
  .handler(async ({ data }) => {
    if (data.uid.length < 5) return { ok: false as const, error: 'gone' as const };
    if (!(await allowAction(`temp-offer-claim:${callerKey()}`, 6, 600))) return { ok: false as const, error: 'too_many' as const };
    const db = await admin();
    const claim = await (await offerDb()).rpc('temp_password_offer_claim', { _ff_uid: data.uid });
    if (claim.error) return { ok: false as const, error: 'failed' as const };
    const userId = claim.data as string | null;
    if (!userId) return { ok: false as const, error: 'gone' as const };
    const current = await db.auth.admin.getUserById(userId);
    if (current.error || !current.data.user) return { ok: false as const, error: 'failed' as const };
    const { temporaryPassword } = await import('./password-recovery');
    const password = temporaryPassword(crypto.getRandomValues(new Uint8Array(8)));
    const { error } = await db.auth.admin.updateUserById(userId, { password, app_metadata: { ...current.data.user.app_metadata, temp_password: true } });
    if (error) return { ok: false as const, error: 'failed' as const };
    return { ok: true as const, password };
  });
