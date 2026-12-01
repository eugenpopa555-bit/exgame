import { Inngest } from 'inngest';
import { serve } from 'inngest/edge';
import { generateImage, GatewayError } from '@lovable.dev/ai-gateway';
import { greetingSlot, greetingPrompt, greetingPhotoPath, type GreetingPeriod } from './telegram-greeting-jobs';

export async function generateGreetingPhoto(slot: { date: string; kind: GreetingPeriod }) {
        const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
        const audience = await db.from('telegram_links').select('user_id').limit(1);
        if (audience.error) throw new Error('Greeting audience unavailable');
        if (!audience.data?.length) return { skipped: true };
        const visible = await db.from('game_schedules').select('game').eq('visible', true).limit(1);
        if (visible.error) throw new Error('Greeting visibility unavailable');
        if (!visible.data?.length) return { skipped: true };
        const claim = await db.rpc('claim_telegram_greeting', { _date: slot.date, _kind: slot.kind });
        if (claim.error) throw new Error('Greeting claim unavailable');
        if (!claim.data) return { skipped: true };
        try {
          const result = await generateImage({
            model: 'openai/gpt-image-2.5-sunburst', prompt: greetingPrompt(slot.date, slot.kind),
            n: 1, size: '1024x1024', quality: 'medium', output_format: 'jpeg',
          });
          const encoded = result.data?.[0]?.b64_json;
          if (!encoded) throw new Error('Image output missing');
          const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
          if (bytes.length > 10_000_000 || bytes[0] !== 255 || bytes[1] !== 216) throw new Error('Invalid JPEG output');
          const path = greetingPhotoPath(slot.date, slot.kind);
          const upload = await db.storage.from('site-media').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
          if (upload.error) throw new Error('Greeting upload failed');
          const done = await db.rpc('finish_telegram_greeting', { _date: slot.date, _kind: slot.kind, _path: path });
          if (done.error) throw new Error('Greeting checkpoint failed');
          return { ready: true, date: slot.date, kind: slot.kind };
        } catch (error) {
          const reason = error instanceof GatewayError ? `ai_${error.httpStatus ?? 'error'}_${error.code}` : 'unknown_outcome';
          const stop = await db.rpc('finish_telegram_greeting', { _date: slot.date, _kind: slot.kind, _reason: reason });
          if (stop.error) throw new Error('Greeting pause unavailable');
          console.error('Greeting generation paused', reason);
          return { paused: true, reason };
        }
}

export function greetingWorkflowHandler(signingKey: string, serveHost: string) {
  const client = new Inngest({ id: 'ex-gaming-greetings', isDev: false });
  const workflow = client.createFunction(
    { id: 'daily-greeting-photo', retries: 0, concurrency: { limit: 1 } },
    { cron: '0 * * * *' },
    async ({ event, step }) => {
      const slot = greetingSlot(new Date(event.ts ?? Date.now()));
      if (!slot) return { skipped: true };
      return step.run('generate-and-save-one-photo', () => generateGreetingPhoto(slot));
    },
  );
  return serve({ client, functions: [workflow], signingKey, serveHost, servePath: '/api/public/telegram-greetings', streaming: 'force' });
}