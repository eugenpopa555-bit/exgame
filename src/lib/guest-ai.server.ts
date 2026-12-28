import { streamResponse, GatewayError } from '@lovable.dev/ai-gateway';
import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { CHAT_MODEL, IMAGE_TOOL, INSTRUCTIONS, errorCode } from './ex-ai.server';
import { splitIdeas, type AiAttachment, type AiErrorCode, type AiStreamEvent } from './ex-ai';
import { GUEST_MSG_DAILY, GUEST_MSG_PER_VISITOR, guestLinkOpen, type GuestChatInput } from './guest-translate';

const DAY = 86400;
const LANG = { ro: 'română', ru: 'rusă', en: 'engleză' } as const;

/** The visitor's network address as an opaque key; raw addresses are never stored. */
async function visitorKey(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`guest-ai:${ip}`));
  return [...new Uint8Array(digest)].slice(0, 16).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const STREAM_HEADERS = { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' };
export type AnswerPart = { type: 'input_text'; text: string } | { type: 'input_image'; image_url: string; detail: 'auto' } | { type: 'input_file'; filename: string; file_data: string };
export type DrawRequest = { prompt: string; edit_existing: boolean; shape: 'square' | 'wide' | 'tall' };
export type AnswerOptions = {
  /** Added after the shared EX AI instructions: who is asking and what is unavailable to them. */
  note: string;
  input: ({ role: 'assistant'; content: string } | { role: 'user'; content: string | AnswerPart[] })[];
  label: string;
  first?: AiStreamEvent;
  /** Given only where pictures are allowed: draws one and stores it for the asker. Without it the answer has no picture tool. */
  draw?: (request: DrawRequest) => Promise<AiAttachment | AiErrorCode>;
  /** The asker's wording for a failure that has to be said inside the answer, such as the picture limit. */
  failText?: (code: AiErrorCode) => string;
  /** Stores the finished answer with the pictures made for it and returns its id. */
  onBody?: (body: string, made: AiAttachment[]) => Promise<string | null>;
  /** Work done before the model is asked, with its progress sent to the reader: facts to answer from and lines to add when the answer names no source. */
  prepare?: (send: (event: AiStreamEvent) => void) => Promise<{ context: string; tail: string } | null>;
  /** Direct Gemini chat only: a clip the model may watch for this answer, with the web check it may use and the cleanup afterwards. */
  media?: (send: (event: AiStreamEvent) => void) => Promise<import('./exai-clip.server').ClipMedia | null>;
};

/** One written answer with internet search; pictures only when the caller supplies `draw`. Nothing from a game account. */
export function answerStream(options: AnswerOptions): Response {
  const headers = STREAM_HEADERS;
  const encoder = new TextEncoder();
  let stopped = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AiStreamEvent) => { if (!stopped) { try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { stopped = true; } } };
      const ping = setInterval(() => send({ t: 'ping' }), 10000);
      let raw = '', sent = 0;
      const made: AiAttachment[] = [];
      const draw = options.draw;
      let failure: AiErrorCode | null = null;
      if (options.first) send(options.first);
      let extra: { context: string; tail: string } | null = null;
      if (options.prepare) { try { extra = await options.prepare(send); } catch { console.error(`${options.label} preparation failed`); } }
      try {
        const events = await streamResponse({
          model: CHAT_MODEL,
          instructions: `${INSTRUCTIONS}
${options.note}${extra ? `\n${extra.context}` : ''}`,
          input: options.input,
          tools: draw ? [IMAGE_TOOL, { type: 'web_search', search_context_size: 'medium' }] : [{ type: 'web_search', search_context_size: 'medium' }],
          reasoning: { effort: 'low' },
        });
        for await (const event of events) {
          if (stopped) break;
          if (event.type === 'response.output_text.delta') { raw += event.delta; const shown = splitIdeas(raw).body; if (shown.length > sent) { send({ t: 'delta', text: shown.slice(sent) }); sent = shown.length; } }
          else if (event.type === 'response.refusal.delta') failure = 'refused';
          else if (event.type === 'response.web_search_call.in_progress' || event.type === 'response.web_search_call.searching') send({ t: 'searching' });
          else if (event.type === 'response.web_search_call.completed') send({ t: 'stage', stage: 'read' });
          else if (event.type === 'response.output_item.added' && event.item.type === 'message') send({ t: 'stage', stage: 'write' });
          else if (draw && event.type === 'response.output_item.added' && event.item.type === 'function_call') send({ t: 'drawing' });
          else if (draw && event.type === 'response.output_item.done' && event.item.type === 'function_call' && event.item.name === 'generate_image') {
            let args: { prompt?: unknown; caption?: unknown; edit_existing?: unknown; shape?: unknown } = {};
            try { args = JSON.parse(event.item.arguments) as typeof args; } catch { /* Handled below as a failed drawing. */ }
            const prompt = typeof args.prompt === 'string' ? args.prompt.slice(0, 4000) : '';
            const shape = args.shape === 'wide' || args.shape === 'tall' ? args.shape : 'square';
            const result = prompt ? await draw({ prompt, edit_existing: args.edit_existing === true, shape }) : 'failed';
            if (typeof result === 'string') failure = result;
            else {
              made.push(result); send({ t: 'image', attachment: result });
              if (!splitIdeas(raw).body.trim() && typeof args.caption === 'string') { raw = args.caption.slice(0, 600); send({ t: 'delta', text: raw }); sent = raw.length; }
            }
          }
        }
      } catch (error) {
        failure = errorCode(error);
        if (error instanceof GatewayError) console.error(`${options.label} failed`, error.code, error.httpStatus);
        else console.error(`${options.label} failed`, error instanceof Error ? error.message : 'unknown');
      }
      clearInterval(ping);
      const split = splitIdeas(raw);
      let text = split.body;
      if (failure && options.failText) {
        if (!text.trim() && !made.length) text = options.failText(failure);
        else if (failure === 'image_limit' || (!made.length && failure !== 'failed')) text = `${text.trim()}\n\n${options.failText(failure)}`;
      }
      if (extra?.tail && text.trim() && !failure && !text.includes('🌐')) text = `${text.trim()}\n\n${extra.tail}`;
      const body = text.trim().slice(0, 24000);
      if (body || made.length) {
        // The answer is stored even when the reader already left, so a saved conversation stays whole.
        let id: string = crypto.randomUUID();
        if (options.onBody) { try { id = (await options.onBody(body, made)) ?? id; } catch { console.error(`${options.label} could not be saved`); } }
        send({ t: 'done', id, body });
        if (!failure && split.ideas.length) send({ t: 'ideas', items: split.ideas });
      } else send({ t: 'error', code: failure ?? 'failed' });
      try { controller.close(); } catch { /* The reader already left. */ }
    },
    cancel() { stopped = true; },
  });
  return new Response(stream, { headers });
}

/**
 * Answers one written message for a visitor who opened EX AI through the account-free link.
 * Nothing is read from or written to anybody's account: the conversation stays on the visitor's
 * phone and arrives with the request, no picture is drawn and no file is accepted. The secret
 * key, the credit pause and two daily caps decide whether the owner's credits are spent.
 */
export async function guestChatStream(input: GuestChatInput, request: Request): Promise<Response> {
  const headers = STREAM_HEADERS;
  const fail = (code: AiErrorCode) => new Response(`${JSON.stringify({ t: 'error', code } satisfies AiStreamEvent)}\n`, { headers });
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: row } = await db.from('guest_translate_link').select('key, enabled, owner_id').eq('id', 1).maybeSingle();
  if (!guestLinkOpen(row, input.key)) return new Response('Forbidden', { status: 403 });
  if (await aiCreditsPaused()) return fail('credits');
  if (!(await allowAction(`ai-guest-msg:${await visitorKey(request)}`, GUEST_MSG_PER_VISITOR, DAY))) return fail('limit');
  if (!(await allowAction('ai-guest-msg:all', GUEST_MSG_DAILY, DAY))) return fail('limit');

  return answerStream({
    label: 'EX AI link chat',
    input: [...input.history.map((turn) => ({ role: turn.role, content: turn.text })), { role: 'user' as const, content: input.text }],
    note: `Vizitator fără cont: vorbești cu cineva care a deschis EX AI printr-un link, fără cont în aplicație. Regula aceasta este mai puternică decât cele de mai sus: aici nu poți crea sau modifica imagini și nu ai funcția generate_image, iar vizitatorul nu poate trimite poze sau fișiere. Dacă cere așa ceva, spune pe scurt că acestea sunt în aplicația EX GAME, cu cont. Nu îi cunoști numele. Limba paginii lui: ${LANG[input.lang]}; răspunde în limba în care scrie.`,
  });
}
