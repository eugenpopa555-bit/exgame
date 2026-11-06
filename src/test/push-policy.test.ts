import { describe, expect, it } from 'vitest';
import { pushCopy, pushPath, safePushDestination } from '../lib/push-policy';
describe('phone notification destinations', () => {
  it('KW requests open notifications', () => expect(pushPath('kw')).toBe('/notificari'));
  it('clan messages open chat', () => expect(pushPath('clan_message')).toBe('/mesaje'));
  it('KW messages open their room', () => expect(pushPath('kw_message', '11111111-1111-1111-1111-111111111111')).toBe('/kwroom/11111111-1111-1111-1111-111111111111'));
  it('global announcements open home', () => expect(pushPath('global')).toBe('/'));
  it('rejects external destinations', () => expect(safePushDestination('https://evil.example')).toBeNull());
  it('rejects protocol-relative destinations', () => expect(safePushDestination('//evil.example')).toBeNull());
  it('selects the recipient language for global text', () => expect(pushCopy('global', 'ru', 'Anunț', 'Объявление').body).toBe('Объявление'));
});