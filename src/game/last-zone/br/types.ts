export type WeaponId = 'm4a1' | 'mp5' | 'awm';
export type CharacterGender = 'male' | 'female';
export type MatchPhase = 'plane' | 'freefall' | 'parachute' | 'combat' | 'victory' | 'eliminated';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  damage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadSec: number;
  range: number;
  spread: number;
  adsSpread: number;
  recoil: number;
  adsFov: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1',
    damage: 24,
    headshotMult: 1.8,
    fireRate: 8.5,
    magSize: 30,
    reloadSec: 1.8,
    range: 130,
    spread: 0.022,
    adsSpread: 0.006,
    recoil: 0.018,
    adsFov: 44,
    color: '#f59e0b',
  },
  mp5: {
    id: 'mp5',
    name: 'MP5',
    damage: 18,
    headshotMult: 1.6,
    fireRate: 12,
    magSize: 35,
    reloadSec: 1.4,
    range: 75,
    spread: 0.032,
    adsSpread: 0.012,
    recoil: 0.013,
    adsFov: 48,
    color: '#38bdf8',
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    damage: 78,
    headshotMult: 2.2,
    fireRate: 0.9,
    magSize: 5,
    reloadSec: 2.4,
    range: 220,
    spread: 0.014,
    adsSpread: 0.001,
    recoil: 0.055,
    adsFov: 24,
    color: '#a855f7',
  },
};

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface StairRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  topY: number;
  axis: 'x' | 'z';
  dir: 1 | -1; // 1 = ascends toward +axis, -1 = ascends toward -axis
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: 1 | 2;
  wallColor: number;
  roofColor: number;
  doorSide: 'north' | 'south' | 'east' | 'west';
}

export type LootKind = 'weapon' | 'medkit' | 'armor' | 'ammo';

export interface LootItem {
  id: string;
  kind: LootKind;
  weaponId?: WeaponId;
  amount: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface SafeZoneState {
  centerX: number;
  centerZ: number;
  radius: number;
  targetRadius: number;
  phase: number;
  timer: number;
  shrinking: boolean;
  damagePerSec: number;
}

export interface KillFeedEntry {
  id: string;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  at: number;
}

export interface MinimapActor {
  id: string;
  x: number;
  z: number;
  kind: 'player' | 'enemy' | 'remote';
}

export interface HudSnapshot {
  phase: MatchPhase;
  hp: number;
  maxHp: number;
  armor: number;
  medkits: number;
  healingProgress: number; // 0..1
  weaponId: WeaponId;
  ownedWeapons: WeaponId[];
  ammoInMag: number;
  ammoReserve: number;
  reloading: boolean;
  ads: boolean;
  crouching: boolean;
  altitude: number;
  kills: number;
  aliveCount: number;
  remotePlayersCount: number;
  inStorm: boolean;
  zone: SafeZoneState;
  nearbyLoot: LootItem | null;
  hitMarker: 'none' | 'body' | 'head';
  damageFlash: number;
  killFeed: KillFeedEntry[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  actors: MinimapActor[];
  gender: CharacterGender;
}

export interface RemotePlayerPacket {
  id: string;
  name: string;
  gender: CharacterGender;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: 'Idle' | 'Walk' | 'Run';
  crouching: boolean;
  hp: number;
  alive: boolean;
}