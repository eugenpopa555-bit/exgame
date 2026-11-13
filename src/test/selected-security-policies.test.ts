import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('drizzle/migrations/0048_restrict_selected_schedule_and_shop_reads.sql', 'utf8');

describe('selected schedule and shop storage access fixes', () => {
  it('removes anonymous schedule reads and requires a non-banned caller profile', () => {
    expect(migration).toContain('REVOKE SELECT ON public.game_schedules FROM anon');
    expect(migration).toContain('p.id=(SELECT auth.uid()) AND NOT p.banned');
    expect(migration).not.toContain('USING (true)');
  });
  it('binds shop media reads to the caller and an active catalog image', () => {
    expect(migration).toContain('viewer.id=(SELECT auth.uid()) AND NOT viewer.banned');
    expect(migration).toContain('product.image_path=objects.name AND product.active');
    expect(migration).toContain("(storage.foldername(name))[1]='shop'");
  });
  it('only alters the two selected policies and does not change game or payment settings', () => {
    expect(migration.match(/ALTER POLICY/g)).toHaveLength(2);
    expect(migration).not.toMatch(/UPDATE public\.|DROP POLICY|ALTER TABLE/);
  });
});