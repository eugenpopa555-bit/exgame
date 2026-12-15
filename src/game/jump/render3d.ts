import * as THREE from 'three';
import { JUMP, JUMP_GOAL, type JumpState } from './sim';
import { createAdaptiveRenderRatio, gameRenderProfile } from '../render-quality';
import { ease } from '../render-blend';

const grey = new THREE.Color(0x64748b);

/** Draws the rules' state in 3D. Nothing here feeds back into the rules. */
export type JumpView = {
  draw(s: JumpState, time: number, idle: boolean): void;
  burst(x: number, y: number, n: number, colors: number[], power: number): void;
  resize(): void;
  dispose(): void;
};

/** How much bigger the flame is drawn than its foothold in the rules. */
const SIZE = 1.25;
const W = JUMP.width, GOAL_Y = JUMP_GOAL * JUMP.unitsPerPoint;
const SKY = [0x2a1070, 0x12306e, 0x0b4a5a, 0x4a1458, 0x08081c].map((c) => new THREE.Color(c));

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

function teardrop(points: [number, number][]) { return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 24); }

function buildFlame(glow: THREE.Texture) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const outerMat = new THREE.MeshStandardMaterial({ color: 0xff7417, emissive: 0xff3d00, emissiveIntensity: 0.85, roughness: 0.45 });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa800, emissiveIntensity: 1.1, roughness: 0.4 });
  const limbMat = new THREE.MeshStandardMaterial({ color: 0xff6410, emissive: 0xe03a00, emissiveIntensity: 0.6, roughness: 0.5 });
  const handMat = new THREE.MeshStandardMaterial({ color: 0xffc04d, emissive: 0xff8a00, emissiveIntensity: 0.8, roughness: 0.4 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x6d28d9, emissive: 0x3b0f9e, emissiveIntensity: 0.5, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b0b2e, roughness: 0.3 });
  const outer = new THREE.Mesh(teardrop([[0, 0], [8, 1], [13, 5], [15.5, 11], [15, 17], [12.5, 23], [9, 29], [5.5, 34], [2.4, 39], [0, 44]]), outerMat);
  const core = new THREE.Mesh(teardrop([[0, 0], [6, 1], [9.5, 5], [10.5, 10], [9, 16], [6, 22], [3, 27], [0, 31]]), coreMat);
  core.position.set(0, 2, 6.5);
  const tongues: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(4.2, 15, 12), outerMat);
    t.position.set(side * 8.5, 30, -1); t.rotation.z = -side * 0.35; tongues.push(t); body.add(t);
  }
  body.add(outer, core);
  const pupils: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 12), white);
    eye.position.set(side * 5.6, 15, 13.2); eye.scale.set(1, 1.15, 0.7);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 10), dark);
    pupil.position.set(side * 5.6, 15, 16); pupil.scale.set(1, 1.1, 0.6); pupils.push(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), white);
    shine.position.set(0.8, 0.9, 1.2); pupil.add(shine);
    body.add(eye, pupil);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 10), dark);
  mouth.position.set(0, 8.2, 15.6); mouth.scale.set(1.2, 0.5, 0.5); body.add(mouth);
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.55 }));
    cheek.position.set(side * 10, 10.5, 12.4); cheek.scale.set(1.2, 0.7, 0.4); body.add(cheek);
  }
  const arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 13.5, 14, 3);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(2.5, 8, 4, 10), limbMat); upper.position.y = -5.5;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(3.9, 14, 10), handMat); hand.position.y = -11.5;
    arm.add(upper, hand); arms.push(arm); body.add(arm);
    const leg = new THREE.Group(); leg.position.set(side * 6, 2, 1);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(2.7, 5, 4, 10), limbMat); shin.position.y = -4;
    const boot = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), bootMat); boot.position.set(0, -8.4, 1.8); boot.scale.set(1.05, 0.72, 1.45);
    leg.add(shin, boot); legs.push(leg); root.add(leg);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff8a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(130, 130, 1); halo.position.set(0, 22, -12); root.add(halo);
  body.position.y = 11; legs.forEach((l) => { l.position.y += 11; });
  const mats = [outerMat, coreMat, limbMat, handMat];
  let squash = 0, lean = 0, out = 0;
  return {
    root,
    kick() { squash = 1; },
    update(s: JumpState, time: number, idle: boolean, dt = 1) {
      const t = time / 1000, vy = idle ? Math.sin(t * 3) * 3 : s.vy;
      squash *= Math.pow(0.86, dt);
      const stretch = THREE.MathUtils.clamp(vy / 60, -0.12, 0.2) - squash * 0.3;
      body.scale.set(1 - stretch * 0.6, 1 + stretch + Math.sin(t * 13) * 0.03, 1 - stretch * 0.6);
      lean += (THREE.MathUtils.clamp(-s.vx * 0.05, -0.32, 0.32) - lean) * ease(0.2, dt);
      root.rotation.z = lean;
      root.rotation.y = THREE.MathUtils.clamp(s.vx * 0.07, -0.5, 0.5);
      tongues.forEach((m, i) => { m.rotation.z = (i ? -1 : 1) * 0.35 + Math.sin(t * 11 + i * 2) * 0.22; m.scale.y = 1 + Math.sin(t * 17 + i) * 0.18; });
      outer.rotation.y = t * 1.5;
      // Arms fly up while falling and tuck down on the way up; legs pull in on the way up and reach for the step coming down.
      const up = THREE.MathUtils.clamp(-vy / 9, -0.6, 1);
      arms.forEach((a, i) => { const side = i ? 1 : -1; a.rotation.z = side * (0.55 + up * 1.75 + Math.sin(t * 16 + i) * 0.12); a.rotation.x = Math.sin(t * 9 + i * 3) * 0.2; });
      legs.forEach((l, i) => { const side = i ? 1 : -1; l.rotation.z = side * (0.12 + Math.max(0, -up) * 0.5); l.rotation.x = up > 0 ? -0.25 * up + Math.sin(t * 14 + i * 3.1) * 0.25 : 0.9 * -up; l.position.y = 13 + Math.max(0, -up) * 3; });
      pupils.forEach((p, i) => { p.position.x = (i ? 1 : -1) * 5.6 + THREE.MathUtils.clamp(s.vx * 0.22, -1.3, 1.3); p.position.y = 15 + THREE.MathUtils.clamp(vy * 0.12, -1.2, 1.2); });
      mouth.scale.y = vy < -4 ? 1.25 : 0.5; mouth.scale.x = vy < -4 ? 0.9 : 1.2;
      halo.material.opacity = 0.45 + Math.sin(t * 9) * 0.08;
      // A soaked flame goes grey and shrinks away.
      out += ((s.dead ? 1 : 0) - out) * (s.dead ? ease(0.08, dt) : 1);
      if (s.dead && s.soaked) { mats.forEach((m) => { m.emissiveIntensity *= Math.pow(0.9, dt); m.color.lerp(grey, ease(0.08, dt)); }); halo.material.opacity *= 1 - out; }
      root.scale.setScalar(SIZE * (1 - out * (s.soaked ? 0.75 : 0.2)));
    },
    reset() {
      out = 0; squash = 0; root.scale.setScalar(SIZE);
      outerMat.color.set(0xff7417); outerMat.emissiveIntensity = 0.85; coreMat.color.set(0xffd23f); coreMat.emissiveIntensity = 1.1;
      limbMat.color.set(0xff6410); limbMat.emissiveIntensity = 0.6; handMat.color.set(0xffc04d); handMat.emissiveIntensity = 0.8;
    },
  };
}

export function waterDropMaterial() {
  // Physical transmission redraws the whole scene a second time on every frame.
  return new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.18, transparent: true, opacity: 0.9, emissive: 0x0369a1, emissiveIntensity: 0.5 });
}

export function createJumpView(canvas: HTMLCanvasElement): JumpView {
  const profile = gameRenderProfile();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: profile.antialias, powerPreference: 'high-performance' });
  const quality = createAdaptiveRenderRatio(renderer, undefined, profile.maxRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(), bg = new THREE.Color(SKY[0]);
  const fog = new THREE.Fog(bg, 500, 1500);
  scene.background = bg; scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 6000);
  scene.add(new THREE.HemisphereLight(0xdcd0ff, 0x1e1b4b, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-120, 260, 300); scene.add(sun);
  const glow = glowTexture();

  const flame = buildFlame(glow), twin = buildFlame(glow);
  const lamp = new THREE.PointLight(0xff8a2a, 70, 300, 1); lamp.position.set(0, 24, 40); flame.root.add(lamp);
  scene.add(flame.root, twin.root);

  // Steps: a rounded bar with a lighter top; the kind picks the colours and the extras.
  const barGeo = new THREE.CapsuleGeometry(7, 58, 6, 14).rotateZ(Math.PI / 2), topGeo = new THREE.CapsuleGeometry(3.6, 58, 4, 12).rotateZ(Math.PI / 2);
  const kinds = ([[0x6d28d9, 0xc4b5fd], [0x1d4ed8, 0x7dd3fc], [0x6b4f3a, 0xa8876b], [0xd97706, 0xfde68a], [0xbae6fd, 0xffffff]] as [number, number][]).map(([a, b], i) => ({
    bar: new THREE.MeshStandardMaterial({ color: a, roughness: 0.4, metalness: i === 3 ? 0.5 : 0.1, emissive: a, emissiveIntensity: 0.25, transparent: i === 4, opacity: i === 4 ? 0.82 : 1 }),
    top: new THREE.MeshStandardMaterial({ color: b, roughness: 0.25, emissive: b, emissiveIntensity: 0.3, transparent: i === 4, opacity: i === 4 ? 0.9 : 1 }),
  }));
  const springMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.8, roughness: 0.2, emissive: 0xfde68a, emissiveIntensity: 0.4 });
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x2a1a10 });
  const steps = Array.from({ length: 40 }, () => {
    const g = new THREE.Group(), bar = new THREE.Mesh(barGeo), top = new THREE.Mesh(topGeo);
    bar.position.y = -7; top.position.set(0, -3.2, 2.5);
    const spring = new THREE.Group();
    for (let i = 0; i < 3; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 1.3, 8, 16), springMat); ring.rotation.x = Math.PI / 2; ring.position.y = 2 + i * 3.4; spring.add(ring); }
    const crack = new THREE.Group();
    for (const [x, r] of [[-9, 0.5], [6, -0.4], [15, 0.7]] as const) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 1), crackMat); c.position.set(x, -6, 7.2); c.rotation.z = r; crack.add(c); }
    g.add(bar, top, spring, crack); g.visible = false; scene.add(g);
    return { g, bar, top, spring, crack };
  });

  const dropMat = waterDropMaterial();
  const dropGeo = teardrop([[0, -14], [8, -12], [13, -6], [14, 0], [11, 7], [6, 14], [2.5, 19], [0, 23]]);
  const eyeW = new THREE.MeshBasicMaterial({ color: 0xffffff }), eyeB = new THREE.MeshBasicMaterial({ color: 0x0b1020 });
  const drops = Array.from({ length: 8 }, () => {
    const g = new THREE.Group(); g.add(new THREE.Mesh(dropGeo, dropMat));
    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(3.4, 10, 8), eyeW); e.position.set(side * 5, -1, 12); e.scale.z = 0.5;
      const p = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 6), eyeB); p.position.set(side * 4.6, -1.4, 13.6); p.scale.z = 0.5;
      const brow = new THREE.Mesh(new THREE.BoxGeometry(6, 1.3, 1), eyeB); brow.position.set(side * 5, 3.6, 13); brow.rotation.z = -side * 0.45;
      g.add(e, p, brow);
    }
    g.visible = false; scene.add(g); return g;
  });

  // Far scenery: stars and slowly turning diamonds, repeated every PERIOD so the climb never runs out of sky.
  const PERIOD = 1800, rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const starPos = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) { starPos[i * 3] = -260 + rnd(i) * (W + 520); starPos[i * 3 + 1] = rnd(i + 900) * PERIOD; starPos[i * 3 + 2] = -160 - rnd(i + 1800) * 520; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ map: glow, color: 0xffffff, size: 9, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const sky = [new THREE.Points(starGeo, starMat), new THREE.Points(starGeo, starMat)];
  const gemGeo = new THREE.OctahedronGeometry(16), gemMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x2563eb, emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.3, flatShading: true, transparent: true, opacity: 0.55, fog: false });
  const gems: THREE.Mesh[] = [];
  sky.forEach((layer) => {
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(gemGeo, gemMat); m.position.set(-120 + rnd(i + 40) * (W + 240), rnd(i + 70) * PERIOD, -150 - rnd(i + 99) * 160); m.scale.set(0.7, 1.15, 0.7).multiplyScalar(0.6 + rnd(i + 5));
      layer.add(m); gems.push(m);
    }
    scene.add(layer);
  });
  // The prize waits at the top.
  const prize = new THREE.Group();
  const big = new THREE.Mesh(new THREE.OctahedronGeometry(46), new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1, roughness: 0.05, metalness: 0.4, flatShading: true }));
  big.scale.set(0.8, 1.2, 0.8);
  const shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x7dd3fc, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); shine.scale.set(360, 360, 1);
  prize.add(shine, big); prize.position.set(W / 2, GOAL_Y + 120, -20); scene.add(prize);

  // Sparks: one buffer of additive points, recycled.
  const N = 220, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sparkGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: glow, size: 13, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  let next = 0; const tint = new THREE.Color();
  const emit = (x: number, y: number, vx: number, vy: number, color: number, ttl: number) => {
    const i = next; next = (next + 1) % N;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = 14; vel[i * 3] = vx; vel[i * 3 + 1] = vy; life[i] = ttl;
    tint.set(color); col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b;
  };

  let camY = 200, viewH = 640, lastTick = -1, lastTime = 0, frame = 0, trail = 0, puff = 0;
  const resize = () => {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 640;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; viewH = (W + 8) / camera.aspect;
    camera.position.z = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(15));
    camera.updateProjectionMatrix();
    // Fog only tints the far scenery, never the steps or the flame.
    fog.near = camera.position.z + 120; fog.far = camera.position.z + 1100;
  };
  resize();

  return {
    resize,
    burst(x, y, n, colors, power) {
      for (let i = 0; i < n; i++) {
        const a = rnd(frame * 7 + i * 13.37) * Math.PI * 2, v = power * (0.35 + rnd(frame * 3 + i * 5.1));
        emit(x, y, Math.cos(a) * v, Math.sin(a) * v + power * 0.3, colors[i % colors.length] ?? 0xffffff, 26 + rnd(i * 9.7 + frame) * 26);
      }
    },
    draw(s, time, idle) {
      quality.frame(time);
      frame += 1;
      const dt = Math.min(3, (time - lastTime) / 16.67 || 1); lastTime = time;
      if (s.tick < lastTick) { flame.reset(); twin.reset(); camY = s.cam + viewH / 2; }
      if (s.hit === 1 || s.hit === 2 || s.hit === 4) { if (s.tick !== lastTick) { flame.kick(); twin.kick(); } }
      lastTick = s.tick;
      const bob = idle ? Math.abs(Math.sin(time / 260)) * 26 : 0, fy = s.y + bob;
      flame.root.position.set(s.x, fy, 0); flame.update(s, time, idle, dt);
      const near = s.x < 26 ? W : s.x > W - 26 ? -W : 0;
      twin.root.visible = near !== 0;
      if (near) { twin.root.position.set(s.x + near, fy, 0); twin.update(s, time, idle, dt); }
      // One ember every two rule steps, whatever the screen refresh rate.
      trail += dt;
      if (trail >= 2) { trail %= 2; puff += 1; if (!s.dead) emit(s.x + (rnd(frame) - 0.5) * 16, fy + 30 + rnd(frame + 3) * 12, (rnd(frame + 7) - 0.5) * 0.8, 0.6 + rnd(frame + 9), puff % 2 ? 0xffb020 : 0xff5a1f, 22); }

      let n = 0;
      for (const p of s.platforms) {
        if (p.gone || p.y > s.cam + viewH + 40) continue;
        const m = steps[n++]; if (!m) break;
        const k = kinds[p.kind] ?? kinds[0]!;
        m.g.visible = true; m.g.position.set(p.x, p.y, 0); m.g.scale.x = p.w / 72;
        m.bar.material = k.bar; m.top.material = k.top;
        m.spring.visible = p.kind === 3; m.spring.scale.x = 72 / p.w; m.crack.visible = p.kind === 2;
        m.g.position.y += p.kind === 4 ? Math.sin(time / 420 + p.id) * 2.5 : 0;
        m.g.rotation.z = p.kind === 2 ? Math.sin(time / 300 + p.id) * 0.04 : 0;
      }
      for (let i = n; i < steps.length; i++) steps[i]!.g.visible = false;
      n = 0;
      for (const o of s.drops) {
        if (o.gone) continue;
        const g = drops[n++]; if (!g) break;
        g.visible = true; g.position.set(o.x, o.y + Math.sin(time / 240 + o.id) * 3, 4); g.rotation.z = Math.sin(time / 300 + o.id) * 0.18;
        const sq = 1 + Math.sin(time / 180 + o.id) * 0.06; g.scale.set(sq, 2 - sq, sq);
      }
      for (let i = n; i < drops.length; i++) drops[i]!.visible = false;

      for (let i = 0; i < N; i++) {
        if (life[i]! <= 0) { pos[i * 3 + 1] = -99999; continue; }
        life[i]! -= dt; pos[i * 3]! += vel[i * 3]! * dt; pos[i * 3 + 1]! += vel[i * 3 + 1]! * dt; vel[i * 3 + 1]! -= 0.05 * dt;
        const fade = Math.pow(0.955, dt); col[i * 3]! *= fade; col[i * 3 + 1]! *= fade; col[i * 3 + 2]! *= fade;
      }
      sparkGeo.attributes['position']!.needsUpdate = true; sparkGeo.attributes['color']!.needsUpdate = true;

      // The camera never looks below the line where the flame is lost.
      const target = s.cam - 6 + viewH / 2;
      camY += (target - camY) * (idle ? 1 : Math.min(1, 0.18 * dt));
      camera.position.set(W / 2, camY, camera.position.z); camera.lookAt(W / 2, camY, 0);
      const zone = Math.min(SKY.length - 1.001, (s.top / GOAL_Y) * (SKY.length - 1)), zi = Math.floor(zone);
      bg.copy(SKY[zi]!).lerp(SKY[zi + 1]!, zone - zi);
      const base = Math.floor((camY - viewH) / PERIOD) * PERIOD;
      sky[0]!.position.y = base; sky[1]!.position.y = base + PERIOD;
      for (let i = 0; i < gems.length; i++) { gems[i]!.rotation.y = time / 900 + i; }
      big.rotation.y = time / 500; prize.position.y = GOAL_Y + 120 + Math.sin(time / 400) * 8;
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
      });
      glow.dispose(); renderer.dispose();
    },
  };
}
