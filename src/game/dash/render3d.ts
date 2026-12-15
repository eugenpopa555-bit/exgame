import * as THREE from 'three';
import { DASH, DASH_GOAL, type DashState } from './sim';
import { createAdaptiveRenderRatio, gameRenderProfile } from '../render-quality';
import { ease } from '../render-blend';

/** Draws the rules' state in 3D. Nothing here feeds back into the rules. */
export type DashView = {
  draw(s: DashState, time: number, idle: boolean): void;
  burst(n: number, colors: number[], power: number): void;
  shake(): void;
  resize(): void;
  dispose(): void;
};

const LANE = 72, DRAW = 1700, GOAL_Z = DASH_GOAL * DASH.unitsPerPoint;
const SKY = [0x6ebcff, 0x8f8cff, 0xff9a7a, 0x3b2a8c, 0x0b1035].map((c) => new THREE.Color(c));
const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

function trackTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#8fc8ff'); grad.addColorStop(0.5, '#c9e6ff'); grad.addColorStop(1, '#8fc8ff');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(124,58,237,.55)';
    for (const u of [0.35, 0.65]) g.fillRect(u * 256 - 3, 0, 6, 128);
    g.fillStyle = '#7c3aed'; g.fillRect(0, 0, 10, 256); g.fillRect(246, 0, 10, 256);
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 26; i++) g.fillRect(14 + rnd(i) * 228, rnd(i + 50) * 256, 2, 7);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 40); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** The penguin is built facing +z; it turns its back to the camera once it runs. */
function buildPenguin() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const navy = std(0x1f2547, { roughness: 0.45 }), white = std(0xffffff, { roughness: 0.5 }), orange = std(0xff9f1c, { roughness: 0.4, emissive: 0xb45309, emissiveIntensity: 0.25 });
  const violet = std(0x7c3aed, { roughness: 0.5, emissive: 0x4c1d95, emissiveIntensity: 0.4 }), gold = std(0xfbbf24, { roughness: 0.35, emissive: 0xb45309, emissiveIntensity: 0.35 });
  const dark = std(0x0b1020, { roughness: 0.3 }), pink = new THREE.MeshBasicMaterial({ color: 0xff7aa2, transparent: true, opacity: 0.6 });
  const torso = put(new THREE.SphereGeometry(20, 22, 16), navy, 0, 30, 0); torso.scale.set(1, 1.25, 0.95);
  const belly = put(new THREE.SphereGeometry(16, 20, 14), white, 0, 28, 7); belly.scale.set(0.95, 1.15, 0.62);
  const head = put(new THREE.SphereGeometry(15, 20, 16), navy, 0, 61, 0);
  const face = put(new THREE.SphereGeometry(11.5, 18, 14), white, 0, 59, 7.5); face.scale.set(1, 0.85, 0.6);
  const beak = put(new THREE.ConeGeometry(4.2, 9, 12), orange, 0, 57, 17); beak.rotation.x = Math.PI / 2;
  body.add(torso, belly, head, face, beak);
  for (const side of [-1, 1]) {
    const eye = put(new THREE.SphereGeometry(4, 14, 10), white, side * 5.6, 63, 12.4); eye.scale.z = 0.7;
    const pupil = put(new THREE.SphereGeometry(2.3, 12, 8), dark, side * 5.4, 63, 15.2); pupil.scale.z = 0.6;
    const shine = put(new THREE.SphereGeometry(0.8, 8, 6), white, 0.8, 0.9, 1.2); pupil.add(shine);
    const cheek = put(new THREE.SphereGeometry(2.4, 10, 8), pink, side * 9.5, 57, 11.6); cheek.scale.set(1.2, 0.7, 0.4);
    body.add(eye, pupil, cheek);
  }
  const flippers: THREE.Group[] = [], feet: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const f = new THREE.Group(); f.position.set(side * 19, 44, 0);
    const wing = put(new THREE.SphereGeometry(9, 14, 10), navy, 0, -12, 0); wing.scale.set(0.36, 1.5, 0.85);
    f.add(wing); flippers.push(f); body.add(f);
    const leg = new THREE.Group(); leg.position.set(side * 8.5, 7, 0);
    const foot = put(new THREE.SphereGeometry(7, 14, 10), orange, 0, -3, 5); foot.scale.set(1, 0.42, 1.6);
    leg.add(foot); feet.push(leg); root.add(leg);
  }
  const scarf = put(new THREE.TorusGeometry(13.5, 4.2, 10, 22), violet, 0, 47, 0); scarf.rotation.x = Math.PI / 2;
  const tails = new THREE.Group(); tails.position.set(6, 46, -13);
  tails.add(put(new THREE.BoxGeometry(6, 18, 2.4), violet, -3, -9, 0), put(new THREE.BoxGeometry(6, 14, 2.4), gold, 4, -7, -1));
  const beanie = put(new THREE.SphereGeometry(15.8, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), violet, 0, 64, 0);
  const brim = put(new THREE.TorusGeometry(15.2, 2.8, 8, 22), gold, 0, 65, 0); brim.rotation.x = Math.PI / 2;
  const pom = put(new THREE.SphereGeometry(5.2, 12, 10), gold, 0, 82, 0);
  body.add(scarf, tails, beanie, brim, pom);
  let x = 0, turn = 0, fall = 0;
  return {
    root,
    x: () => x,
    update(s: DashState, time: number, idle: boolean, dt = 1) {
      const t = time / 1000, run = idle ? t * 5 : s.dist / 15, target = (s.lane - 1) * LANE;
      x += (target - x) * ease(0.3, dt);
      const p = s.air > 0 ? 1 - s.air / DASH.jumpTicks : 0, up = s.air > 0;
      const h = idle ? Math.abs(Math.sin(t * 3)) * 9 : 4 * 64 * p * (1 - p);
      const lean = THREE.MathUtils.clamp((target - x) / LANE, -1, 1);
      turn += ((idle ? 0 : Math.PI) - turn) * ease(0.14, dt);
      fall += ((s.dead ? 1 : 0) - fall) * ease(0.12, dt);
      root.position.set(x, h, 0);
      root.rotation.y = turn - lean * 0.5;
      root.rotation.z = -lean * 0.3;
      body.rotation.z = up ? 0 : Math.sin(run) * 0.14;
      body.rotation.x = (up ? 0.25 : 0.1) + fall * 1.3;
      body.position.y = up ? 0 : Math.abs(Math.sin(run)) * 3;
      feet.forEach((l, i) => { l.rotation.x = up ? -0.7 : Math.sin(run + i * Math.PI) * 0.8; l.visible = fall < 0.5; });
      flippers.forEach((f, i) => { f.rotation.z = (i ? 1 : -1) * (up ? 1.7 + Math.sin(t * 30) * 0.2 : idle ? 0.3 + (i ? Math.max(0, Math.sin(t * 6)) * 1.6 : 0) : 0.3 + Math.abs(Math.sin(run)) * 0.4); });
      tails.rotation.x = (idle ? 0.1 : 0.7) + Math.sin(t * 15) * 0.25;
      pom.position.x = Math.sin(run) * 1.5;
      root.visible = !(s.safe > 0 && !s.dead && Math.floor(time / 70) % 2 === 0);
    },
  };
}

function angryEyes(g: THREE.Group, y: number, z: number, gap: number, size: number) {
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), dark = new THREE.MeshBasicMaterial({ color: 0x0b1020 });
  for (const side of [-1, 1]) {
    const e = put(new THREE.SphereGeometry(size, 10, 8), white, side * gap, y, z); e.scale.z = 0.5;
    const p = put(new THREE.SphereGeometry(size * 0.5, 8, 6), dark, side * gap * 0.92, y - size * 0.1, z + size * 0.45); p.scale.z = 0.5;
    const brow = put(new THREE.BoxGeometry(size * 2.2, size * 0.5, 1), dark, side * gap, y + size * 1.1, z + size * 0.3); brow.rotation.z = -side * 0.5;
    g.add(e, p, brow);
  }
}

export function createDashView(canvas: HTMLCanvasElement): DashView {
  const profile = gameRenderProfile();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: profile.antialias, powerPreference: 'high-performance' });
  const quality = createAdaptiveRenderRatio(renderer, undefined, profile.maxRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(), bg = SKY[0]!.clone();
  const fog = new THREE.Fog(bg.getHex(), 900, 2000);
  scene.background = bg; scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(58, 1, 10, 8000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8fb4e6, 1.7); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-220, 420, 240); scene.add(sun);
  const glow = glowTexture(), track = trackTexture();

  const snow = put(new THREE.PlaneGeometry(7000, 4400), std(0xeaf4ff, { roughness: 0.9 }), 0, -1, -1900); snow.rotation.x = -Math.PI / 2;
  const road = put(new THREE.PlaneGeometry(LANE * 3 + 24, 4000), new THREE.MeshStandardMaterial({ map: track, roughness: 0.35, metalness: 0.1 }), 0, 0, -1800); road.rotation.x = -Math.PI / 2;
  scene.add(snow, road);

  const penguin = buildPenguin();
  const shadow = put(new THREE.CircleGeometry(22, 20), new THREE.MeshBasicMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.6, 0); shadow.rotation.x = -Math.PI / 2;
  scene.add(penguin.root, shadow);

  const pool = (n: number, make: () => THREE.Object3D) => Array.from({ length: n }, () => { const o = make(); o.visible = false; scene.add(o); return o; });
  const snowMat = std(0xf5faff, { roughness: 0.8 }), carrot = std(0xff8a1f, { roughness: 0.4 }), hatMat = std(0xbe123c, { roughness: 0.5 }), stick = std(0x6b4f3a);
  const ballA = new THREE.SphereGeometry(24, 16, 12), ballB = new THREE.SphereGeometry(17, 16, 12), ballC = new THREE.SphereGeometry(12.5, 14, 10);
  const noseGeo = new THREE.ConeGeometry(2.6, 12, 8).rotateX(Math.PI / 2), hatGeo = new THREE.CylinderGeometry(8.5, 8.5, 11, 12), brimGeo = new THREE.CylinderGeometry(13, 13, 2, 14), armGeo = new THREE.CylinderGeometry(1.3, 1.3, 30, 6);
  const snowmen = pool(10, () => {
    const g = new THREE.Group();
    g.add(put(ballA, snowMat, 0, 21, 0), put(ballB, snowMat, 0, 54, 0), put(ballC, snowMat, 0, 78, 0), put(noseGeo, carrot, 0, 77, 16), put(hatGeo, hatMat, 0, 95, 0), put(brimGeo, hatMat, 0, 89, 0));
    for (const side of [-1, 1]) { const a = put(armGeo, stick, side * 26, 62, 0); a.rotation.z = -side * 0.9; g.add(a); }
    angryEyes(g, 81, 10.5, 4.8, 2.6);
    return g;
  });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0891b2, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.92 });
  const spikeA = new THREE.ConeGeometry(17, 82, 6), spikeB = new THREE.ConeGeometry(11, 50, 6);
  const spikes = pool(10, () => {
    const g = new THREE.Group();
    g.add(put(spikeA, iceMat, 0, 41, 0));
    for (const side of [-1, 1]) { const c = put(spikeB, iceMat, side * 18, 24, 2); c.rotation.z = -side * 0.3; g.add(c); }
    angryEyes(g, 30, 13, 5.5, 3.2);
    return g;
  });
  const logMat = std(0x93c5fd, { roughness: 0.25, emissive: 0x1d4ed8, emissiveIntensity: 0.3 }), ringMat = std(0x1e3a8a, { roughness: 0.4 });
  const logGeo = new THREE.CylinderGeometry(15, 15, LANE * 3 + 34, 14).rotateZ(Math.PI / 2), ringGeo = new THREE.TorusGeometry(15.5, 2.2, 8, 16).rotateY(Math.PI / 2);
  const logs = pool(4, () => {
    const g = new THREE.Group(), roll = new THREE.Group(); roll.position.y = 15;
    roll.add(new THREE.Mesh(logGeo, logMat));
    for (const xx of [-LANE * 1.3, -LANE * 0.45, LANE * 0.45, LANE * 1.3]) roll.add(put(ringGeo, ringMat, xx, 0, 0));
    g.add(roll); g.userData['roll'] = roll;
    return g;
  });
  const gemGeo = new THREE.OctahedronGeometry(13), gemMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x2563eb, emissiveIntensity: 0.9, roughness: 0.08, metalness: 0.35, flatShading: true });
  const gems = pool(18, () => { const g = new THREE.Group(), m = put(gemGeo, gemMat, 0, 32, 0); m.scale.set(0.8, 1.2, 0.8); g.add(m); return g; });
  const hs = new THREE.Shape(); hs.moveTo(0, -12); hs.bezierCurveTo(-22, 4, -12, 20, 0, 8); hs.bezierCurveTo(12, 20, 22, 4, 0, -12);
  const heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 6, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 2 }).translate(0, 0, -3);
  const heartMat = std(0xfb2c5a, { emissive: 0xbe123c, emissiveIntensity: 0.8, roughness: 0.25 });
  const hearts = pool(3, () => { const g = new THREE.Group(); g.add(put(heartGeo, heartMat, 0, 36, 0)); return g; });
  const pools: THREE.Object3D[][] = [snowmen, logs, gems, hearts, spikes];

  // Roadside pines and far mountains repeat every PERIOD, so the track never runs out of scenery.
  const PERIOD = 2400, pineMat = std(0x157a5b, { roughness: 0.8 }), capMat = std(0xffffff, { roughness: 0.9 });
  const pineA = new THREE.ConeGeometry(46, 90, 8), pineB = new THREE.ConeGeometry(34, 74, 8), pineC = new THREE.ConeGeometry(17, 34, 8);
  const pines = Array.from({ length: 18 }, (_, i) => {
    const g = new THREE.Group(), k = 0.7 + rnd(i + 3) * 0.9;
    g.add(put(pineA, pineMat, 0, 50, 0), put(pineB, pineMat, 0, 104, 0), put(pineC, capMat, 0, 136, 0));
    g.scale.setScalar(k); g.position.x = (i % 2 ? 1 : -1) * (230 + rnd(i + 20) * 330);
    g.userData['z'] = rnd(i + 40) * PERIOD; scene.add(g); return g;
  });
  const peakMat = new THREE.MeshBasicMaterial({ color: 0xcfdcff, fog: false });
  const peaks = Array.from({ length: 6 }, (_, i) => { const m = put(new THREE.ConeGeometry(520 + rnd(i) * 300, 520 + rnd(i + 9) * 380, 5), peakMat, -1700 + i * 680, 200, -3300 - rnd(i + 4) * 300); m.rotation.y = rnd(i + 2) * 3; scene.add(m); return m; });

  // Falling snow and sparks: recycled additive points.
  const F = 150, flake = new Float32Array(F * 3);
  for (let i = 0; i < F; i++) { flake[i * 3] = -420 + rnd(i) * 840; flake[i * 3 + 1] = rnd(i + 200) * 420; flake[i * 3 + 2] = 260 - rnd(i + 400) * 1300; }
  const flakeGeo = new THREE.BufferGeometry(); flakeGeo.setAttribute('position', new THREE.BufferAttribute(flake, 3));
  const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ map: glow, color: 0xffffff, size: 9, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  flakes.frustumCulled = false; scene.add(flakes);
  const N = 200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sparkGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: glow, size: 15, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  let next = 0; const tint = new THREE.Color();

  let camDist = 440, camX = 0, quake = 0, lastTime = 0, frame = 0, px = 0, py = 0;
  const resize = () => {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 640;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Far enough back that all three lanes fit across the screen at the penguin.
    camDist = THREE.MathUtils.clamp(150 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect), 250, 640);
    camera.updateProjectionMatrix();
    fog.near = camDist + 700; fog.far = camDist + DRAW;
  };
  resize();

  return {
    resize,
    shake() { quake = 1; },
    burst(n, colors, power) {
      for (let k = 0; k < n; k++) {
        const i = next; next = (next + 1) % N;
        const a = rnd(frame * 7 + k * 13.37) * Math.PI * 2, v = power * (0.35 + rnd(frame * 3 + k * 5.1));
        pos[i * 3] = px; pos[i * 3 + 1] = py + 34; pos[i * 3 + 2] = -6;
        vel[i * 3] = Math.cos(a) * v; vel[i * 3 + 1] = Math.abs(Math.sin(a)) * v + power * 0.4; vel[i * 3 + 2] = (rnd(k * 3.3 + frame) - 0.3) * v;
        life[i] = 24 + rnd(k * 9.7 + frame) * 24;
        tint.set(colors[k % colors.length] ?? 0xffffff); col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b;
      }
    },
    draw(s, time, idle) {
      quality.frame(time);
      frame += 1;
      const dt = Math.min(3, (time - lastTime) / 16.67 || 1); lastTime = time;
      penguin.update(s, time, idle, dt);
      px = penguin.x(); py = penguin.root.position.y;
      shadow.position.x = px; shadow.scale.setScalar(1 - Math.min(0.5, py / 160));
      const offset = track.offset; offset.y = (s.dist / 100) % 1;

      const used = [0, 0, 0, 0, 0];
      for (const it of s.items) {
        if (it.gone) continue;
        const dz = it.z - s.dist;
        if (dz > DRAW) break;
        if (dz < -220) continue;
        const o = pools[it.kind]?.[used[it.kind] ?? 0];
        if (!o) continue;
        used[it.kind]! += 1;
        o.visible = true; o.position.set(it.lane < 0 ? 0 : (it.lane - 1) * LANE, 0, -dz);
        if (it.kind === 2) { o.rotation.y = time / 300 + it.id; o.position.y = Math.sin(time / 260 + it.id) * 4; }
        else if (it.kind === 3) { o.rotation.y = time / 400; const k = 1 + Math.sin(time / 140) * 0.1; o.scale.setScalar(k); }
        else if (it.kind === 1) { const roll = o.userData['roll'] as THREE.Object3D | undefined; if (roll) roll.rotation.x = time / 260; }
        else { o.rotation.z = Math.sin(time / 300 + it.id) * 0.06; const k = 1 + Math.sin(time / 220 + it.id) * 0.04; o.scale.set(1, k, 1); }
      }
      pools.forEach((list, kind) => { for (let i = used[kind] ?? 0; i < list.length; i++) list[i]!.visible = false; });

      for (const g of pines) { const z = ((((g.userData['z'] as number) - s.dist) % PERIOD) + PERIOD) % PERIOD; g.position.z = 260 - z; }
      const speed = idle ? 1.5 : s.dead || s.won ? 0 : s.speed;
      for (let i = 0; i < F; i++) {
        flake[i * 3 + 1]! -= (1.6 + (i % 5) * 0.4) * dt; flake[i * 3 + 2]! += speed * 0.8 * dt; flake[i * 3]! += Math.sin(time / 900 + i) * 0.3 * dt;
        if (flake[i * 3 + 1]! < 0) flake[i * 3 + 1] = 420;
        if (flake[i * 3 + 2]! > 300) flake[i * 3 + 2]! -= 1300;
      }
      flakeGeo.attributes['position']!.needsUpdate = true;
      for (let i = 0; i < N; i++) {
        if (life[i]! <= 0) { pos[i * 3 + 1] = -99999; continue; }
        life[i]! -= dt; pos[i * 3]! += vel[i * 3]! * dt; pos[i * 3 + 1]! += vel[i * 3 + 1]! * dt; pos[i * 3 + 2]! += (vel[i * 3 + 2]! + speed) * dt; vel[i * 3 + 1]! -= 0.12 * dt;
        const fade = Math.pow(0.955, dt); col[i * 3]! *= fade; col[i * 3 + 1]! *= fade; col[i * 3 + 2]! *= fade;
      }
      sparkGeo.attributes['position']!.needsUpdate = true; sparkGeo.attributes['color']!.needsUpdate = true;

      const zone = Math.min(SKY.length - 1.001, Math.max(0, s.dist / GOAL_Z) * (SKY.length - 1)), zi = Math.floor(zone);
      bg.copy(SKY[zi]!).lerp(SKY[zi + 1]!, zone - zi); fog.color.copy(bg);
      peakMat.color.copy(bg).lerp(tint.set(0xffffff), 0.45);
      const night = zone / (SKY.length - 1); hemi.intensity = 1.7 - night * 0.55; sun.intensity = 1.6 - night * 0.7;
      peaks.forEach((m, i) => { m.position.x = -1700 + i * 680 - camX * 0.3; });

      quake *= Math.pow(0.88, dt);
      camX += (px * 0.5 - camX) * Math.min(1, 0.12 * dt);
      const jx = quake > 0.02 ? (rnd(frame) - 0.5) * quake * 22 : 0, jy = quake > 0.02 ? (rnd(frame + 5) - 0.5) * quake * 16 : 0;
      camera.position.set(camX + jx, camDist * 0.5 + 24 + jy, camDist * 0.86);
      camera.lookAt(camX * 0.7, 44, -camDist * 0.95);
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
      });
      glow.dispose(); track.dispose(); renderer.dispose();
    },
  };
}
