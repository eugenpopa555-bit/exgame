import { describe, expect, it } from 'vitest';
import { gamingAlertImage, gamingAlertPath } from '../lib/gaming-alerts';
import { phoneMessage } from '../lib/phone-delivery';

describe('Gaming reminders', () => {
  it('takes a wheel-ready phone alert directly to the wheel', () => {
    expect(phoneMessage({ token: 'fixture', kind: 'global', lang: 'ro' }, undefined, '/gaming/roata-norocului').message.data.path).toBe('/gaming/roata-norocului');
  });
  it('takes daily phone reminders to Gaming', () => {
    expect(gamingAlertPath('/gaming', '/')).toBe('/gaming');
  });
  it('cannot redirect a reminder to another site', () => {
    expect(gamingAlertPath('https://evil.example', '/')).toBe('/');
    expect(gamingAlertImage('https://evil.example/morning.jpg')).toBeUndefined();
    expect(gamingAlertImage('https://exgame.app/gaming-notifications/day.jpg')).toBe('https://exgame.app/gaming-notifications/day.jpg');
  });
});