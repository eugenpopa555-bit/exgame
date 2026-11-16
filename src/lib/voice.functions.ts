import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';

export type VoiceCall = { id: string; callerId: string; recipientId: string; peerId: string; nickname: string | null; avatar: string | null; status: 'ringing' | 'accepted' | 'declined' | 'ended' | 'missed'; createdAt: string; acceptedAt: string | null; mediaKind: 'audio' | 'video'; connectedAt: string | null; endedAt: string | null };
const input = z.object({ action: z.enum(['start','poll','accept','decline','end','join','joined']), id: z.string().uuid().optional(), peer: z.string().uuid().optional(), kind: z.enum(['audio','video']).default('audio') });

export const voiceAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: z.input<typeof input>) => input.parse(value))
  .handler(async ({ data, context }) => {
    const appId = process.env['AGORA_APP_ID'];
    const certificate = process.env['AGORA_APP_CERTIFICATE'];
    if (data.action === 'start' || data.action === 'join') {
      if (!appId || !certificate) throw new Error('Agora nu este configurat / Agora не настроен');
      if (!/^[a-f\d]{32}$/i.test(appId) || !/^[a-f\d]{32}$/i.test(certificate)) throw new Error('Verifică datele proiectului Agora / Проверь данные проекта Agora');
    }
    const { data: row, error } = await context.supabase.rpc('voice_session', { _action: data.action, _kind: data.kind, ...(data.id ? { _id: data.id } : {}), ...(data.peer ? { _peer: data.peer } : {}) });
    if (error) throw new Error(error.message === 'Busy' ? 'Jucătorul este deja într-un apel / Игрок уже в звонке' : error.message);
    const call = row as VoiceCall | null;
    if (data.action === 'start' && call) {
      // Reach a sleeping phone at once instead of waiting for the minute job.
      try { const { runPhonePush } = await import('./phone-push.server'); await runPhonePush(); } catch { /* minute job retries */ }
    }
    if (data.action !== 'join' || !call || !appId || !certificate) return { call, access: null };
    // Only the accepted call's participant gets a token, bound to their own account.
    const module = await import('agora-token');
    // Vite's external CommonJS interop exposes Agora's builders on default.
    const { RtcTokenBuilder, RtcRole } = 'default' in module
      ? module.default as typeof import('agora-token')
      : module;
    const channel = `exg_${call.id}`;
    // Unique within this call's channel; never accept a caller-supplied Agora identity.
    const uid = context.userId === call.callerId ? 1 : 2;
    const token = RtcTokenBuilder.buildTokenWithUid(appId, certificate, channel, uid, RtcRole.PUBLISHER, 300, 300);
    if (!token) throw new Error('Agora: acces indisponibil / доступ недоступен');
    const proxy = process.env['AGORA_CLOUD_PROXY'] === 'tcp';
    return { call, access: { appId, channel, uid, token, proxy } };
  });