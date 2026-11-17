import { describe, it, expect } from 'vitest';
import { deliveryFor, payStationUrl, xsollaMode } from '@/lib/xsolla';
describe('xsolla', () => {
  it('defaults to sandbox unless live is explicitly set', () => { expect(xsollaMode(undefined)).toBe('sandbox'); expect(xsollaMode('live')).toBe('live'); });
  it('sandbox uses the sandbox pay station', () => { expect(payStationUrl('t', 'sandbox')).toBe('https://sandbox-secure.xsolla.com/paystation4/?token=t'); });
  it('never delivers sandbox or dry-run payments', () => { expect(deliveryFor(true, false)).toBe('not_applicable'); expect(deliveryFor(false, true)).toBe('not_applicable'); expect(deliveryFor(false, false)).toBe('pending'); });
});
