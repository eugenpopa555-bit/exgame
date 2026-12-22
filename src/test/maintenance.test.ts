import { describe, expect, it } from 'vitest';
import { maintenanceExempt } from '../lib/maintenance';
describe('maintenance entry', () => {
  it('blocks normal login and application pages', () => {
    for (const path of ['/', '/index', '/auth', '/gaming/ex-swing', '/descarca']) expect(maintenanceExempt(path, {})).toBe(false);
  });
  it('keeps the administrator control and its login accessible', () => {
    expect(maintenanceExempt('/admin', {})).toBe(true);
    expect(maintenanceExempt('/auth', { next: '/admin' })).toBe(true);
    expect(maintenanceExempt('/auth', { next: '/' })).toBe(false);
    expect(maintenanceExempt('/', { next: '/admin' })).toBe(false);
  });
  it('keeps the translator link working for people without an account', () => {
    expect(maintenanceExempt('/traducator/abc', {})).toBe(true);
    expect(maintenanceExempt('/traducator', {})).toBe(false);
    expect(maintenanceExempt('/ex-ai/abc', {})).toBe(true);
    expect(maintenanceExempt('/ex-ai', {})).toBe(false);
    expect(maintenanceExempt('/cod', {})).toBe(true);
    expect(maintenanceExempt('/code', {})).toBe(false);
    expect(maintenanceExempt('/exai', {})).toBe(true);
    expect(maintenanceExempt('/EXAI/', {})).toBe(true);
    expect(maintenanceExempt('/exai/x', {})).toBe(false);
  });
  it('keeps legal and privacy information accessible', () => {
    for (const path of ['/confidentialitate', '/termeni', '/stergere-cont']) expect(maintenanceExempt(path, {})).toBe(true);
  });
});
