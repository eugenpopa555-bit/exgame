import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const sql = readFileSync('drizzle/migrations/0028_daily_demo_lucky_wheel.sql', 'utf8');
const currentSpin = readFileSync('drizzle/migrations/0029_lucky_wheel_2000_diamonds.sql', 'utf8');
describe('database wheel safeguards', () => {
  it('enforces 24 hours inside the locked database function', () => {
    expect(currentSpin).toContain('pg_advisory_xact_lock');
    expect(currentSpin).toContain("n < s.spun_at + interval '24 hours'");
    expect(currentSpin.indexOf('pg_advisory_xact_lock')).toBeLessThan(currentSpin.indexOf('IF s.spun_at IS NOT NULL'));
  });
  it('keeps total potential demo winning chances at one percent', () => {
    const limits = [...currentSpin.matchAll(/r < ([\d.]+)/g)].map(m => Number(m[1]));
    expect(limits).toEqual([0.0001, 0.0005, 0.002, 0.01]);
    expect(limits[3]).toBeLessThanOrEqual(0.01);
  });
  it('supports the new 2000 diamond demo prize in its own sector', () => {
    expect(currentSpin).toContain('diamonds IN (0,100,500,1000,2000)');
    expect(currentSpin).toContain('IF r < 0.0001 THEN seg := 6; prize := 2000;');
    expect(currentSpin).toContain('(ARRAY[1,3,5,7])');
  });
  it('only permits caller-owned reads and disallows direct player writes', () => {
    expect(sql).toContain('USING (user_id = auth.uid())');
    expect(sql).toContain('GRANT SELECT ON public.lucky_wheel_spins TO authenticated');
    expect(sql).not.toMatch(/GRANT (?:ALL|INSERT|UPDATE|DELETE).*TO authenticated/);
    expect(sql).toContain("u uuid := auth.uid()");
  });
});