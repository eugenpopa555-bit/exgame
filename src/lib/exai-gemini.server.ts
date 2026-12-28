/** Direct owner-key Gemini text chat. Never falls back to the AI Gateway or another provider. */
import { INSTRUCTIONS } from './ex-ai.server';
import { splitIdeas, type AiErrorCode, type AiStreamEvent } from './ex-ai';
import { STREAM_HEADERS, type AnswerOptions, type AnswerPart } from './guest-ai.server';
export const GEMINI_CHAT_MODEL = 'gemini-3.5-flash-lite';
type Part = { text: string } | { inlineData: { mimeType: string; data: string } };
export function geminiParts(content: string | AnswerPart[]): Part[] {
  if (typeof content === 'string') return [{ text: content }];
  return content.map((part) => {
    if (part.type === 'input_text') return { text: part.text };
    const data = part.type === 'input_image' ? part.image_url : part.file_data;
    const hit = /^data:(image\/(?:jpeg|png|webp|gif)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!hit?.[1] || !hit[2]) throw new Error('Gemini requires verified inline media');
    return { inlineData: { mimeType: hit[1], data: hit[2] } };
  });
}
export function geminiFailure(status: number): AiErrorCode { return status === 429 ? 'limit' : status === 403 ? 'refused' : 'failed'; }
export async function* geminiSse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader(); const decoder = new TextDecoder(); let buffer = '';
  try {
    for (;;) { const { value, done } = await reader.read(); buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (buffer.length > 512_000) throw new Error('Oversized Gemini event');
      const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
      for (const line of lines) if (line.startsWith('data:')) { const text = line.slice(5).trim(); if (text && text !== '[DONE]') yield JSON.parse(text) as GeminiFrame; }
      if (done) { if (buffer.startsWith('data:')) yield JSON.parse(buffer.slice(5).trim()) as GeminiFrame; break; }
    }
  } finally { reader.releaseLock(); }
}
type GeminiFrame = { error?: unknown; promptFeedback?: { blockReason?: string }; candidates?: { finishReason?: string; groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] }; content?: { parts?: { text?: string; thought?: boolean; functionCall?: { name?: string; args?: { prompt?: string; edit_existing?: boolean; shape?: string } } }[] } }[] };
export function geminiAnswerStream(options: AnswerOptions): Response {
  const encoder = new TextEncoder();
  let stopped = false;
  return new Response(new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AiStreamEvent) => { if (!stopped) try { controller.enqueue(encoder.encode(JSON.stringify(event) + '\n')); } catch { stopped = true; } };
      let shown = 0;
      let text = '', failure: AiErrorCode | null = null, completed = false;
      const made = [] as import('./ex-ai').AiAttachment[];
      let tail = '', filtered = false;
      let call: { prompt?: string; edit_existing?: boolean; shape?: string } | undefined;
      let media: import('./exai-clip.server').ClipMedia | null = null;
      const sources = new Map<string, string>();
      const heartbeat = setInterval(() => send({ t: 'ping' }), 10000);
      if (options.first) send(options.first);
      try {
        const key = process.env['GOOGLE_API_KEY'];
        if (!key) throw new Error('Gemini is not configured');
        let context = '';
        if (options.prepare) { const result = await options.prepare(send); if (result) { context = result.context; tail = result.tail; } }
        if (options.media) { try { media = await options.media(send); } catch { console.error('EX AI clip preparation failed'); } }
        const contents = options.input.map((item) => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: geminiParts(item.content) as unknown[] }));
        if (media?.parts.length) contents.at(-1)?.parts.unshift(...media.parts);
        const drawTool = options.draw ? [{ functionDeclarations: [{ name: 'generate_image', description: 'Create or edit an image only when explicitly requested.', parameters: { type: 'OBJECT', properties: { prompt: { type: 'STRING' }, edit_existing: { type: 'BOOLEAN' }, shape: { type: 'STRING', enum: ['square', 'wide', 'tall'] } }, required: ['prompt'] } }] }] : null;
        // A watched clip may be checked against the web; Gemini does not mix that with the picture tool in one request.
        const ask = (ground: boolean) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_CHAT_MODEL}:streamGenerateContent?alt=sse`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents, systemInstruction: { parts: [{ text: `${INSTRUCTIONS}\n${options.note}${media?.note ?? ''}\n${context}` }] }, ...(ground ? { tools: [{ google_search: {} }] } : drawTool && !media?.parts.length ? { tools: drawTool } : {}) }) });
        let response = await ask(Boolean(media?.ground));
        // Nothing was generated on a refused request, so asking once more without the web check bills nothing twice.
        if (!response.ok && media?.ground) { console.error('EX AI Gemini web check refused', response.status); response = await ask(false); }
        if (!response.ok && media?.parts.length && [400, 403, 404].includes(response.status)) { console.error('EX AI Gemini clip refused', response.status); text = media.failText; completed = true; }
        else if (!response.ok || !response.body) { failure = geminiFailure(response.status); console.error('EX AI Gemini HTTP', response.status); }
        else for await (const frame of geminiSse(response.body)) {
          if (frame.error) { failure = 'failed'; break; }
          if (frame.promptFeedback?.blockReason) { failure = 'refused'; break; }
          const candidate = frame.candidates?.[0];
          for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) if (chunk.web?.uri?.startsWith('https://') && sources.size < 4) sources.set(chunk.web.uri, (chunk.web.title ?? '').replace(/[\[\]\n]/g, ' ').trim().slice(0, 80) || 'Sursă');
          if (candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason)) { failure = 'refused'; filtered = true; text = ''; break; }
          for (const part of candidate?.content?.parts ?? []) {
            if (part.text && !part.thought) { text += part.text; const visible = splitIdeas(text).body; if (visible.length > shown) { send({ t: 'delta', text: visible.slice(shown) }); shown = visible.length; } }
            if (part.functionCall?.name === 'generate_image') call = part.functionCall.args;
          }
          if (candidate?.finishReason === 'STOP') completed = true;
          if (candidate?.finishReason === 'MAX_TOKENS') { completed = true; failure = 'failed'; }
        }
        if (!failure && !completed) failure = 'failed';
        if (!failure && call?.prompt && options.draw) {
          send({ t: 'drawing' });
          const result = await options.draw({ prompt: call.prompt.slice(0, 4000), edit_existing: call.edit_existing === true, shape: call.shape === 'wide' || call.shape === 'tall' ? call.shape : 'square' });
          if (typeof result === 'string') failure = result; else { made.push(result); send({ t: 'image', attachment: result }); }
        }
      } catch { failure = 'failed'; console.error('EX AI direct Gemini request failed'); }
      if (media) await media.done();
      if (sources.size && !tail) tail = [...sources].map(([uri, title]) => `🌐 [${title}](${uri})`).join('\n');
      clearInterval(heartbeat);
      if (failure && (filtered || !completed || (!text.trim() && !made.length))) { send({ t: 'error', code: failure }); try { controller.close(); } catch { /* reader left */ } return; }
      const split = splitIdeas(text); let body = split.body.trim();
      if (failure && options.failText && (failure === 'image_limit' || !made.length)) body = `${body}\n\n${options.failText(failure)}`.trim();
      if (tail && !failure && body && !body.includes('🌐')) body = `${body}\n\n${tail}`;
      body = body.slice(0, 24000);
      if (body || made.length) {
        let id: string = crypto.randomUUID();
        if (options.onBody) try { id = await options.onBody(body, made) ?? id; } catch { console.error('Gemini answer save failed'); }
        send({ t: 'done', id, body }); if (split.ideas.length) send({ t: 'ideas', items: split.ideas });
      } else send({ t: 'error', code: 'failed' });
      try { controller.close(); } catch { /* reader left */ }
    },
    cancel() { stopped = true; },
  }), { headers: STREAM_HEADERS });
}
