import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { backClose, useBackClose } from '@/lib/back-stack';
import { EXAI_PRIVACY, EXAI_TERMS, parseLangChoice, supportMail } from '@/lib/exai-legal';

describe('EX AI help, language and Back', () => {
  it('writes to the support address with the subject EX AI Support', () => {
    expect(supportMail('EX AI Support')).toBe('mailto:eugenpopa555@gmail.com?subject=EX%20AI%20Support');
    expect(supportMail('EX AI Support', 'a b')).toBe('mailto:eugenpopa555@gmail.com?subject=EX%20AI%20Support&body=a%20b');
  });

  it('follows the phone language unless a known language was picked', () => {
    expect(parseLangChoice('ru')).toBe('ru');
    for (const raw of [null, '', 'system', 'pl', 5]) expect(parseLangChoice(raw)).toBe('system');
  });

  it('has every legal paragraph in all three languages', () => {
    for (const section of [...EXAI_PRIVACY, ...EXAI_TERMS]) for (const text of [section.title, ...section.paras]) { expect(text).toHaveLength(3); for (const one of text) expect(one.trim().length).toBeGreaterThan(3); }
  });

  it('Back closes the newest open window first and reports when nothing is open', () => {
    const closed: string[] = [];
    const first = renderHook(({ on }) => useBackClose(on, () => closed.push('menu')), { initialProps: { on: true } });
    const second = renderHook(() => useBackClose(true, () => closed.push('reader')));
    expect(backClose()).toBe(true);
    expect(closed).toEqual(['reader']);
    second.unmount();
    expect(backClose()).toBe(true);
    expect(closed).toEqual(['reader', 'menu']);
    first.rerender({ on: false });
    expect(backClose()).toBe(false);
  });
});
