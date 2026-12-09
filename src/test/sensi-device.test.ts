import { expect, it } from 'vitest';
import { canonicalBrand, inferBrand, nearestRefreshRate, parseAndroidUserAgent, sanitizeDetectedDevice, sanitizeNativeDevice } from '@/lib/sensi-device';

it('native detection fills real hardware fields but never invents game FPS or touch sampling', () => {
  const result = sanitizeDetectedDevice({
    brand: 'samsung', model: 'SM-S911B', os: 'android', hz: 120, screen: 6.1,
    ram: 7.4, dpi: 480, cpu: 'SM8550', resolution: '2340×1080', fps: 120, touch: 240,
  });
  expect(result).toEqual({ brand: 'Samsung', model: 'SM-S911B', os: 'android', hz: '120', screen: '6.1', ram: '7.4', dpi: '480', cpu: 'SM8550', resolution: '2340×1080' });
  expect(result).not.toHaveProperty('fps');
  expect(result).not.toHaveProperty('touch');
});

it('malformed or blank hardware values are not applied to a profile', () => {
  expect(sanitizeDetectedDevice({ dpi: -1, hz: 'abc', ram: 0, screen: 200, resolution: 'bad', os: 'windows', brand: '  ' })).toEqual({});
});

it('manufacturer names match the existing phone catalog', () => {
  expect(canonicalBrand('samsung')).toBe('Samsung');
  expect(canonicalBrand('Xiaomi', 'Redmi Note 15')).toBe('Redmi');
  expect(canonicalBrand('Xiaomi', 'POCO X6 Pro')).toBe('POCO');
  expect(canonicalBrand('asus', 'ROG Phone 8')).toBe('ASUS ROG');
  expect(canonicalBrand('Unknown Maker')).toBe('Unknown Maker');
});

it('accepts physical DPI and maximum Hz only from the revised native reader', () => {
  expect(sanitizeNativeDevice({ readerVersion: 2, brand: 'Xiaomi', model: 'Redmi Note 15', dpi: 388, hz: 120 })).toEqual({ brand: 'Redmi', model: 'Redmi Note 15', dpi: '388', hz: '120' });
  expect(sanitizeNativeDevice({ brand: 'Xiaomi', model: 'Redmi Note 15', dpi: 440, hz: 60 })).toEqual({ brand: 'Redmi', model: 'Redmi Note 15' });
});

it('Android identity reads the exact exposed model and rejects generic model K', () => {
  expect(parseAndroidUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 Chrome/120 Mobile')).toEqual({ model: 'Pixel 8 Pro', osVersion: '14' });
  expect(parseAndroidUserAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/120 Mobile')).toEqual({ model: '', osVersion: '10' });
  expect(parseAndroidUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toEqual({ model: '', osVersion: '' });
  expect(inferBrand('SM-S911B')).toBe('Samsung');
  expect(inferBrand('Pixel 8 Pro')).toBe('Google');
});

it('refresh-rate measurement accepts stable real frames and rejects insufficient samples', () => {
  expect(nearestRefreshRate(Array.from({ length: 20 }, () => 16.67))).toBe('60');
  expect(nearestRefreshRate(Array.from({ length: 20 }, () => 8.34))).toBe('120');
  expect(nearestRefreshRate([16.67, 16.67])).toBe('');
  expect(nearestRefreshRate(Array.from({ length: 20 }, () => 0))).toBe('');
});
