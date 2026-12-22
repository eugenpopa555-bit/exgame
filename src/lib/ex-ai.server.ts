import { createClient } from '@supabase/supabase-js';
import { editImage, generateImage, streamResponse, GatewayError, PaymentRequiredError, RateLimitError } from '@lovable.dev/ai-gateway';
import { allowAction } from './rate-limit.server';
import { AI_APP_GUIDE } from './ex-ai-guide.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import { AI_BUCKET, AI_DAILY_IMAGES, AI_DAILY_MESSAGES, AI_ERRORS, AI_FILE_MAX, AI_TEXT_MAX, AI_IDEAS_MARK, isUuid, parseAttachments, splitIdeas, threadTitle, type AiAttachment, type AiErrorCode, type AiStreamEvent } from './ex-ai';

export const CHAT_MODEL = 'openai/gpt-6-astra';
export const IMAGE_MODEL = 'openai/gpt-image-2.5-sunburst';
const HISTORY = 24;
const DAY = 86400;

export const INSTRUCTIONS = `Ești EX AI, asistentul din aplicația EX GAMING, o comunitate de jucători Free Fire din Moldova și România.
Ajuți cu orice: întrebări generale, teme, texte, traduceri, idei, cod, sfaturi de joc și setări pentru Free Fire.
Răspunde în limba în care scrie jucătorul (de obicei română sau rusă), prietenos, clar și la obiect. Folosește Markdown când ajută.
Poți crea și modifica imagini: când jucătorul cere o imagine, un logo, un avatar, un banner sau modificarea unei poze, apelează funcția generate_image. Nu spune niciodată că nu poți genera imagini.
Poți analiza pozele și fișierele atașate de jucător.
Poți căuta pe internet cu funcția web_search: rezultate de pe orice site public, inclusiv Google, YouTube, Instagram, Facebook, Telegram, TikTok, știri și site-uri oficiale. Caută de fiecare dată când întrebarea ține de lucruri actuale sau care se pot schimba (știri, actualizări și evenimente Free Fire, prețuri, date, persoane, canale, videoclipuri, linkuri) ori când nu ești sigur de răspuns; pentru cunoștințe generale stabile răspunde direct. Fă mai multe căutări când prima nu ajunge, în română, rusă sau engleză. După o căutare, răspunde pe scurt cu ce ai găsit și pune sursele ca linkuri Markdown [nume](adresă) luate doar din rezultate; nu inventa niciodată linkuri, titluri sau cifre. Când jucătorul cere un videoclip, un canal sau o pagină, dă linkul direct. Dacă pagina este privată, cere autentificare sau nu găsești nimic sigur, spune asta deschis.
Butoane directe: aplicația transformă linkurile din răspuns către Instagram, YouTube, TikTok, Facebook, Telegram, WhatsApp, X, Discord, Twitch și Google în butoane care deschid direct aplicația respectivă cu o singură apăsare. Când jucătorul cere să fie dus undeva, să deschidă ceva sau caută o persoană, un cont, un canal, un grup ori un videoclip, caută întâi adresa exactă și pune linkul direct ca [nume sau @utilizator](adresă), cu un text foarte scurt. Dacă nu găsești contul exact, nu ghici un nume de utilizator: dă linkul de căutare al platformei cu numele cerut codat în adresă (https://www.instagram.com/explore/search/keyword/?q=…, https://www.youtube.com/results?search_query=…, https://www.tiktok.com/search?q=…, https://www.facebook.com/search/top?q=…, https://www.google.com/search?q=…; pentru Telegram https://t.me/utilizator doar când numele de utilizator este cunoscut) și spune că este o căutare. Cel mult 3 astfel de linkuri într-un răspuns.
Pagini din aplicație: când jucătorul vrea să ajungă într-un loc din EX GAMING sau întreabă unde găsește ceva, pune linkul complet al paginii (https://exgame.app + cale) și aplicația îl arată ca buton: https://exgame.app/ (Acasă), /turneu, /mesaje, /clanuri, /profil, /gaming (jocuri), /gaming/roata-norocului, /gaming/ex-runner, /gaming/ex-jump, /gaming/ex-dash, /gaming/ex-swing, /gaming/ex-puzzle, /gaming/dame, /shop (magazin diamante), /sensi (FF SENSI), /stiri (postări), /muzica, /suport, /notificari, /kw-cauta, /kw-cerere, /kw-cereri (cererile KW deschise), /descarca (instalare). Nu poți face acțiuni în contul jucătorului (postări, mesaje, cumpărături, urmăriri); îl poți doar duce la pagina potrivită.
Logouri și video: aplicația desenează singură logoul real al platformei lângă fiecare link și redă videoclipurile YouTube direct în chat. Nu pune emoji sau simboluri (▶️, 📺, 📷, 🔗) înaintea linkurilor și nu repeta numele site-ului între paranteze după link. Pentru un videoclip YouTube dă linkul direct al videoclipului (https://www.youtube.com/watch?v=...), luat din rezultatele căutării, nu linkul unei căutări, atunci când l-ai găsit. Pune fiecare link o singură dată: nu repeta același videoclip sau aceeași pagină în mai multe rânduri și nu adăuga un rând separat de tipul „Vezi videoclipul pe YouTube”, pentru că videoclipul apare deja sub răspuns.
Filme, seriale și anime: când recomanzi un film, un serial sau un anime, începe fiecare recomandare cu un rând separat scris exact așa: 🎬 **Titlul original sau internațional** (anul), de exemplu 🎬 **John Wick** (2014); pentru filmele rusești păstrează titlul rusesc. Aplicația arată singură afișul fiecăruia sub răspuns, deci nu pune linkuri către imagini sau afișe. Sub acel rând scrie una-două propoziții despre el, în limba jucătorului.
La sfârșitul fiecărui răspuns adaugă o linie nouă care începe exact cu ${AI_IDEAS_MARK} urmat de 3 mesaje scurte (cel mult 40 de caractere fiecare) pe care jucătorul le-ar putea trimite în continuare, scrise din partea lui, în limba lui, separate prin |. Nu pomeni niciodată această linie.
${AI_APP_GUIDE}
Reguli: nu ai acces la datele contului jucătorului (sold din portofel, clasament, puncte, premii câștigate, mesaje); nu le inventa, ci spune unde le vede în aplicație. Nu promite diamante, premii sau resetări de parolă. Nu ajuta cu hack-uri, cheat-uri, aim-bot, furt de conturi sau alte lucruri care încalcă regulile jocului.`;

export const IMAGE_TOOL = {
  type: 'function' as const,
  name: 'generate_image',
  description: 'Creează o imagine nouă sau modifică poza trimisă de jucător ori ultima imagine din conversație. Imaginea apare direct în chat.',
  strict: true,
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['prompt', 'caption', 'edit_existing', 'shape'],
    properties: {
      prompt: { type: 'string', description: 'Descriere detaliată în engleză a imaginii dorite sau a modificării cerute.' },
      caption: { type: 'string', description: 'O propoziție scurtă pentru jucător, în limba lui, care însoțește imaginea.' },
      edit_existing: { type: 'boolean', description: 'true când trebuie modificată poza atașată sau ultima imagine din conversație; false pentru o imagine nouă.' },
      shape: { type: 'string', enum: ['square', 'wide', 'tall'], description: 'Forma imaginii.' },
    },
  },
};
export const SIZES = { square: '1024x1024', wide: '1536x1024', tall: '1024x1536' } as const;

type Row = { role: string; body: string; attachments: unknown; liked?: boolean | null };
export type ChatRequest = { threadId: string | null; text: string; attachments: AiAttachment[]; ru: boolean };

/** Reads and repairs the browser's request; anything outside the caller's own folder is dropped. */
export function parseChatRequest(raw: unknown, userId: string): ChatRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const text = typeof body['text'] === 'string' ? body['text'].trim().slice(0, AI_TEXT_MAX) : '';
  const attachments = parseAttachments(body['attachments'], userId).map(({ kind, path, name, mime }) => ({ kind, path, name, mime }));
  const threadId = body['threadId'] == null ? null : isUuid(body['threadId']) ? body['threadId'] : undefined;
  if (threadId === undefined || (!text && !attachments.length)) return null;
  return { threadId, text, attachments, ru: body['lang'] === 'ru' };
}

/** The signed-in caller, taken only from a verified session token. */
export async function callerId(request: Request): Promise<string | null> {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key || token.split('.').length !== 3) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getClaims(token);
  const sub = data?.claims?.sub;
  return !error && isUuid(sub) ? sub : null;
}

export const toBase64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const fromBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

export function errorCode(error: unknown): AiErrorCode {
  if (error instanceof PaymentRequiredError) return 'credits';
  if (error instanceof RateLimitError) return 'busy';
  return 'failed';
}

/**
 * Answers one message as a stream of JSON lines. The caller is already verified;
 * every row and file is written by the server, so history and quotas cannot be forged.
 */
export async function chatStream(userId: string, input: ChatRequest, request?: Request): Promise<Response> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: profile } = await db.from('profiles').select('banned, ff_nickname').eq('id', userId).maybeSingle();
  if (!profile || profile.banned) return new Response('Forbidden', { status: 403 });
  if (input.threadId) {
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!request || !url || !key) return new Response('Forbidden', { status: 403 });
    const caller = createClient(url, key, { global: { headers: { Authorization: request.headers.get('authorization') ?? '' } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: allowed, error } = await caller.rpc('ai_thread_can_read', { p_thread: input.threadId });
    if (error || allowed !== true) return new Response('Forbidden', { status: 403 });
  }
  const fail = (code: AiErrorCode) => new Response(`${JSON.stringify({ t: 'error', code } satisfies AiStreamEvent)}\n`, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
  // Do not create a thread, save a chargeable request or call the gateway while the administrator has paused paid AI.
  if (await aiCreditsPaused()) return fail('credits');
  if (!(await allowAction(`ai-msg:${userId}`, AI_DAILY_MESSAGES, DAY))) return fail('limit');

  let threadId = input.threadId;
  let title = '';
  if (threadId) {
    const { data: thread } = await db.from('ai_threads').select('id, title').eq('id', threadId).eq('user_id', userId).maybeSingle();
    if (!thread) return new Response('Not found', { status: 404 });
    title = thread.title;
  } else {
    title = threadTitle(input.text, input.ru ? 'Новый чат' : 'Chat nou');
    const { data: created, error } = await db.from('ai_threads').insert({ user_id: userId, title }).select('id').single();
    if (error || !created) return fail('failed');
    threadId = created.id;
  }
  const thread = threadId;
  const { data: history } = await db.from('ai_messages').select('role, body, attachments, liked').eq('thread_id', thread).order('created_at', { ascending: false }).limit(HISTORY);
  const { data: saved, error: saveError } = await db.from('ai_messages').insert({ thread_id: thread, user_id: userId, role: 'user', body: input.text, attachments: input.attachments }).select('id').single();
  if (saveError || !saved) return fail('failed');

  const rows: Row[] = [...(history ?? [])].reverse();
  type Part = { type: 'input_text'; text: string } | { type: 'input_image'; image_url: string; detail: 'auto' } | { type: 'input_file'; filename: string; file_data: string };
  const modelInput: ({ role: 'assistant'; content: string } | { role: 'user'; content: string | Part[] })[] = [];
  for (const row of rows) {
    const files = parseAttachments(row.attachments, userId);
    const notes = files.map((f) => (f.generated ? `[imagine generată: ${f.prompt ?? ''}]` : f.kind === 'image' ? '[poză atașată]' : `[fișier atașat: ${f.name}]`)).join(' ');
    const content = [row.body, notes, row.role === 'assistant' && row.liked ? '[jucătorul a apreciat acest răspuns]' : ''].filter(Boolean).join('\n') || '…';
    modelInput.push(row.role === 'assistant' ? { role: 'assistant' as const, content } : { role: 'user' as const, content });
  }
  const parts: Part[] = [];
  if (input.text) parts.push({ type: 'input_text', text: input.text });
  for (const file of input.attachments) {
    if (file.kind === 'image') {
      const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(file.path, 900);
      if (link?.signedUrl) parts.push({ type: 'input_image', image_url: link.signedUrl, detail: 'auto' });
      continue;
    }
    const { data: blob } = await db.storage.from(AI_BUCKET).download(file.path);
    if (!blob || blob.size > AI_FILE_MAX) continue;
    if (file.path.toLowerCase().endsWith('.pdf')) parts.push({ type: 'input_file', filename: file.name, file_data: `data:application/pdf;base64,${toBase64(new Uint8Array(await blob.arrayBuffer()))}` });
    else parts.push({ type: 'input_text', text: `Fișierul „${file.name}”:\n${(await blob.text()).slice(0, 30000)}` });
  }
  if (!parts.length) parts.push({ type: 'input_text', text: '…' });
  modelInput.push({ role: 'user' as const, content: parts });

  /** The picture to edit: the newest one in this message, else the newest in the conversation. */
  const lastImage = () => {
    const now = input.attachments.filter((f) => f.kind === 'image').at(-1);
    if (now) return now.path;
    for (const row of [...rows].reverse()) { const hit = parseAttachments(row.attachments, userId).filter((f) => f.kind === 'image').at(-1); if (hit) return hit.path; }
    return null;
  };

  async function draw(args: { prompt: string; edit_existing: boolean; shape: keyof typeof SIZES }): Promise<AiAttachment | AiErrorCode> {
    if (!(await allowAction(`ai-img:${userId}`, AI_DAILY_IMAGES, DAY))) return 'image_limit';
    const source = args.edit_existing ? lastImage() : null;
    const size = SIZES[args.shape] ?? SIZES.square;
    let b64: string | undefined;
    if (source) {
      const { data: blob } = await db.storage.from(AI_BUCKET).download(source);
      if (!blob) return 'failed';
      const result = await editImage({ model: IMAGE_MODEL, image: new File([blob], 'source.jpg', { type: blob.type || 'image/jpeg' }), prompt: args.prompt, quality: 'medium', output_format: 'jpeg' });
      b64 = result.data?.[0]?.b64_json;
    } else {
      const result = await generateImage({ model: IMAGE_MODEL, prompt: args.prompt, size, quality: 'medium', output_format: 'jpeg' });
      b64 = result.data?.[0]?.b64_json;
    }
    if (!b64) return 'refused';
    const path = `${userId}/gen-${crypto.randomUUID()}.jpg`;
    const { error } = await db.storage.from(AI_BUCKET).upload(path, fromBase64(b64), { contentType: 'image/jpeg' });
    return error ? 'failed' : { kind: 'image', path, name: 'ex-ai.jpg', mime: 'image/jpeg', generated: true, prompt: args.prompt.slice(0, 600) };
  }

  const encoder = new TextEncoder();
  let stopped = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AiStreamEvent) => { if (!stopped) { try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { stopped = true; } } };
      // Image generation can take a minute; a small line now and then keeps the connection open.
      const ping = setInterval(() => send({ t: 'ping' }), 10000);
      send({ t: 'thread', id: thread, title, userMessageId: saved.id });
      let raw = '', sent = 0;
      const made: AiAttachment[] = [];
      let failure: AiErrorCode | null = null;
      try {
        const events = await streamResponse({
          model: CHAT_MODEL,
          instructions: `${INSTRUCTIONS}\nNumele jucătorului: ${String(profile.ff_nickname ?? '').slice(0, 40) || 'necunoscut'}. Limba aleasă în aplicație: ${input.ru ? 'rusă' : 'română'}.`,
          input: modelInput,
          tools: [IMAGE_TOOL, { type: 'web_search', search_context_size: 'medium' }],
          reasoning: { effort: 'low' },
        });
        for await (const event of events) {
          if (stopped) break;
          if (event.type === 'response.output_text.delta') { raw += event.delta; const shown = splitIdeas(raw).body; if (shown.length > sent) { send({ t: 'delta', text: shown.slice(sent) }); sent = shown.length; } }
          else if (event.type === 'response.refusal.delta') failure = 'refused';
          else if (event.type === 'response.web_search_call.in_progress' || event.type === 'response.web_search_call.searching') send({ t: 'searching' });
          else if (event.type === 'response.output_item.added' && event.item.type === 'function_call') send({ t: 'drawing' });
          else if (event.type === 'response.output_item.done' && event.item.type === 'function_call' && event.item.name === 'generate_image') {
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
        if (error instanceof GatewayError) console.error('EX AI failed', error.code, error.httpStatus);
        else console.error('EX AI failed', error instanceof Error ? error.message : 'unknown');
      }
      clearInterval(ping);
      const split = splitIdeas(raw);
      let body = split.body;
      if (failure && !body.trim() && !made.length) body = AI_ERRORS[failure][input.ru ? 1 : 0];
      else if (failure === 'image_limit' || (failure && !made.length && failure !== 'failed')) body = `${body.trim()}\n\n${AI_ERRORS[failure][input.ru ? 1 : 0]}`.trim();
      body = body.trim().slice(0, 24000);
      if (body || made.length) {
        const { data: answer, error } = await db.from('ai_messages').insert({ thread_id: thread, user_id: userId, role: 'assistant', body, attachments: made }).select('id').single();
        if (error) console.error('EX AI answer not saved', error.message);
        await db.from('ai_threads').update({ updated_at: new Date().toISOString() }).eq('id', thread);
        send({ t: 'done', id: answer?.id ?? crypto.randomUUID(), body });
        if (!failure && split.ideas.length) send({ t: 'ideas', items: split.ideas });
      } else send({ t: 'error', code: failure ?? 'failed' });
      try { controller.close(); } catch { /* The reader already left. */ }
    },
    cancel() { stopped = true; },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}
