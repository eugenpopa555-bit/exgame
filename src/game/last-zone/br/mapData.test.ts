import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  FLOOR_HEIGHT,
  ISLAND_RADIUS,
  buildMapGeometryData,
  getTerrainHeight,
  resolveHorizontalCollision,
  resolveSupportY,
} from './mapData';

describe('Last Zone BR map geometry & collisions', () => {
  it('builds enterable buildings, stairs, trees, rocks, and loot', () => {
    const data = buildMapGeometryData();
    expect(data.colliders.length).toBeGreaterThan(BUILDINGS.length * 4);
    expect(data.ramps.length).toBe(BUILDINGS.filter((b) => b.floors === 2).length);
    expect(data.initialLoot.length).toBeGreaterThanOrEqual(BUILDINGS.length * 3);
  });

  it('elevates a player walking up a 2-story building staircase', () => {
    const data = buildMapGeometryData();
    const ramp = data.ramps[0]!;
    const midX = (ramp.minX + ramp.maxX) / 2;
    const bottomY = resolveSupportY(midX, ramp.baseY + 0.2, ramp.maxZ - 0.1, data);
    const topY = resolveSupportY(midX, ramp.topY + 0.2, ramp.minZ + 0.1, data);
    expect(topY - bottomY).toBeGreaterThan(FLOOR_HEIGHT * 0.7);
  });

  it('clamps horizontal movement inside the island perimeter', () => {
    const data = buildMapGeometryData();
    const res = resolveHorizontalCollision(ISLAND_RADIUS + 50, 1, 0, 0.45, 1.8, data.colliders);
    expect(Math.hypot(res.x, res.z)).toBeLessThanOrEqual(ISLAND_RADIUS);
    expect(getTerrainHeight(0, 0)).toBeGreaterThan(-1.6);
  });
});