import { expect, it } from 'vitest';
import { xsollaReturnUrl } from '@/lib/xsolla';

it('sends shoppers back only to the app shop page', () => {
  expect(xsollaReturnUrl('https://exgame.app/shop', null)).toBe('https://exgame.app/shop');
  expect(xsollaReturnUrl('https://www.exgame.app/anything?x=1', null)).toBe('https://www.exgame.app/shop');
  expect(xsollaReturnUrl('https://id-preview--abc.lovable.app/shop', 'id-preview--abc.lovable.app')).toBe('https://id-preview--abc.lovable.app/shop');
});
it('refuses a return address on another site', () => {
  expect(xsollaReturnUrl('https://evil.example/shop', 'exgame.app')).toBeNull();
  expect(xsollaReturnUrl('https://exgame.app.evil.example/shop', null)).toBeNull();
  expect(xsollaReturnUrl('https://exgame.app@evil.example/shop', null)).toBeNull();
  expect(xsollaReturnUrl('http://exgame.app/shop', null)).toBeNull();
  expect(xsollaReturnUrl('not a url', null)).toBeNull();
});
