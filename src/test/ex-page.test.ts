import { describe, expect, it } from 'vitest';
import { fileType } from '@/lib/ex-ai';
import { PAGE_TEXT_MAX, askedPage } from '@/lib/ex-page';

describe('Ask AI about an open web page', () => {
  it('turns the page into a text file the chat accepts, named after the site', () => {
    const page = askedPage({ title: '  Știri   de azi ', url: 'https://www.example.com/a?b=1', text: ' Primul paragraf. ' });
    expect(page).toEqual({ title: 'Știri de azi', url: 'https://www.example.com/a?b=1', host: 'example.com', name: 'example.com.txt', body: 'Știri de azi\nhttps://www.example.com/a?b=1\n\nPrimul paragraf.' });
    expect(fileType(page!.name)?.mime).toBeTruthy();
  });

  it('sends at most 12,000 characters of the page', () => {
    expect(PAGE_TEXT_MAX).toBe(12_000);
    const page = askedPage({ title: '', url: 'https://example.com/', text: 'x'.repeat(20_000) });
    expect(page!.body).toBe(`example.com\nhttps://example.com/\n\n${'x'.repeat(12_000)}`);
  });

  it('refuses pages without readable text and addresses that are not secure web pages', () => {
    for (const bad of [null, 'text', {}, { url: 'https://example.com', text: '   ' }, { url: 'http://example.com', text: 'a' }, { url: 'file:///etc/passwd', text: 'a' }, { url: 'javascript:alert(1)', text: 'a' }, { url: 'nope', text: 'a' }, { url: 'https://example.com', text: 5 }]) expect(askedPage(bad)).toBeNull();
  });
});
