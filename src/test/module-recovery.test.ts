import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isModuleLoadError, recoverModuleLoad } from '@/lib/module-recovery';

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('module loading recovery', () => {
  it.each([
    'Importing a module script failed.',
    'Failed to fetch dynamically imported module: /assets/auth-123.js',
    'error loading dynamically imported module',
    'Loading chunk 42 failed',
  ])('recognizes browser failure: %s', message => {
    expect(isModuleLoadError(new Error(message))).toBe(true);
  });
  it('does not reload for application errors', () => {
    expect(recoverModuleLoad(new Error('Forbidden'))).toBe(false);
    expect(sessionStorage.length).toBe(0);
  });
  it('reloads only once per minute even if an import continues failing', () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const now = vi.spyOn(Date, 'now').mockReturnValue(100_000);
    expect(recoverModuleLoad(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(recoverModuleLoad(new TypeError('Importing a module script failed.'))).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    now.mockReturnValue(160_001);
    expect(recoverModuleLoad(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it('does not reload while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(recoverModuleLoad(new TypeError('Importing a module script failed.'))).toBe(false);
  });
  it('does not risk a loop if session storage is inaccessible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    expect(recoverModuleLoad(new TypeError('Importing a module script failed.'))).toBe(false);
  });
});