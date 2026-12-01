import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { checkCloudinary } from './cloudinary.server';

/** Owner-only: what the saved media account key can do, and its consumption when readable. Never returns the key. */
export const adminMediaServiceStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!data) throw new Error('forbidden');
    return checkCloudinary();
  });
