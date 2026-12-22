import { allowAction } from './rate-limit.server';
import { aiCreditsPaused } from './ex-ai-credit.server';
import type { AiErrorCode, AiStreamEvent } from './ex-ai';
import { STREAM_HEADERS, answerStream } from './guest-ai.server';
import { accountFromRequest } from './exai-account.server';
import { ACCOUNT_HISTORY, ACCOUNT_MSG_DAILY, ACCOUNT_MSG_TOTAL_DAILY, chatTitle, type AccountChatInput } from './exai-account';

const DAY = 86400;
const LANG = { ro: 'română', ru: 'rusă', en: 'engleză' } as const;

/**
 * Answers one written message for a signed-in EX AI account and keeps the conversation in that
 * account's own saved chats. The account is read from its session cookie on every request; the
 * credit pause and the daily caps decide whether the owner's credits are spent.
 */
export async function accountChatStream(input: AccountChatInput, request: Request): Promise<Response> {
  const account = await accountFromRequest(request);
  if (!account) return new Response('Unauthorized', { status: 401 });
  const fail = (code: AiErrorCode) => new Response(`${JSON.stringify({ t: 'error', code } satisfies AiStreamEvent)}\n`, { headers: STREAM_HEADERS });
  if (await aiCreditsPaused()) return fail('credits');
  if (!(await allowAction(`exai-account-msg:${account.id}`, ACCOUNT_MSG_DAILY, DAY))) return fail('limit');
  if (!(await allowAction('exai-account-msg:all', ACCOUNT_MSG_TOTAL_DAILY, DAY))) return fail('limit');

  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  let chat: { id: string; title: string } | null = null;
  let history: { role: 'user' | 'assistant'; content: string }[] = [];
  if (input.chatId) {
    // A conversation is opened only together with its owner's id, never by its id alone.
    const { data } = await db.from('exai_chats').select('id, title').eq('id', input.chatId).eq('account_id', account.id).maybeSingle();
    if (!data) return new Response('Not found', { status: 404 });
    chat = data;
    const { data: rows } = await db.from('exai_messages').select('role, body').eq('chat_id', chat.id).order('created_at', { ascending: false }).limit(ACCOUNT_HISTORY);
    history = (rows ?? []).reverse().map((row) => ({ role: row.role === 'assistant' ? 'assistant' as const : 'user' as const, content: row.body.slice(0, 4000) }));
  } else {
    const { data } = await db.from('exai_chats').insert({ account_id: account.id, title: chatTitle(input.text) }).select('id, title').single();
    if (!data) return fail('failed');
    chat = data;
  }
  const chatId = chat.id;
  const { data: mine } = await db.from('exai_messages').insert({ chat_id: chatId, role: 'user', body: input.text }).select('id').single();
  if (!mine) return fail('failed');

  return answerStream({
    label: 'EX AI account chat',
    input: [...history, { role: 'user', content: input.text }],
    first: { t: 'thread', id: chatId, title: chat.title, userMessageId: mine.id },
    note: `Cont EX AI: vorbești cu o persoană conectată cu contul ei Google în aplicația separată EX AI. Nu are cont de joc în EX GAME. Regula aceasta este mai puternică decât cele de mai sus: aici nu poți crea sau modifica imagini și nu ai funcția generate_image, iar persoana nu poate trimite poze sau fișiere. Dacă cere așa ceva, spune pe scurt că acestea sunt în aplicația EX GAME, cu cont de joc.${account.name ? ` Numele ei: ${account.name.replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 60)}.` : ''} Limba paginii: ${LANG[input.lang]}; răspunde în limba în care scrie.`,
    async onBody(body) {
      const { data: saved } = await db.from('exai_messages').insert({ chat_id: chatId, role: 'assistant', body }).select('id').single();
      await db.from('exai_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId);
      return saved?.id ?? null;
    },
  });
}
