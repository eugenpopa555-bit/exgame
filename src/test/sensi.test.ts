import { expect, it } from 'vitest';
import { FIRE_MAX, FIRE_MIN, canGenerate, incompletePhoneFields, revealedPhoneFields, calibrate, defaultData, generate, normalize, pickPhone, emptyDevice, SENS_KEYS, type Device } from '@/lib/sensi';

const start = { general: 100, redDot: 100, x2: 100, x4: 100, sniper: 100, freeLook: 100 };
const base = { device: emptyDevice(), fingers: 3 as const, style: 'balanced' as const, speed: 'medium' as const, max: 200 as const };

const complete: Device = { brand: 'Apple', model: 'iPhone 13 Pro', os: 'ios', ram: '6', cpu: 'A15', screen: '6.1', resolution: '2532×1170', dpi: '460', hz: '120', fps: '60', touch: '120' };
it('generation requires the profile name and every phone field, including touch rate', () => {
  expect(canGenerate('Telefon', complete)).toBe(true);
  expect(canGenerate('   ', complete)).toBe(false);
  for (const key of Object.keys(complete) as (keyof Device)[]) {
    const partial = { ...complete, [key]: '   ' };
    expect(incompletePhoneFields(partial)).toContain(key);
    expect(canGenerate('Telefon', partial)).toBe(false);
  }
  expect(canGenerate('Telefon', emptyDevice())).toBe(false);
});
it('filled but unusable numeric values and model placeholders do not unlock generation', () => {
  for (const key of ['ram', 'screen', 'dpi', 'hz', 'fps', 'touch'] as const) {
    for (const value of ['0', '-1', 'abc', 'Infinity']) expect(canGenerate('Telefon', { ...complete, [key]: value })).toBe(false);
  }
  expect(canGenerate('Telefon', { ...complete, model: 'Alt model' })).toBe(false);
  expect(canGenerate('Telefon', { ...complete, model: 'Другая модель' })).toBe(false);
  expect(canGenerate('Telefon', { ...complete, resolution: 'abc' })).toBe(false);
  expect(canGenerate('Telefon', { ...complete, screen: '6,1', resolution: '2532 x 1170' })).toBe(true);
});

it('crosshair above the head lowers sensitivity and crosshair left too low raises it', () => {
  expect(calibrate(start, 'over', 200).general).toBeLessThan(100);
  expect(calibrate(start, 'chest', 200).general).toBeGreaterThan(100);
  expect(calibrate(start, 'neck', 200).general).toBeGreaterThan(100);
  expect(calibrate(start, 'head', 200)).toEqual(start);
});
it('each calibration step changes a value by about 2–5% of the current value', () => {
  for (const feedback of ['chest', 'neck', 'over', 'slow', 'fast'] as const) {
    const change = Math.abs(calibrate(start, feedback, 200).general - 100);
    expect(change).toBeGreaterThanOrEqual(2);
    expect(change).toBeLessThanOrEqual(5);
  }
});
it('too slow or too fast adjusts every sensitivity and stays inside the chosen range', () => {
  const top = { ...start, general: 200 };
  expect(calibrate(top, 'slow', 200).general).toBe(200);
  for (const key of SENS_KEYS) expect(calibrate(start, 'fast', 200)[key]).toBeLessThan(100);
});
it('the same answers always give the same recommendation', () => {
  expect(generate(base)).toEqual(generate(base));
});
it('more RAM or a higher DPI never changes the recommendation', () => {
  expect(generate({ ...base, device: { ...emptyDevice(), ram: '16', dpi: '800' } })).toEqual(generate(base));
});
it('the 0–100 range halves the 0–200 values and never exceeds 100', () => {
  const wide = generate(base).values, narrow = generate({ ...base, max: 100 }).values;
  for (const key of SENS_KEYS) { expect(narrow[key]).toBeLessThanOrEqual(100); expect(Math.abs(narrow[key] - wide[key] / 2)).toBeLessThanOrEqual(0.5); }
});
it('choosing a phone fills only known facts and leaves unknown ones as typed', () => {
  const d = pickPhone({ ...emptyDevice(), ram: '8', dpi: '411' }, 'Apple', 'iPhone 13 Pro');
  expect(d).toMatchObject({ os: 'ios', hz: '120', screen: '6.1', ram: '8', dpi: '411', cpu: '' });
  expect(pickPhone(emptyDevice(), 'Altul', 'X1')).toMatchObject({ hz: '', screen: '', os: '' });
});
it('Redmi Note 15 uses the official 6.77-inch display and 120 Hz maximum', () => {
  expect(pickPhone(emptyDevice(), 'Redmi', 'Redmi Note 15')).toMatchObject({ brand: 'Redmi', model: 'Redmi Note 15', os: 'android', hz: '120', screen: '6.77', dpi: '' });
});
it('a damaged saved profile falls back to safe defaults', () => {
  expect(normalize({ values: { general: 9999 }, max: 100, fingers: 9 })).toMatchObject({ max: 100, fingers: 3, values: { general: 100 } });
  expect(normalize(null)).toEqual(defaultData());
});
it('the fire button size stays small like players really use it, between 6 and 35', () => {
  expect([FIRE_MIN, FIRE_MAX]).toEqual([6, 35]);
  for (const style of ['oneTap', 'drag', 'rush', 'longRange', 'balanced'] as const) for (const fingers of [2, 3, 4, 5] as const) for (const screen of ['', '5.5', '6.4', '6.9']) {
    const size = generate({ ...base, style, fingers, device: { ...emptyDevice(), screen } }).fireSize;
    expect(size).toBeGreaterThanOrEqual(6);
    expect(size).toBeLessThanOrEqual(35);
  }
  expect(generate({ ...base, style: 'oneTap' }).fireSize).toBe(10);
  expect(generate({ ...base, style: 'drag' }).fireSize).toBe(22);
});
it('an old saved fire size above the limit is brought down to 35', () => {
  expect(normalize({ fireSize: 62 }).fireSize).toBe(35);
});
it('fire button transparency is kept between 0 and 100 and starts fully visible', () => {
  expect(defaultData().fireOpacity).toBe(100);
  expect(normalize({ fireOpacity: 40 }).fireOpacity).toBe(40);
  expect(normalize({ fireOpacity: 900 }).fireOpacity).toBe(100);
});

it('phone setup reveals only the next field after the valid prefix, through all twelve', () => {
  const device = emptyDevice();
  expect(revealedPhoneFields('', device)).toEqual([]);
  const order = ['brand', 'model', 'os', 'hz', 'fps', 'screen', 'ram', 'dpi', 'cpu', 'resolution', 'touch'] as const;
  for (const [index, key] of order.entries()) {
    expect(revealedPhoneFields('Telefon', device)).toEqual(order.slice(0, index + 1));
    Object.assign(device, { [key]: complete[key] });
  }
  expect(revealedPhoneFields('Telefon', device)).toEqual(order);
  expect(canGenerate('Telefon', device)).toBe(true);
});
it('invalid earlier values stop further reveals and saved complete profiles reveal all fields', () => {
  expect(revealedPhoneFields('Telefon', { ...complete, fps: '0' })).toEqual(['brand', 'model', 'os', 'hz', 'fps']);
  expect(revealedPhoneFields('Telefon', complete)).toHaveLength(11);
});
