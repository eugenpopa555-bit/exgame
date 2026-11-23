import type { BoxCollider, BuildingDef, LootItem, StairRamp, WeaponId } from './types';

export const ISLAND_RADIUS = 135;
export const WATER_Y = -1.6;
export const FLOOR_HEIGHT = 3.4;
export const WALL_THICKNESS = 0.35;
export const DOOR_WIDTH = 2.0;

/** Deterministic smooth island terrain height (pure TS, no Three.js) */
export function getTerrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const edgeFactor = Math.max(0, Math.min(1, (ISLAND_RADIUS - dist) / 28));
  const beachDrop = dist > ISLAND_RADIUS - 14 ? -(dist - (ISLAND_RADIUS - 14)) * 0.22 : 0;

  // Keep central road cross and building pads flatter
  const roadFlat = Math.min(1, Math.min(Math.abs(x), Math.abs(z)) / 9);
  const hills =
    (Math.sin(x * 0.032) * Math.cos(z * 0.028) * 4.2 +
      Math.sin((x + z) * 0.055) * 1.4 +
      Math.cos(x * 0.018 - z * 0.022) * 2.6) *
    edgeFactor *
    (0.35 + 0.65 * roadFlat);

  return Math.max(WATER_Y - 1.5, hills + beachDrop);
}

export const BUILDINGS: BuildingDef[] = [
  { id: 'hq-north', x: -16, z: -26, width: 12, depth: 10, floors: 2, wallColor: 0xd6cfc2, roofColor: 0x7c3f2c, doorSide: 'south' },
  { id: 'house-ne', x: 24, z: -22, width: 10, depth: 9, floors: 2, wallColor: 0xcbd5e1, roofColor: 0x475569, doorSide: 'west' },
  { id: 'house-sw', x: -28, z: 22, width: 10, depth: 8, floors: 1, wallColor: 0xe2d5c3, roofColor: 0x8b4513, doorSide: 'east' },
  { id: 'warehouse-se', x: 26, z: 26, width: 13, depth: 10, floors: 2, wallColor: 0xb8c4cf, roofColor: 0x334155, doorSide: 'north' },
  { id: 'outpost-w', x: -58, z: -12, width: 9, depth: 8, floors: 1, wallColor: 0xd9cbb8, roofColor: 0x6b4226, doorSide: 'east' },
  { id: 'outpost-e', x: 56, z: 10, width: 9, depth: 8, floors: 1, wallColor: 0xc9d1d9, roofColor: 0x4b5563, doorSide: 'west' },
  { id: 'watch-n', x: 6, z: -62, width: 10, depth: 9, floors: 2, wallColor: 0xd4c7b0, roofColor: 0x6d3b27, doorSide: 'south' },
  { id: 'dock-s', x: -12, z: 58, width: 11, depth: 9, floors: 1, wallColor: 0xc4ccd4, roofColor: 0x3f4e5c, doorSide: 'north' },
];

export interface TreePlacement {
  x: number;
  z: number;
  scale: number;
  kind: 'pine' | 'oak';
}

export interface RockPlacement {
  x: number;
  z: number;
  radius: number;
}

export interface MapGeometryData {
  colliders: BoxCollider[];
  ramps: StairRamp[];
  floorPads: BoxCollider[];
  trees: TreePlacement[];
  rocks: RockPlacement[];
  initialLoot: LootItem[];
}

function addWallWithDoor(
  colliders: BoxCollider[],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  minY: number,
  maxY: number,
  hasDoor: boolean,
) {
  const isHorizontal = Math.abs(z1 - z2) < 0.01;
  const halfT = WALL_THICKNESS / 2;
  if (!hasDoor) {
    colliders.push({
      minX: Math.min(x1, x2) - (isHorizontal ? 0 : halfT),
      maxX: Math.max(x1, x2) + (isHorizontal ? 0 : halfT),
      minY,
      maxY,
      minZ: Math.min(z1, z2) - (isHorizontal ? halfT : 0),
      maxZ: Math.max(z1, z2) + (isHorizontal ? halfT : 0),
    });
    return;
  }
  if (isHorizontal) {
    const midX = (x1 + x2) / 2;
    const leftEnd = midX - DOOR_WIDTH / 2;
    const rightStart = midX + DOOR_WIDTH / 2;
    colliders.push({ minX: Math.min(x1, x2), maxX: leftEnd, minY, maxY, minZ: z1 - halfT, maxZ: z1 + halfT });
    colliders.push({ minX: rightStart, maxX: Math.max(x1, x2), minY, maxY, minZ: z1 - halfT, maxZ: z1 + halfT });
  } else {
    const midZ = (z1 + z2) / 2;
    const topEnd = midZ - DOOR_WIDTH / 2;
    const botStart = midZ + DOOR_WIDTH / 2;
    colliders.push({ minX: x1 - halfT, maxX: x1 + halfT, minY, maxY, minZ: Math.min(z1, z2), maxZ: topEnd });
    colliders.push({ minX: x1 - halfT, maxX: x1 + halfT, minY, maxY, minZ: botStart, maxZ: Math.max(z1, z2) });
  }
}

export function buildMapGeometryData(): MapGeometryData {
  const colliders: BoxCollider[] = [];
  const ramps: StairRamp[] = [];
  const floorPads: BoxCollider[] = [];
  const initialLoot: LootItem[] = [];
  let lootSeq = 1;

  const lootWeapons: WeaponId[] = ['m4a1', 'mp5', 'awm'];

  for (let i = 0; i < BUILDINGS.length; i++) {
    const b = BUILDINGS[i]!;
    const baseY = getTerrainHeight(b.x, b.z) + 0.15;
    const hw = b.width / 2;
    const hd = b.depth / 2;
    const xMin = b.x - hw;
    const xMax = b.x + hw;
    const zMin = b.z - hd;
    const zMax = b.z + hd;

    // Ground floor pad
    floorPads.push({ minX: xMin, maxX: xMax, minY: baseY - 0.5, maxY: baseY, minZ: zMin, maxZ: zMax });

    // Floor 1 walls (with doorway on doorSide)
    const f1Top = baseY + FLOOR_HEIGHT;
    addWallWithDoor(colliders, xMin, zMin, xMax, zMin, baseY, f1Top, b.doorSide === 'north');
    addWallWithDoor(colliders, xMin, zMax, xMax, zMax, baseY, f1Top, b.doorSide === 'south');
    addWallWithDoor(colliders, xMin, zMin, xMin, zMax, baseY, f1Top, b.doorSide === 'west');
    addWallWithDoor(colliders, xMax, zMin, xMax, zMax, baseY, f1Top, b.doorSide === 'east');

    if (b.floors === 2) {
      // Second floor slab (leaves a stairwell opening along the back-right corner)
      const stairMinX = xMax - 2.3;
      const stairMaxX = xMax - 0.35;
      const stairMinZ = zMin + 0.8;
      const stairMaxZ = zMax - 1.2;
      floorPads.push({ minX: xMin, maxX: stairMinX, minY: f1Top - 0.25, maxY: f1Top, minZ: zMin, maxZ: zMax });
      ramps.push({
        minX: stairMinX,
        maxX: stairMaxX,
        minZ: stairMinZ,
        maxZ: stairMaxZ,
        baseY,
        topY: f1Top,
        axis: 'z',
        dir: -1,
      });

      // Second floor parapet / walls with open balcony windows
      const f2Top = f1Top + FLOOR_HEIGHT;
      addWallWithDoor(colliders, xMin, zMin, xMax, zMin, f1Top, f2Top, false);
      addWallWithDoor(colliders, xMin, zMax, xMax, zMax, f1Top, f2Top, true);
      addWallWithDoor(colliders, xMin, zMin, xMin, zMax, f1Top, f2Top, true);
      addWallWithDoor(colliders, xMax, zMin, xMax, zMax, f1Top, f2Top, false);

      // Roof loot on 2nd floor
      initialLoot.push({
        id: `loot-${lootSeq++}`,
        kind: 'weapon',
        weaponId: lootWeapons[(i + 2) % lootWeapons.length]!,
        amount: 1,
        x: b.x - 1.5,
        y: f1Top + 0.35,
        z: b.z,
        collected: false,
      });
    }

    // Ground-floor loot inside every building
    initialLoot.push(
      {
        id: `loot-${lootSeq++}`,
        kind: 'weapon',
        weaponId: lootWeapons[i % lootWeapons.length]!,
        amount: 1,
        x: b.x - 1.2,
        y: baseY + 0.35,
        z: b.z + 0.8,
        collected: false,
      },
      {
        id: `loot-${lootSeq++}`,
        kind: 'medkit',
        amount: 1,
        x: b.x + 1.1,
        y: baseY + 0.35,
        z: b.z - 0.8,
        collected: false,
      },
      {
        id: `loot-${lootSeq++}`,
        kind: i % 2 === 0 ? 'armor' : 'ammo',
        amount: i % 2 === 0 ? 50 : 45,
        x: b.x,
        y: baseY + 0.35,
        z: b.z - 1.4,
        collected: false,
      },
    );
  }

  // Deterministic trees & rocks outside roads and buildings
  const trees: TreePlacement[] = [];
  const rocks: RockPlacement[] = [];
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const overlapsBuildingOrRoad = (x: number, z: number, pad: number) => {
    if (Math.abs(x) < 6 + pad || Math.abs(z) < 6 + pad) return true;
    for (const b of BUILDINGS) {
      if (Math.abs(x - b.x) < b.width / 2 + pad && Math.abs(z - b.z) < b.depth / 2 + pad) return true;
    }
    return false;
  };

  for (let i = 0; i < 95; i++) {
    const angle = rand() * Math.PI * 2;
    const r = 14 + rand() * (ISLAND_RADIUS - 26);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (overlapsBuildingOrRoad(x, z, 3.2)) continue;
    trees.push({ x, z, scale: 0.85 + rand() * 0.6, kind: rand() > 0.4 ? 'pine' : 'oak' });
    const ty = getTerrainHeight(x, z);
    colliders.push({ minX: x - 0.45, maxX: x + 0.45, minY: ty, maxY: ty + 4, minZ: z - 0.45, maxZ: z + 0.45 });
  }

  for (let i = 0; i < 36; i++) {
    const angle = rand() * Math.PI * 2;
    const r = 16 + rand() * (ISLAND_RADIUS - 24);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (overlapsBuildingOrRoad(x, z, 2.5)) continue;
    const radius = 1.1 + rand() * 1.4;
    rocks.push({ x, z, radius });
    const ty = getTerrainHeight(x, z);
    colliders.push({
      minX: x - radius * 0.8,
      maxX: x + radius * 0.8,
      minY: ty,
      maxY: ty + radius * 1.1,
      minZ: z - radius * 0.8,
      maxZ: z + radius * 0.8,
    });
  }

  return { colliders, ramps, floorPads, trees, rocks, initialLoot };
}

/** Resolve ground/floor/stair elevation for an actor at (x, currentY, z) */
export function resolveSupportY(
  x: number,
  currentY: number,
  z: number,
  data: Pick<MapGeometryData, 'floorPads' | 'ramps'>,
): number {
  let supportY = getTerrainHeight(x, z);

  for (const pad of data.floorPads) {
    if (x >= pad.minX && x <= pad.maxX && z >= pad.minZ && z <= pad.maxZ) {
      if (currentY >= pad.maxY - 0.85 && pad.maxY > supportY) {
        supportY = pad.maxY;
      }
    }
  }

  for (const ramp of data.ramps) {
    if (x >= ramp.minX && x <= ramp.maxX && z >= ramp.minZ && z <= ramp.maxZ) {
      const span = ramp.axis === 'z' ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
      const raw = ramp.axis === 'z' ? (z - ramp.minZ) / span : (x - ramp.minX) / span;
      const t = Math.max(0, Math.min(1, ramp.dir === 1 ? raw : 1 - raw));
      const rampY = ramp.baseY + t * (ramp.topY - ramp.baseY);
      if (currentY >= rampY - 1.1 && rampY > supportY) {
        supportY = rampY;
      }
    }
  }

  return supportY;
}

/** Resolve horizontal circle-vs-AABB wall collisions */
export function resolveHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  colliders: BoxCollider[],
): { x: number; z: number } {
  let nx = x;
  let nz = z;
  for (const c of colliders) {
    if (y + height <= c.minY + 0.1 || y >= c.maxY - 0.1) continue;
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        nx += radius;
      }
    }
  }

  // Clamp inside island water boundary
  const distFromCenter = Math.hypot(nx, nz);
  const maxR = ISLAND_RADIUS - 4;
  if (distFromCenter > maxR) {
    nx = (nx / distFromCenter) * maxR;
    nz = (nz / distFromCenter) * maxR;
  }
  return { x: nx, z: nz };
}