import { describe, expect, it } from 'vitest';
import { ownsPath } from '@/lib/ex-ai';
import { ACCOUNT_TEXT_MAX, accountFileKind, chatTitle, googleRedirect, makeState, parseAccountChat, parseState, readCookie, stateMatches } from '@/lib/exai-account';

const nonce = 'a'.repeat(64);
const proof = 'c'.repeat(64);

describe('EX AI Google accounts', () => {
  it('returns to Google only through the two registered exgame.app addresses', () => {
    expect(googleRedirect('exgame.app')).toBe('https://exgame.app/api/public/ex-ai-google');
    expect(googleRedirect('WWW.exgame.app')).toBe('https://www.exgame.app/api/public/ex-ai-google');
    for (const host of ['exgame.lovable.app', 'localhost:8080', 'evil-exgame.app', 'exgame.app.evil.com', '', null]) expect(googleRedirect(host)).toBeNull();
  });

  it('accepts Google\'s answer only in the browser that started the sign-in', () => {
    const state = makeState(nonce, null);
    expect(stateMatches(state, state)).toEqual({ nonce, appProof: null });
    expect(stateMatches(makeState(nonce, proof), makeState(nonce, proof))).toEqual({ nonce, appProof: proof });
    expect(stateMatches(null, state)).toBeNull();
    expect(stateMatches(makeState('b'.repeat(64), null), state)).toBeNull();
    // The phone-app mark cannot be switched on the way back.
    expect(stateMatches(state, makeState(nonce, proof))).toBeNull();
    // A sign-in for one phone cannot be re-pointed at another phone's secret.
    expect(stateMatches(makeState(nonce, proof), makeState(nonce, 'd'.repeat(64)))).toBeNull();
    expect(parseState(`${nonce}.a`)).toBeNull();
    expect(stateMatches(state, undefined)).toBeNull();
    expect(parseState('short.w')).toBeNull();
    expect(parseState(`${nonce}.x`)).toBeNull();
  });

  it('reads one cookie by its exact name', () => {
    expect(readCookie('a=1; exai_session=abc; b=2', 'exai_session')).toBe('abc');
    expect(readCookie('xexai_session=abc', 'exai_session')).toBeNull();
    expect(readCookie(null, 'exai_session')).toBeNull();
  });

  it('bounds a written message and refuses a conversation id that is not one', () => {
    expect(parseAccountChat({ text: '  salut  ' })).toEqual({ chatId: null, text: 'salut', lang: 'ro', attachments: [], mode: 'general', web: false });
    // Only a known assistant is accepted; anything else falls back to the universal one.
    expect(parseAccountChat({ text: 'hi', mode: 'school' })?.mode).toBe('school');
    expect(parseAccountChat({ text: 'hi', mode: 'admin' })?.mode).toBe('general');
    expect(parseAccountChat({ text: 'x'.repeat(ACCOUNT_TEXT_MAX + 50), lang: 'ru' })?.text.length).toBe(ACCOUNT_TEXT_MAX);
    expect(parseAccountChat({ text: 'hi', chatId: '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b' })?.chatId).toBe('6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b');
    expect(parseAccountChat({ text: 'hi', chatId: "1' or '1'='1" })).toBeNull();
    expect(parseAccountChat({ text: '   ' })).toBeNull();
    expect(parseAccountChat(null)).toBeNull();
    expect(chatTitle('a'.repeat(100)).length).toBe(58);
  });

  it('accepts a message that is only a photo, and counts a photo only from the account\'s own folder', () => {
    const mine = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b', other = '11111111-2222-4333-8444-555555555555';
    const photo = { kind: 'image', path: `${mine}/a1b2c3.jpg`, name: 'poza.jpg', mime: 'image/jpeg', generated: true };
    const parsed = parseAccountChat({ text: '', attachments: [photo] });
    // A browser cannot mark its own upload as a picture EX AI made.
    expect(parsed?.attachments).toEqual([{ kind: 'image', path: photo.path, name: 'poza.jpg', mime: 'image/jpeg' }]);
    expect(parseAccountChat({ text: '', attachments: [] })).toBeNull();
    expect(ownsPath(mine, photo.path)).toBe(true);
    expect(ownsPath(other, photo.path)).toBe(false);
    expect(ownsPath(mine, `${mine}/../${other}/a.jpg`)).toBe(false);
    expect(ownsPath(mine, `${mine}/sub/a.jpg`)).toBe(false);
  });

  it('judges an uploaded file by its bytes, not by its name', () => {
    const bytes = (...values: number[]) => new Uint8Array(values);
    const text = (value: string) => new TextEncoder().encode(value);
    expect(accountFileKind(bytes(0xff, 0xd8, 0xff, 0xe0), 'orice.exe')).toEqual({ kind: 'image', ext: 'jpg', mime: 'image/jpeg' });
    expect(accountFileKind(bytes(0x89, 0x50, 0x4e, 0x47), 'a.png')?.ext).toBe('png');
    expect(accountFileKind(text('%PDF-1.7 ...'), 'act.pdf')).toEqual({ kind: 'file', ext: 'pdf', mime: 'application/pdf' });
    // A program renamed to a photo, a PDF or a text file is refused.
    expect(accountFileKind(bytes(0x4d, 0x5a, 0x90, 0x00), 'poza.jpg')).toBeNull();
    expect(accountFileKind(bytes(0x4d, 0x5a, 0x90, 0x00), 'act.pdf')).toBeNull();
    expect(accountFileKind(bytes(0x4d, 0x5a, 0x90, 0x00), 'note.txt')).toBeNull();
    expect(accountFileKind(text('salut'), 'note.txt')).toEqual({ kind: 'file', ext: 'txt', mime: 'text/plain' });
    expect(accountFileKind(text('<html>'), 'pagina.html')).toBeNull();
  });
});
