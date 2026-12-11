import { socialDestination } from './social';
export type PushKind = 'kw' | 'clan_message' | 'kw_message' | 'global';
export function pushPath(kind: PushKind, warId?: string | null) {
  if (kind === 'clan_message') return '/mesaje';
  if (kind === 'kw_message' && warId && /^[0-9a-f-]{36}$/i.test(warId)) return `/kwroom/${warId}`;
  return kind === 'global' ? '/' : '/notificari';
}
export function pushCopy(kind: PushKind, lang: string, ro?: string | null, ru?: string | null) {
  const russian = lang === 'ru';
  const bodies = {
    kw: russian ? 'Новая заявка или приглашение KW.' : 'Ai o cerere sau invitație KW nouă.',
    clan_message: russian ? 'Новое сообщение в чате клана.' : 'Ai un mesaj nou în chatul clanului.',
    kw_message: russian ? 'Новое сообщение в комнате KW.' : 'Ai un mesaj nou în camera KW.',
    global: (russian ? ru || ro : ro || ru) ?? '',
  };
  return { title: 'EX GAMING', body: bodies[kind] };
}
export function safePushDestination(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  if (socialDestination(path)) return path;
  if (/^\/mesaje\?(?:tab=clan|(?:dm|kw)=[0-9a-f-]{36})$/i.test(path) || /^\/kwchat\/[0-9a-f-]{36}$/i.test(path)) return path;
  return /^\/(?:$|mesaje$|notificari$|gaming$|gaming\/(?:roata-norocului|piano-tiles|diamond-racing|ex-runner|ex-jump|ex-dash|ex-swing|ex-puzzle)$|kwroom\/[0-9a-f-]{36}$)/i.test(path) ? path : null;
}