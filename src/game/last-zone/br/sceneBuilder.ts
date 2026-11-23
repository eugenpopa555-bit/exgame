import * as THREE from 'three';
import {
  BUILDINGS,
  DOOR_WIDTH,
  FLOOR_HEIGHT,
  ISLAND_RADIUS,
  WALL_THICKNESS,
  WATER_Y,
  getTerrainHeight,
  type MapGeometryData,
} from './mapData';
import type { LootItem } from './types';

function makeGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4f7a3e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 3 === 0 ? '#5e8c48' : i % 3 === 1 ? '#3f6731' : '#6c8d4c';
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3d424a';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(4, 0, 4, 256);
  ctx.fillRect(120, 0, 4, 256);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(61, 16, 6, 96);
  ctx.fillRect(61, 144, 6, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWallMesh(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  baseY: number,
  height: number,
  mat: THREE.Material,
  hasDoor: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const isHorizontal = Math.abs(z1 - z2) < 0.01;
  const addSeg = (ax: number, az: number, bx: number, bz: number, y0: number, h: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) return;
    const geo = isHorizontal
      ? new THREE.BoxGeometry(len, h, WALL_THICKNESS)
      : new THREE.BoxGeometry(WALL_THICKNESS, h, len);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((ax + bx) / 2, y0 + h / 2, (az + bz) / 2);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  if (!hasDoor) {
    addSeg(x1, z1, x2, z2, baseY, height);
    return g;
  }
  const doorH = 2.35;
  if (isHorizontal) {
    const midX = (x1 + x2) / 2;
    addSeg(x1, z1, midX - DOOR_WIDTH / 2, z1, baseY, height);
    addSeg(midX + DOOR_WIDTH / 2, z1, x2, z1, baseY, height);
    addSeg(midX - DOOR_WIDTH / 2, z1, midX + DOOR_WIDTH / 2, z1, baseY + doorH, height - doorH);
  } else {
    const midZ = (z1 + z2) / 2;
    addSeg(x1, z1, x1, midZ - DOOR_WIDTH / 2, baseY, height);
    addSeg(x1, midZ + DOOR_WIDTH / 2, x1, z2, baseY, height);
    addSeg(x1, midZ - DOOR_WIDTH / 2, x1, midZ + DOOR_WIDTH / 2, baseY + doorH, height - doorH);
  }
  return g;
}

export interface BuiltWorld {
  waterMesh: THREE.Mesh;
  zoneMesh: THREE.Mesh;
  planeGroup: THREE.Group;
  parachuteGroup: THREE.Group;
  lootMeshes: Map<string, THREE.Group>;
}

export function buildBattleRoyaleWorld(
  scene: THREE.Scene,
  mapData: MapGeometryData,
  lootItems: LootItem[],
  quality: 'low' | 'medium' | 'high',
): BuiltWorld {
  // Sky & atmospheric fog
  scene.background = new THREE.Color(0x8ec5e8);
  scene.fog = new THREE.FogExp2(0x9bcbe8, quality === 'low' ? 0.0052 : 0.0034);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xdff2ff, 0x4b633c, 1.1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff5e0, 1.85);
  sun.position.set(70, 110, 50);
  if (quality !== 'low') {
    sun.castShadow = true;
    const sSize = quality === 'high' ? 2048 : 1024;
    sun.shadow.mapSize.set(sSize, sSize);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 280;
    sun.shadow.camera.left = -110;
    sun.shadow.camera.right = 110;
    sun.shadow.camera.top = 110;
    sun.shadow.camera.bottom = -110;
  }
  scene.add(sun);

  // Terrain mesh
  const segs = quality === 'low' ? 64 : quality === 'medium' ? 96 : 128;
  const terrainGeo = new THREE.PlaneGeometry(ISLAND_RADIUS * 2.15, ISLAND_RADIUS * 2.15, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes['position']!;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    pos.setY(i, getTerrainHeight(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: makeGrassTexture(),
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Ocean water
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: 0x1b7ea8, roughness: 0.2, metalness: 0.35, transparent: true, opacity: 0.9 }),
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = WATER_Y;
  scene.add(waterMesh);

  // Paved cross roads
  const roadMat = new THREE.MeshStandardMaterial({ map: makeRoadTexture(), roughness: 0.85 });
  const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(7.2, ISLAND_RADIUS * 1.75), roadMat);
  roadNS.rotation.x = -Math.PI / 2;
  roadNS.position.y = 0.09;
  roadNS.receiveShadow = true;
  scene.add(roadNS);

  const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(7.2, ISLAND_RADIUS * 1.75), roadMat);
  roadEW.rotation.x = -Math.PI / 2;
  roadEW.rotation.z = Math.PI / 2;
  roadEW.position.y = 0.1;
  roadEW.receiveShadow = true;
  scene.add(roadEW);

  // Enterable buildings with interiors, roofs & climbable stairs
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x7c7468, roughness: 0.9 });
  const stairMat = new THREE.MeshStandardMaterial({ color: 0x6b5848, roughness: 0.85 });

  for (const b of BUILDINGS) {
    const baseY = getTerrainHeight(b.x, b.z) + 0.15;
    const hw = b.width / 2;
    const hd = b.depth / 2;
    const xMin = b.x - hw;
    const xMax = b.x + hw;
    const zMin = b.z - hd;
    const zMax = b.z + hd;

    const wallMat = new THREE.MeshStandardMaterial({ color: b.wallColor, roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ color: b.roofColor, roughness: 0.72 });

    // Foundation slab
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.8, b.depth), floorMat);
    foundation.position.set(b.x, baseY - 0.4, b.z);
    foundation.receiveShadow = true;
    scene.add(foundation);

    // Floor 1 walls
    scene.add(makeWallMesh(xMin, zMin, xMax, zMin, baseY, FLOOR_HEIGHT, wallMat, b.doorSide === 'north'));
    scene.add(makeWallMesh(xMin, zMax, xMax, zMax, baseY, FLOOR_HEIGHT, wallMat, b.doorSide === 'south'));
    scene.add(makeWallMesh(xMin, zMin, xMin, zMax, baseY, FLOOR_HEIGHT, wallMat, b.doorSide === 'west'));
    scene.add(makeWallMesh(xMax, zMin, xMax, zMax, baseY, FLOOR_HEIGHT, wallMat, b.doorSide === 'east'));

    if (b.floors === 2) {
      const f1Top = baseY + FLOOR_HEIGHT;
      // Second floor slab (with stairwell opening on right)
      const slabW = b.width - 2.3;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(slabW, 0.26, b.depth), floorMat);
      slab.position.set(xMin + slabW / 2, f1Top - 0.13, b.z);
      slab.castShadow = true;
      slab.receiveShadow = true;
      scene.add(slab);

      // Visible staircase steps
      const steps = 10;
      const stairX = xMax - 1.32;
      const stairZStart = zMax - 1.2;
      const stairZEnd = zMin + 0.8;
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, (stairZStart - stairZEnd) / steps + 0.08), stairMat);
        stepMesh.position.set(stairX, baseY + t * FLOOR_HEIGHT - 0.12, stairZStart - t * (stairZStart - stairZEnd));
        stepMesh.receiveShadow = true;
        scene.add(stepMesh);
      }

      // Floor 2 walls + pitched roof
      scene.add(makeWallMesh(xMin, zMin, xMax, zMin, f1Top, FLOOR_HEIGHT, wallMat, false));
      scene.add(makeWallMesh(xMin, zMax, xMax, zMax, f1Top, FLOOR_HEIGHT, wallMat, true));
      scene.add(makeWallMesh(xMin, zMin, xMin, zMax, f1Top, FLOOR_HEIGHT, wallMat, true));
      scene.add(makeWallMesh(xMax, zMin, xMax, zMax, f1Top, FLOOR_HEIGHT, wallMat, false));

      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.6, 0.35, b.depth + 0.6), roofMat);
      roof.position.set(b.x, f1Top + FLOOR_HEIGHT + 0.17, b.z);
      roof.castShadow = true;
      scene.add(roof);
    } else {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.6, 0.35, b.depth + 0.6), roofMat);
      roof.position.set(b.x, baseY + FLOOR_HEIGHT + 0.17, b.z);
      roof.castShadow = true;
      scene.add(roof);
    }
  }

  // Trees & rocks
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.95 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x265432, roughness: 0.85 });
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x3b7333, roughness: 0.85 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c8085, roughness: 0.92 });

  const treeLimit = quality === 'low' ? 45 : mapData.trees.length;
  for (let i = 0; i < treeLimit; i++) {
    const t = mapData.trees[i]!;
    const y = getTerrainHeight(t.x, t.z);
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 7), trunkMat);
    trunk.position.y = 1.2;
    trunk.castShadow = quality !== 'low';
    g.add(trunk);
    if (t.kind === 'pine') {
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.2, 7), pineMat);
      c1.position.y = 3.2;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.6, 7), pineMat);
      c2.position.y = 4.9;
      g.add(c1, c2);
    } else {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 1), oakMat);
      crown.position.y = 3.5;
      g.add(crown);
    }
    g.position.set(t.x, y, t.z);
    g.scale.setScalar(t.scale);
    scene.add(g);
  }

  for (const r of mapData.rocks) {
    const y = getTerrainHeight(r.x, r.z);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r.radius, 0), rockMat);
    rock.position.set(r.x, y + r.radius * 0.45, r.z);
    rock.scale.set(1.2, 0.75, 1.0);
    rock.receiveShadow = true;
    scene.add(rock);
  }

  // 3D Transport Airplane for drop phase
  const planeGroup = new THREE.Group();
  const fuselageMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.5 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.4, 18, 12), fuselageMat);
  body.rotation.x = Math.PI / 2;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 3.6), fuselageMat);
  wings.position.set(0, 0.4, -1);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.2, 3.2), stripeMat);
  tail.position.set(0, 2.2, 7.6);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 1.8), fuselageMat);
  hTail.position.set(0, 0.8, 7.8);
  planeGroup.add(body, wings, tail, hTail);
  planeGroup.visible = false;
  scene.add(planeGroup);

  // Parachute canopy
  const parachuteGroup = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, roughness: 0.7 }),
  );
  canopy.position.y = 3.2;
  parachuteGroup.add(canopy);
  parachuteGroup.visible = false;
  scene.add(parachuteGroup);

  // Loot pickups
  const lootMeshes = new Map<string, THREE.Group>();
  for (const item of lootItems) {
    const g = new THREE.Group();
    const color =
      item.kind === 'weapon'
        ? 0xf59e0b
        : item.kind === 'medkit'
          ? 0x22c55e
          : item.kind === 'armor'
            ? 0x38bdf8
            : 0xeab308;
    const box = new THREE.Mesh(
      item.kind === 'weapon' ? new THREE.BoxGeometry(0.75, 0.22, 0.22) : new THREE.BoxGeometry(0.45, 0.32, 0.45),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 }),
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.5, 16),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.25;
    g.add(box, ring);
    g.position.set(item.x, item.y, item.z);
    scene.add(g);
    lootMeshes.set(item.id, g);
  }

  // Shrinking safe zone storm wall
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 120, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  zoneMesh.position.y = 50;
  scene.add(zoneMesh);

  return { waterMesh, zoneMesh, planeGroup, parachuteGroup, lootMeshes };
}