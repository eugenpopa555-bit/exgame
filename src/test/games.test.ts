import { describe, expect, it } from 'vitest';
import { GAME_CATALOG } from '@/lib/games';

describe('Gaming catalog', () => {
  it('opens the real lucky wheel from its Play action', () => {
    const wheel = GAME_CATALOG.find(game => game.id === 'lucky-wheel');
    expect(wheel?.to).toBe('/gaming/roata-norocului');
  });

  it('keeps Romanian and Russian names for the lucky wheel', () => {
    const wheel = GAME_CATALOG.find(game => game.id === 'lucky-wheel');
    expect(wheel?.titleRo).toBe('ROATA NOROCULUI');
    expect(wheel?.titleRu).toBe('КОЛЕСО УДАЧИ');
  });

  it('opens the real 3D race from its Play action', () => {
    const racing = GAME_CATALOG.find(game => game.id === 'diamond-racing');
    expect(racing?.to).toBe('/gaming/diamond-racing');
    expect(racing?.detailRo).toContain('160 diamante');
    expect(racing?.detailRu).toContain('160 алмазов');
  });

  it('uses unique destinations ready for additional games', () => {
    expect(new Set(GAME_CATALOG.map(game => game.to)).size).toBe(GAME_CATALOG.length);
  });
});
