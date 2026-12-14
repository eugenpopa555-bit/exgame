import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { validCubeChances } from './ticket-cube';

export type TicketCubeAdminState = {
  enabled: boolean; two: number; three: number; four: number; five: number; rateTickets: number; rateDiamonds: number;
  today: { openings: number; tickets: number; exchanged: number; diamonds: number };
};

const chisinauToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(new Date());

async function readState(): Promise<TicketCubeAdminState> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const day = chisinauToday();
  const [settings, spins, exchanges] = await Promise.all([
    db.from('ticket_cube_settings').select('enabled, pct_two, pct_three, pct_four, pct_five, exchange_tickets, exchange_diamonds').eq('id', 1).single(),
    db.from('ticket_cube_spins').select('tickets').eq('day', day).limit(20000),
    db.from('ticket_exchanges').select('tickets, diamonds').gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString()).limit(20000),
  ]);
  if (settings.error || spins.error || exchanges.error) throw new Error('Cube settings could not be read');
  const s = settings.data;
  return {
    enabled: s.enabled, two: Number(s.pct_two), three: Number(s.pct_three), four: Number(s.pct_four), five: Number(s.pct_five), rateTickets: s.exchange_tickets, rateDiamonds: s.exchange_diamonds,
    today: {
      openings: (spins.data ?? []).length, tickets: (spins.data ?? []).reduce((sum, row) => sum + row.tickets, 0),
      exchanged: (exchanges.data ?? []).reduce((sum, row) => sum + row.tickets, 0), diamonds: (exchanges.data ?? []).reduce((sum, row) => sum + row.diamonds, 0),
    },
  };
}

/** Only a verified superadmin reads the cube chances and today's totals. */
export const adminTicketCube = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TicketCubeAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    return readState();
  });

/** Only a verified superadmin changes the chances; together they can never exceed 100%. */
export const adminSaveTicketCube = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ enabled: z.boolean(), two: z.number().min(0).max(100), three: z.number().min(0).max(100), four: z.number().min(0).max(100), five: z.number().min(0).max(100) }).refine(validCubeChances).parse(value))
  .handler(async ({ data, context }): Promise<TicketCubeAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('ticket_cube_settings').update({ enabled: data.enabled, pct_two: data.two, pct_three: data.three, pct_four: data.four, pct_five: data.five, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) throw new Error('Cube settings could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'ticket_cube_settings', target: null, details: data });
    return readState();
  });
