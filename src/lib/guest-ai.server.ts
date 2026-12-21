import { streamResponse, GatewayError } from '@lovable.dev/ai-gateway';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { CHAT_MODEL, INSTRUCTIONS, errorCode } from './ex-ai.server';
import { splitIdeas, type AiErrorCode, type AiStreamEvent } from './ex-ai';
import { GUEST_MSG_DAILY, GUEST_MSG_PER_VISITOR, guestLinkOpen, type GuestChatInput } from './guest-translate';

const DAY = 86400;
const LANG = { ro: 'română', ru: 'rusă', en: 'engleză' } as const;

/** The visitor's network address as an opaque key; raw addresses are never stored. */
async function visitorKey(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`guest-ai:${ip}`));
  return [...new Uint8Array(digest)].slice(0, 16).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Answers one written message for a visitor who opened EX AI through the account-free link.
 * Nothing is read from or written to anybody's account: the conversation stays on the visitor's
 * phone and arrives with the request, no picture is drawn and no file is accepted. The secret
 * key, the credit pause and two daily caps decide whether the owner's credits are spent.
 */
export async function guestChatStream(input: GuestChatInput, request: Request): Promise<Response> {
  const headers = { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' };
  const fail = (code: AiErrorCode) => new Response(`${JSON.stringify({ t: 'error', code } satisfies AiStreamEvent)}\n`, { headers });
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: row } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
  if (!guestLinkOpen(row, input.key)) return new Response('Forbidden', { status: 403 });
  if (await aiCreditsPaused()) return fail('credits');
  if (!(await allowAction(`ai-guest-msg:${await visitorKey(request)}`, GUEST_MSG_PER_VISITOR, DAY))) return fail('limit');
  if (!(await allowAction('ai-guest-msg:all', GUEST_MSG_DAILY, DAY))) return fail('limit');

  const modelInput = [...input.history.map((turn) => ({ role: turn.role, content: turn.text })), { role: 'user' as const, content: input.text }];
  const encoder = new TextEncoder();
  let stopped = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AiStreamEvent) => { if (!stopped) { try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { stopped = true; } } };
      const ping = setInterval(() => send({ t: 'ping' }), 10000);
      let raw = '', sent = 0;
      let failure: AiErrorCode | null = null;
      try {
        const events = await streamResponse({
          model: CHAT_MODEL,
          instructions: `${INSTRUCTIONS}
Vizitator fără cont: vorbești cu cineva care a deschis EX AI printr-un link, fără cont în aplicație. Regula aceasta este mai puternică decât cele de mai sus: aici nu poți crea sau modifica imagini și nu ai funcția generate_image, iar vizitatorul nu poate trimite poze sau fișiere. Dacă cere așa ceva, spune pe scurt că acestea sunt în aplicația EX GAME, cu cont. Nu îi cunoști numele. Limba paginii lui: ${LANG[input.lang]}; răspunde în limba în care scrie.`,
          input: modelInput,
          tools: [{ type: 'web_search', search_context_size: 'medium' }],
          reasoning: { effort: 'low' },
        });
        for await (const event of events) {
          if (stopped) break;
          if (event.type === 'response.output_text.delta') { raw += event.delta; const shown = splitIdeas(raw).body; if (shown.length > sent) { send({ t: 'delta', text: shown.slice(sent) }); sent = shown.length; } }
          else if (event.type === 'response.refusal.delta') failure = 'refused';
          else if (event.type === 'response.web_search_call.in_progress' || event.type === 'response.web_search_call.searching') send({ t: 'searching' });
        }
      } catch (error) {
        failure = errorCode(error);
        if (error instanceof GatewayError) console.error('EX AI link chat failed', error.code, error.httpStatus);
        else console.error('EX AI link chat failed', error instanceof Error ? error.message : 'unknown');
      }
      clearInterval(ping);
      const split = splitIdeas(raw);
      const body = split.body.trim().slice(0, 24000);
      if (body) {
        send({ t: 'done', id: crypto.randomUUID(), body });
        if (!failure && split.ideas.length) send({ t: 'ideas', items: split.ideas });
      } else send({ t: 'error', code: failure ?? 'failed' });
      try { controller.close(); } catch { /* The reader already left. */ }
    },
    cancel() { stopped = true; },
  });
  return new Response(stream, { headers });
}
