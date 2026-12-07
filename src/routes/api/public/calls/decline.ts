import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { callSignature } from '@/lib/phone-delivery';

const input = z.object({ call: z.string().uuid(), user: z.string().uuid(), sig: z.string().regex(/^[a-f\d]{64}$/) });

// Native "Decline" button: only a server-signed call/recipient pair can decline, and only while ringing.
export const Route = createFileRoute('/api/public/calls/decline')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: 'Invalid' }, { status: 400 });
    const { call, user, sig } = parsed.data;
    const expected = await callSignature(call, user);
    let diff = expected.length ^ sig.length;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
    if (diff !== 0) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.rpc('voice_native_decline', { _call: call, _user: user });
    if (error) return Response.json({ error: 'Unavailable' }, { status: 503 });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } } },
});
