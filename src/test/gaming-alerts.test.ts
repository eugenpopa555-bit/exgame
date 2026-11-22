import { describe, expect, it } from 'vitest';
import { gameAnnouncementImage, gamingAlertImage, gamingAlertPath } from '../lib/gaming-alerts';
import { phoneMessage } from '../lib/phone-delivery';

describe('Gaming reminders', () => {
  it('opens piano announcements at piano and uses only its app-owned cover', () => {
    expect(gamingAlertPath('/gaming/piano-tiles', '/notificari')).toBe('/gaming/piano-tiles');
    expect(gameAnnouncementImage('games/piano-tiles.png')).toBe('https://exgame.app/__l5e/assets-v1/aa53e42b-30c3-4649-a453-030ce9aac949/piano-tiles-cover.png');
    expect(gameAnnouncementImage('https://evil.example/piano.png')).toBeUndefined();
    expect(gameAnnouncementImage('games/../private.png')).toBeUndefined();
  });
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