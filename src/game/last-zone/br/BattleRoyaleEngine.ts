import * as THREE from 'three';
import type { LastZoneMode, LastZoneSettings } from '../modes';
import { brAudio } from './audio';
import { createCharacterRig, loadCharacterAssets, type CharacterRigInstance, type LoadedCharacterAssets } from './characterRig';
import {
  ISLAND_RADIUS,
  buildMapGeometryData,
  getTerrainHeight,
  resolveHorizontalCollision,
  resolveSupportY,
  type MapGeometryData,
} from './mapData';
import { BrMultiplayerRoom } from './multiplayer';
import { buildBattleRoyaleWorld, type BuiltWorld } from './sceneBuilder';
import {
  WEAPONS,
  type CharacterGender,
  type HudSnapshot,
  type KillFeedEntry,
  type LootItem,
  type MatchPhase,
  type MinimapActor,
  type RemotePlayerPacket,
  type SafeZoneState,
  type WeaponId,
} from './types';

interface BotActor {
  id: string;
  name: string;
  rig: CharacterRigInstance;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  alive: boolean;
  patrolX: number;
  patrolZ: number;
  fireCooldown: number;
}

interface RemoteActor {
  id: string;
  name: string;
  gender: CharacterGender;
  rig: CharacterRigInstance;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  hp: number;
  alive: boolean;
}

interface Tracer {
  line: THREE.Line;
  life: number;
}

export interface EngineInput {
  moveX: number;
  moveZ: number;
  firing: boolean;
  ads: boolean;
}

export interface BattleRoyaleEngineOptions {
  canvas: HTMLCanvasElement;
  mode: LastZoneMode;
  settings: LastZoneSettings;
  playerId: string;
  playerName: string;
  onHudUpdate: (snapshot: HudSnapshot) => void;
}

export class BattleRoyaleEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mapData: MapGeometryData;
  private world!: BuiltWorld;
  private assets!: LoadedCharacterAssets;
  private playerRig!: CharacterRigInstance;
  private mp: BrMultiplayerRoom;

  private rafId = 0;
  private disposed = false;
  private lastTime = 0;
  private lastHudAt = 0;

  private phase: MatchPhase = 'plane';
  private gender: CharacterGender = 'male';
  private px = 0;
  private py = 85;
  private pz = 110;
  private vy = 0;
  private yaw = 0;
  private pitch = 0.22;
  private grounded = false;
  private crouching = false;
  private planeProgress = 0;

  private hp = 100;
  private armor = 25;
  private medkits = 1;
  private healingTimer = 0;
  private kills = 0;
  private weaponId: WeaponId = 'm4a1';
  private ownedWeapons: WeaponId[] = ['m4a1', 'mp5'];
  private mags: Record<WeaponId, number> = { m4a1: 30, mp5: 35, awm: 5 };
  private reserveAmmo = 120;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private hitMarker: 'none' | 'body' | 'head' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;

  private loot: LootItem[] = [];
  private bots: BotActor[] = [];
  private remotes = new Map<string, RemoteActor>();
  private tracers: Tracer[] = [];
  private killFeed: KillFeedEntry[] = [];

  private zone: SafeZoneState = {
    centerX: 0,
    centerZ: 0,
    radius: ISLAND_RADIUS,
    targetRadius: 85,
    phase: 1,
    timer: 30,
    shrinking: false,
    damagePerSec: 3,
  };

  public input: EngineInput = { moveX: 0, moveZ: 0, firing: false, ads: false };
  private keys = new Set<string>();

  constructor(private readonly opts: BattleRoyaleEngineOptions) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.15, 420);

    const maxDpr = opts.settings.graphics === 'high' ? 2 : opts.settings.graphics === 'medium' ? 1.5 : 1;
    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas,
      antialias: opts.settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = opts.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.mapData = buildMapGeometryData();
    this.loot = this.mapData.initialLoot.map((item) => ({ ...item }));

    this.mp = new BrMultiplayerRoom(opts.mode.id, opts.playerId, opts.playerName, {
      onRemoteState: (p) => this.handleRemoteState(p),
      onRemoteLeave: (id) => this.handleRemoteLeave(id),
      onDamageReceived: (d) => this.applyLocalDamage(d.amount, d.attackerName, d.weapon, d.headshot),
      onRemoteShot: (s) => this.spawnTracer(new THREE.Vector3(s.fromX, s.fromY, s.fromZ), new THREE.Vector3(s.toX, s.toY, s.toZ), 0xf97316),
    });
  }

  async init() {
    this.assets = await loadCharacterAssets();
    if (this.disposed) return;

    this.world = buildBattleRoyaleWorld(this.scene, this.mapData, this.loot, this.opts.settings.graphics);
    this.playerRig = createCharacterRig(this.assets, this.gender);
    this.scene.add(this.playerRig.root);

    if (this.opts.mode.id === 'training') {
      this.phase = 'combat';
      this.px = 0;
      this.pz = 14;
      this.py = resolveSupportY(this.px, 2, this.pz, this.mapData);
      this.grounded = true;
    } else {
      this.phase = 'plane';
      this.planeProgress = 0;
      this.world.planeGroup.visible = true;
      this.playerRig.root.visible = false;
    }

    this.spawnBots(this.opts.mode.id === 'training' ? 8 : this.opts.mode.id === 'duel-1v1' ? 1 : 9);
    this.mp.connect(this.gender);
    this.bindEvents();
    this.handleResize();
    this.lastTime = performance.now();
    this.emitHud(true);
    this.loop(this.lastTime);
  }

  private spawnBots(count: number) {
    const names = ['Viper_EX', 'Ghost_RO', 'Kobra_RU', 'ShadowFF', 'Blaze99', 'Titan_X', 'Nova_EX', 'Reaper', 'Frost'];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.4;
      const dist = 28 + (i % 3) * 22;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      const by = getTerrainHeight(bx, bz);
      const rig = createCharacterRig(this.assets, i % 3 === 0 ? 'female' : 'male', 0xef4444);
      rig.root.position.set(bx, by, bz);
      this.scene.add(rig.root);
      this.bots.push({
        id: `bot-${i + 1}`,
        name: names[i % names.length]!,
        rig,
        x: bx,
        y: by,
        z: bz,
        yaw: angle + Math.PI,
        hp: 100,
        alive: true,
        patrolX: bx + Math.cos(angle * 2) * 16,
        patrolZ: bz + Math.sin(angle * 2) * 16,
        fireCooldown: 1 + (i % 3) * 0.6,
      });
    }
  }

  public switchGender() {
    this.gender = this.gender === 'male' ? 'female' : 'male';
    const visible = this.playerRig.root.visible;
    this.scene.remove(this.playerRig.root);
    this.playerRig = createCharacterRig(this.assets, this.gender);
    this.playerRig.root.visible = visible;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerRig.root);
    this.emitHud(true);
  }

  public jumpFromPlane() {
    if (this.phase !== 'plane') return;
    this.phase = 'freefall';
    this.vy = -6;
    this.playerRig.root.visible = true;
    this.emitHud(true);
  }

  public deployParachute() {
    if (this.phase !== 'freefall') return;
    this.phase = 'parachute';
    this.world.parachuteGroup.visible = true;
    this.emitHud(true);
  }

  public triggerJump() {
    if (this.phase === 'plane') {
      this.jumpFromPlane();
      return;
    }
    if (this.phase === 'freefall') {
      this.deployParachute();
      return;
    }
    if (this.phase === 'combat' && this.grounded) {
      this.vy = 7.4;
      this.grounded = false;
      this.crouching = false;
      this.playerRig.setCrouch(false);
    }
  }

  public toggleCrouch() {
    if (this.phase !== 'combat') return;
    this.crouching = !this.crouching;
    this.playerRig.setCrouch(this.crouching);
    this.emitHud(true);
  }

  public startReload() {
    if (this.phase !== 'combat' || this.reloadTimer > 0) return;
    const spec = WEAPONS[this.weaponId];
    if (this.mags[this.weaponId] >= spec.magSize || this.reserveAmmo <= 0) return;
    this.reloadTimer = spec.reloadSec;
    brAudio.playReload();
    this.emitHud(true);
  }

  public selectWeapon(id: WeaponId) {
    if (!this.ownedWeapons.includes(id) || this.weaponId === id) return;
    this.weaponId = id;
    this.reloadTimer = 0;
    this.emitHud(true);
  }

  public useMedkit() {
    if (this.phase !== 'combat' || this.medkits <= 0 || this.hp >= 100 || this.healingTimer > 0) return;
    this.healingTimer = 2.5;
    this.emitHud(true);
  }

  public pickupNearbyLoot() {
    const item = this.findNearbyLoot();
    if (!item) return;
    item.collected = true;
    const mesh = this.world.lootMeshes.get(item.id);
    if (mesh) mesh.visible = false;
    brAudio.playPickup();

    if (item.kind === 'weapon' && item.weaponId) {
      if (!this.ownedWeapons.includes(item.weaponId)) {
        this.ownedWeapons.push(item.weaponId);
      }
      this.weaponId = item.weaponId;
      this.mags[item.weaponId] = WEAPONS[item.weaponId].magSize;
      this.reserveAmmo += 45;
    } else if (item.kind === 'medkit') {
      this.medkits += item.amount;
    } else if (item.kind === 'armor') {
      this.armor = Math.min(100, this.armor + item.amount);
    } else if (item.kind === 'ammo') {
      this.reserveAmmo += item.amount;
    }
    this.emitHud(true);
  }

  public rotateCamera(dx: number, dy: number) {
    const sens = 0.002 + (this.opts.settings.sensitivityGeneral / 100) * 0.0045;
    const mult = this.input.ads ? 0.55 : 1;
    this.yaw -= dx * sens * mult;
    this.pitch = Math.max(-0.55, Math.min(0.85, this.pitch + dy * sens * mult));
  }

  private handleRemoteState(p: RemotePlayerPacket) {
    let actor = this.remotes.get(p.id);
    if (!actor) {
      const rig = createCharacterRig(this.assets, p.gender, 0x38bdf8);
      rig.root.position.set(p.x, p.y, p.z);
      this.scene.add(rig.root);
      actor = {
        id: p.id,
        name: p.name,
        gender: p.gender,
        rig,
        targetX: p.x,
        targetY: p.y,
        targetZ: p.z,
        targetYaw: p.yaw,
        hp: p.hp,
        alive: p.alive,
      };
      this.remotes.set(p.id, actor);
    }
    actor.targetX = p.x;
    actor.targetY = p.y;
    actor.targetZ = p.z;
    actor.targetYaw = p.yaw;
    actor.hp = p.hp;
    actor.alive = p.alive;
    actor.rig.root.visible = p.alive;
    actor.rig.setAnim(p.anim);
    actor.rig.setCrouch(p.crouching);
  }

  private handleRemoteLeave(id: string) {
    const actor = this.remotes.get(id);
    if (!actor) return;
    this.scene.remove(actor.rig.root);
    this.remotes.delete(id);
  }

  private applyLocalDamage(amount: number, attacker: string, weapon: string, headshot: boolean) {
    if (this.phase !== 'combat') return;
    const absorbed = Math.min(this.armor, amount * 0.45);
    this.armor = Math.max(0, this.armor - absorbed);
    this.hp = Math.max(0, this.hp - (amount - absorbed));
    this.damageFlash = 0.45;
    if (this.hp <= 0) {
      this.phase = 'eliminated';
      this.pushKillFeed(attacker, this.opts.playerName, weapon, headshot);
      this.emitHud(true);
    }
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, headshot: boolean) {
    this.killFeed.unshift({ id: `${Date.now()}-${Math.random()}`, killer, victim, weapon, headshot, at: Date.now() });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private findNearbyLoot(): LootItem | null {
    let best: LootItem | null = null;
    let bestDist = 3.2;
    for (const item of this.loot) {
      if (item.collected) continue;
      const d = Math.hypot(item.x - this.px, item.z - this.pz);
      if (d < bestDist && Math.abs(item.y - (this.py + 0.5)) < 2.2) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  private fireWeapon() {
    const spec = WEAPONS[this.weaponId];
    if (this.mags[this.weaponId] <= 0) {
      this.startReload();
      return;
    }
    this.mags[this.weaponId] -= 1;
    this.fireCooldown = 1 / spec.fireRate;
    this.pitch = Math.min(0.85, this.pitch - spec.recoil * (this.input.ads ? 0.55 : 1));
    brAudio.playShot(this.weaponId);

    const spread = this.input.ads ? spec.adsSpread : spec.spread;
    const rayDir = new THREE.Vector3();
    this.camera.getWorldDirection(rayDir);
    rayDir.x += (Math.random() - 0.5) * spread;
    rayDir.y += (Math.random() - 0.5) * spread;
    rayDir.z += (Math.random() - 0.5) * spread;
    rayDir.normalize();

    const origin = this.camera.position.clone();
    const end = origin.clone().addScaledVector(rayDir, spec.range);

    let hitTarget: { kind: 'bot'; bot: BotActor; dist: number; headshot: boolean } | { kind: 'remote'; remote: RemoteActor; dist: number; headshot: boolean } | null = null;

    const checkActor = (ax: number, ay: number, az: number): { dist: number; headshot: boolean } | null => {
      const toActor = new THREE.Vector3(ax - origin.x, ay + 1.15 - origin.y, az - origin.z);
      const proj = toActor.dot(rayDir);
      if (proj < 1 || proj > spec.range) return null;
      const closest = origin.clone().addScaledVector(rayDir, proj);
      const horiz = Math.hypot(closest.x - ax, closest.z - az);
      if (horiz > 0.58) return null;
      if (closest.y < ay || closest.y > ay + 1.95) return null;
      return { dist: proj, headshot: closest.y > ay + 1.42 };
    };

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const res = checkActor(bot.x, bot.y, bot.z);
      if (res && (!hitTarget || res.dist < hitTarget.dist)) {
        hitTarget = { kind: 'bot', bot, dist: res.dist, headshot: res.headshot };
      }
    }

    for (const remote of this.remotes.values()) {
      if (!remote.alive) continue;
      const res = checkActor(remote.rig.root.position.x, remote.rig.root.position.y, remote.rig.root.position.z);
      if (res && (!hitTarget || res.dist < hitTarget.dist)) {
        hitTarget = { kind: 'remote', remote, dist: res.dist, headshot: res.headshot };
      }
    }

    if (hitTarget) {
      end.copy(origin).addScaledVector(rayDir, hitTarget.dist);
      const dmg = Math.round(spec.damage * (hitTarget.headshot ? spec.headshotMult : 1));
      this.hitMarker = hitTarget.headshot ? 'head' : 'body';
      this.hitMarkerTimer = 0.2;
      brAudio.playHit(hitTarget.headshot);

      if (hitTarget.kind === 'bot') {
        hitTarget.bot.hp -= dmg;
        if (hitTarget.bot.hp <= 0) {
          hitTarget.bot.alive = false;
          hitTarget.bot.rig.root.visible = false;
          this.kills += 1;
          this.pushKillFeed(this.opts.playerName, hitTarget.bot.name, spec.name, hitTarget.headshot);
          this.checkVictory();
        }
      } else {
        this.mp.sendDamage({
          targetId: hitTarget.remote.id,
          attackerId: this.opts.playerId,
          attackerName: this.opts.playerName,
          weapon: spec.name,
          amount: dmg,
          headshot: hitTarget.headshot,
        });
      }
    }

    const muzzle = new THREE.Vector3(this.px, this.py + (this.crouching ? 1.05 : 1.42), this.pz);
    this.spawnTracer(muzzle, end, 0xfef08a);
    this.mp.sendShot({ shooterId: this.opts.playerId, fromX: muzzle.x, fromY: muzzle.y, fromZ: muzzle.z, toX: end.x, toY: end.y, toZ: end.z });
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color: number) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.09 });
  }

  private checkVictory() {
    if (this.opts.mode.id === 'training') return;
    const botsAlive = this.bots.filter((b) => b.alive).length;
    const remotesAlive = Array.from(this.remotes.values()).filter((r) => r.alive).length;
    if (botsAlive === 0 && remotesAlive === 0 && this.phase === 'combat') {
      this.phase = 'victory';
      this.emitHud(true);
    }
  }

  private updateSafeZone(dt: number) {
    if (this.opts.mode.id === 'training') return;
    if (this.zone.shrinking) {
      const speed = 3.2;
      this.zone.radius = Math.max(this.zone.targetRadius, this.zone.radius - speed * dt);
      if (this.zone.radius <= this.zone.targetRadius + 0.1) {
        this.zone.shrinking = false;
        this.zone.phase += 1;
        this.zone.timer = 22;
        this.zone.targetRadius = Math.max(12, this.zone.targetRadius * 0.55);
        this.zone.damagePerSec = Math.min(14, this.zone.damagePerSec + 2.5);
      }
    } else {
      this.zone.timer -= dt;
      if (this.zone.timer <= 0) {
        this.zone.shrinking = true;
      }
    }
    this.world.zoneMesh.scale.set(this.zone.radius, 1, this.zone.radius);
    this.world.zoneMesh.position.set(this.zone.centerX, 50, this.zone.centerZ);

    if (this.phase === 'combat') {
      const dist = Math.hypot(this.px - this.zone.centerX, this.pz - this.zone.centerZ);
      if (dist > this.zone.radius) {
        this.hp = Math.max(0, this.hp - this.zone.damagePerSec * dt);
        if (this.hp <= 0) {
          this.phase = 'eliminated';
          this.pushKillFeed('ZONA', this.opts.playerName, 'STORM', false);
          this.emitHud(true);
        }
      }
    }
  }

  private updateBots(dt: number) {
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const dxToP = this.px - bot.x;
      const dzToP = this.pz - bot.z;
      const distToP = Math.hypot(dxToP, dzToP);
      const seesPlayer = this.phase === 'combat' && distToP < 48;

      let moveX = 0;
      let moveZ = 0;
      if (seesPlayer) {
        bot.yaw = Math.atan2(-dxToP, -dzToP);
        if (distToP > 18) {
          moveX = dxToP / distToP;
          moveZ = dzToP / distToP;
        }
        bot.fireCooldown -= dt;
        if (bot.fireCooldown <= 0) {
          bot.fireCooldown = 1.15 + Math.random() * 0.7;
          const from = new THREE.Vector3(bot.x, bot.y + 1.4, bot.z);
          const to = new THREE.Vector3(this.px + (Math.random() - 0.5) * 1.4, this.py + 1.2, this.pz + (Math.random() - 0.5) * 1.4);
          this.spawnTracer(from, to, 0xf87171);
          if (Math.random() < (distToP < 20 ? 0.35 : 0.18)) {
            this.applyLocalDamage(8, bot.name, 'M4A1', false);
          }
        }
      } else {
        const pdx = bot.patrolX - bot.x;
        const pdz = bot.patrolZ - bot.z;
        const pdist = Math.hypot(pdx, pdz);
        if (pdist < 2) {
          const a = Math.random() * Math.PI * 2;
          const r = 18 + Math.random() * Math.min(70, this.zone.radius - 10);
          bot.patrolX = Math.cos(a) * r;
          bot.patrolZ = Math.sin(a) * r;
        } else {
          moveX = pdx / pdist;
          moveZ = pdz / pdist;
          bot.yaw = Math.atan2(-moveX, -moveZ);
        }
      }

      const speed = seesPlayer ? 4.4 : 2.6;
      const nextPos = resolveHorizontalCollision(bot.x + moveX * speed * dt, bot.y, bot.z + moveZ * speed * dt, 0.45, 1.8, this.mapData.colliders);
      bot.x = nextPos.x;
      bot.z = nextPos.z;
      bot.y = resolveSupportY(bot.x, bot.y, bot.z, this.mapData);
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
      bot.rig.setAnim(Math.hypot(moveX, moveZ) > 0.1 ? (seesPlayer ? 'Run' : 'Walk') : 'Idle');
      bot.rig.update(dt);
    }
  }

  private updatePlayer(dt: number) {
    // Merge keyboard + virtual joystick
    let mx = this.input.moveX;
    let mz = this.input.moveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    if (this.phase === 'plane') {
      this.planeProgress += dt * 0.055;
      this.px = -10 + this.planeProgress * 20;
      this.pz = 125 - this.planeProgress * 250;
      this.py = 82;
      this.world.planeGroup.position.set(this.px, this.py, this.pz);
      if (this.planeProgress >= 0.92) {
        this.jumpFromPlane();
      }
    } else if (this.phase === 'freefall' || this.phase === 'parachute') {
      const glideSpeed = this.phase === 'parachute' ? 14 : 18;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const wx = mx * cosY + mz * sinY;
      const wz = -mx * sinY + mz * cosY;
      this.px += wx * glideSpeed * dt;
      this.pz += wz * glideSpeed * dt;
      this.vy = this.phase === 'parachute' ? -7.5 : -24;
      this.py += this.vy * dt;

      const groundY = resolveSupportY(this.px, this.py, this.pz, this.mapData);
      if (this.phase === 'freefall' && this.py - groundY < 26) {
        this.deployParachute();
      }
      if (this.py <= groundY + 0.1) {
        this.py = groundY;
        this.vy = 0;
        this.grounded = true;
        this.phase = 'combat';
        this.world.parachuteGroup.visible = false;
        this.world.planeGroup.visible = false;
        this.emitHud(true);
      }
      this.world.parachuteGroup.position.set(this.px, this.py, this.pz);
      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.y = this.yaw;
      this.playerRig.setAnim('Idle');
    } else if (this.phase === 'combat') {
      const speed = this.crouching ? 3.4 : this.input.ads ? 4.2 : 7.2;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const wx = mx * cosY + mz * sinY;
      const wz = -mx * sinY + mz * cosY;

      const resolved = resolveHorizontalCollision(this.px + wx * speed * dt, this.py, this.pz + wz * speed * dt, 0.45, this.crouching ? 1.25 : 1.8, this.mapData.colliders);
      this.px = resolved.x;
      this.pz = resolved.z;

      this.vy -= 20 * dt;
      this.py += this.vy * dt;
      const supportY = resolveSupportY(this.px, this.py, this.pz, this.mapData);
      if (this.py <= supportY) {
        this.py = supportY;
        this.vy = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }

      this.playerRig.root.position.set(this.px, this.py, this.pz);
      this.playerRig.root.rotation.y = this.yaw;
      const anim = len > 0.15 ? (this.crouching || this.input.ads ? 'Walk' : 'Run') : 'Idle';
      this.playerRig.setAnim(anim);

      if (this.healingTimer > 0) {
        this.healingTimer -= dt;
        if (this.healingTimer <= 0) {
          this.healingTimer = 0;
          this.medkits = Math.max(0, this.medkits - 1);
          this.hp = Math.min(100, this.hp + 55);
        }
      }

      if (this.reloadTimer > 0) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloadTimer = 0;
          const spec = WEAPONS[this.weaponId];
          const need = spec.magSize - this.mags[this.weaponId];
          const take = Math.min(need, this.reserveAmmo);
          this.mags[this.weaponId] += take;
          this.reserveAmmo -= take;
        }
      }

      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      if (this.input.firing && this.fireCooldown <= 0 && this.reloadTimer <= 0) {
        this.fireWeapon();
      }

      this.mp.sendState({
        id: this.opts.playerId,
        name: this.opts.playerName,
        gender: this.gender,
        x: this.px,
        y: this.py,
        z: this.pz,
        yaw: this.yaw,
        anim,
        crouching: this.crouching,
        hp: Math.round(this.hp),
        alive: this.hp > 0,
      });
    }

    this.playerRig.update(dt);

    // Smooth third-person camera behind character
    const targetFov = this.input.ads && this.phase === 'combat' ? WEAPONS[this.weaponId].adsFov : 64;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
    this.camera.updateProjectionMatrix();

    const camDist = this.phase === 'plane' ? 24 : this.phase === 'freefall' || this.phase === 'parachute' ? 9.5 : this.input.ads ? 2.2 : 4.4;
    const shoulder = this.phase === 'combat' ? (this.input.ads ? 0.55 : 0.72) : 0;
    const lookY = this.py + (this.crouching ? 1.05 : 1.55);
    const camX = this.px + Math.sin(this.yaw) * Math.cos(this.pitch) * camDist + Math.cos(this.yaw) * shoulder;
    const camY = lookY + Math.sin(this.pitch) * camDist + (this.phase === 'plane' ? 6 : 0.45);
    const camZ = this.pz + Math.cos(this.yaw) * Math.cos(this.pitch) * camDist - Math.sin(this.yaw) * shoulder;

    this.camera.position.set(camX, Math.max(getTerrainHeight(camX, camZ) + 0.6, camY), camZ);
    const lookTarget = new THREE.Vector3(
      this.px - Math.sin(this.yaw) * 14,
      lookY - Math.sin(this.pitch) * 10,
      this.pz - Math.cos(this.yaw) * 14,
    );
    this.camera.lookAt(lookTarget);
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.updatePlayer(dt);
    this.updateBots(dt);
    this.updateSafeZone(dt);

    // Interpolate remote players
    for (const remote of this.remotes.values()) {
      remote.rig.root.position.lerp(new THREE.Vector3(remote.targetX, remote.targetY, remote.targetZ), Math.min(1, dt * 12));
      remote.rig.root.rotation.y = remote.targetYaw;
      remote.rig.update(dt);
    }

    // Rotate loot pickups gently
    for (const mesh of this.world.lootMeshes.values()) {
      if (mesh.visible) mesh.rotation.y += dt * 1.4;
    }

    // Fade bullet tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i]!;
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.4);

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudAt > 90) {
      this.lastHudAt = now;
      this.emitHud(false);
    }
  };

  private emitHud(force: boolean) {
    if (force) this.lastHudAt = performance.now();
    const actors: MinimapActor[] = [{ id: this.opts.playerId, x: this.px, z: this.pz, kind: 'player' }];
    let botsAlive = 0;
    for (const b of this.bots) {
      if (!b.alive) continue;
      botsAlive += 1;
      actors.push({ id: b.id, x: b.x, z: b.z, kind: 'enemy' });
    }
    let remotesAlive = 0;
    for (const r of this.remotes.values()) {
      if (!r.alive) continue;
      remotesAlive += 1;
      actors.push({ id: r.id, x: r.rig.root.position.x, z: r.rig.root.position.z, kind: 'remote' });
    }

    this.opts.onHudUpdate({
      phase: this.phase,
      hp: Math.ceil(this.hp),
      maxHp: 100,
      armor: Math.ceil(this.armor),
      medkits: this.medkits,
      healingProgress: this.healingTimer > 0 ? 1 - this.healingTimer / 2.5 : 0,
      weaponId: this.weaponId,
      ownedWeapons: [...this.ownedWeapons],
      ammoInMag: this.mags[this.weaponId],
      ammoReserve: this.reserveAmmo,
      reloading: this.reloadTimer > 0,
      ads: this.input.ads,
      crouching: this.crouching,
      altitude: Math.max(0, Math.round(this.py - getTerrainHeight(this.px, this.pz))),
      kills: this.kills,
      aliveCount: botsAlive + remotesAlive + (this.hp > 0 ? 1 : 0),
      remotePlayersCount: this.remotes.size,
      inStorm: Math.hypot(this.px - this.zone.centerX, this.pz - this.zone.centerZ) > this.zone.radius,
      zone: { ...this.zone },
      nearbyLoot: this.findNearbyLoot(),
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      killFeed: [...this.killFeed],
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      actors,
      gender: this.gender,
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'Space') this.triggerJump();
    if (e.code === 'KeyC') this.toggleCrouch();
    if (e.code === 'KeyR') this.startReload();
    if (e.code === 'KeyF') this.pickupNearbyLoot();
    if (e.code === 'KeyH') this.useMedkit();
    if (e.code === 'Digit1') this.selectWeapon('m4a1');
    if (e.code === 'Digit2') this.selectWeapon('mp5');
    if (e.code === 'Digit3') this.selectWeapon('awm');
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.handleResize);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.handleResize);
    this.mp.disconnect();
    this.renderer.dispose();
  }
}