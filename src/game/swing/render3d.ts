import * as THREE from 'three';
import { SWING, SWING_GOAL, swingTarget, type SwingItem, type SwingState } from './sim';
import { createAdaptiveRenderRatio, gameRenderProfile } from '../render-quality';
import { ease } from '../render-blend';

/** Draws the rules' state in 3D. Nothing here feeds back into the rules. */
export type SwingView = {
  draw(s: SwingState, time: number, idle: boolean): void;
  burst(n: number, colors: number[], power: number): void;
  shake(): void;
  resize(): void;
  dispose(): void;
};

const GOAL_X = SWING_GOAL * SWING.unitsPerPoint, DRAW = 1500;
const SKY = [0x1b0f4d, 0x2a0f5e, 0x4a0f52, 0x10143f, 0x05051a].map((c) => new THREE.Color(c));
const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const UP = new THREE.Vector3(0, 1, 0);

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

/** The dragon is built facing +x with its head up (+y); the root sits at its body centre. */
function buildDragon(glow: THREE.Texture) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); body.rotation.y = -0.5;
  const violet = std(0x8b5cf6, { roughness: 0.4, emissive: 0x4c1d95, emissiveIntensity: 0.35 }), light = std(0xb79bff, { roughness: 0.45, emissive: 0x5b21b6, emissiveIntensity: 0.25 });
  const cream = std(0xffedd0, { roughness: 0.5 }), gold = std(0xfbbf24, { roughness: 0.3, metalness: 0.2, emissive: 0xb45309, emissiveIntensity: 0.45 });
  const white = std(0xffffff, { roughness: 0.3 }), dark = std(0x140a2e, { roughness: 0.25 }), pink = std(0xec4899, { roughness: 0.5, emissive: 0x9d174d, emissiveIntensity: 0.5 });
  const fire = new THREE.MeshBasicMaterial({ color: 0xff9a1f });
  const torso = put(new THREE.SphereGeometry(17, 20, 16), violet, 0, -6, 0); torso.scale.set(1, 1.15, 0.95);
  const belly = put(new THREE.SphereGeometry(13, 18, 14), cream, 6, -8, 0); belly.scale.set(0.75, 1, 0.8);
  const head = put(new THREE.SphereGeometry(17, 22, 18), violet, 6, 19, 0);
  const snout = put(new THREE.SphereGeometry(9.5, 16, 12), light, 20, 14, 0); snout.scale.set(1.1, 0.8, 0.95);
  const smile = put(new THREE.TorusGeometry(5, 1, 6, 12, Math.PI), dark, 23, 12, 0); smile.rotation.set(Math.PI, Math.PI / 2, 0);
  body.add(torso, belly, head, snout, smile);
  const wings: THREE.Group[] = [], arms: THREE.Group[] = [], legs: THREE.Group[] = [];
  const ws = new THREE.Shape(); ws.moveTo(0, 0); ws.lineTo(-10, 22); ws.lineTo(-22, 14); ws.lineTo(-30, 20); ws.lineTo(-34, 2); ws.lineTo(-20, -6); ws.closePath();
  const wingGeo = new THREE.ShapeGeometry(ws), wingMat = std(0xfb923c, { side: THREE.DoubleSide, emissive: 0xc2410c, emissiveIntensity: 0.5, roughness: 0.5 });
  for (const side of [-1, 1]) {
    const eye = put(new THREE.SphereGeometry(5.6, 14, 12), white, 15.5, 22, side * 9.5); eye.scale.set(0.8, 1.1, 0.8);
    const pupil = put(new THREE.SphereGeometry(3.3, 12, 10), dark, 18.6, 22, side * 11.2);
    pupil.add(put(new THREE.SphereGeometry(1.1, 8, 6), white, 1.6, 1.4, side * 1.2));
    const horn = put(new THREE.ConeGeometry(4.2, 16, 10), gold, -1, 35, side * 8); horn.rotation.set(side * 0.25, 0, 0.55);
    const nostril = put(new THREE.SphereGeometry(1.1, 6, 6), dark, 28.5, 16, side * 3);
    body.add(eye, pupil, horn, nostril);
    const w = new THREE.Group(); w.position.set(-8, 6, side * 11); w.add(new THREE.Mesh(wingGeo, wingMat)); wings.push(w); body.add(w);
    const a = new THREE.Group(); a.position.set(9, 3, side * 13);
    a.add(put(new THREE.CapsuleGeometry(3.6, 11, 4, 10), violet, 0, 8, 0), put(new THREE.SphereGeometry(4.6, 10, 8), light, 0, 16, 0));
    arms.push(a); body.add(a);
    const l = new THREE.Group(); l.position.set(-1, -22, side * 8.5);
    const foot = put(new THREE.SphereGeometry(6.5, 12, 10), violet, 3, -3, 0); foot.scale.set(1.4, 0.8, 1);
    l.add(foot, put(new THREE.SphereGeometry(3, 8, 6), gold, 11, -4, 0)); legs.push(l); body.add(l);
  }
  for (let i = 0; i < 3; i++) { const sp = put(new THREE.ConeGeometry(3.2, 9, 6), gold, -13 - i * 1.5, 10 - i * 9, 0); sp.rotation.z = 1.1 + i * 0.25; body.add(sp); }
  const tail = new THREE.Group(); tail.position.set(-12, -14, 0);
  const segs = [0, 1, 2, 3, 4].map((i) => { const m = put(new THREE.SphereGeometry(9 - i * 1.5, 10, 8), violet, -i * 8, i * 1.2, 0); tail.add(m); return m; });
  const flame = put(new THREE.ConeGeometry(5.5, 16, 8), fire, -40, 6, 0); flame.rotation.z = 1.2; tail.add(flame);
  body.add(tail);
  const scarf = put(new THREE.TorusGeometry(11.5, 3.4, 10, 20), pink, 4, 6, 0); scarf.rotation.x = Math.PI / 2;
  const ends = new THREE.Group(); ends.position.set(-6, 6, -9);
  ends.add(put(new THREE.BoxGeometry(22, 6, 1.8), pink, -11, 0, 0), put(new THREE.BoxGeometry(17, 5, 1.8), gold, -9, -5, -1.5));
  body.add(scarf, ends);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff8a1f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  aura.scale.setScalar(220); root.add(aura);
  let tilt = 0, rage = 0, reach = 0;
  return {
    root,
    /** `rope` is the world angle from the dragon to the crystal it hangs from, or null when flying. */
    update(s: SwingState, time: number, idle: boolean, rope: number | null, dt = 1) {
      const t = time / 1000, fury = s.fury > 0;
      const want = rope !== null ? rope - Math.PI / 2 : fury ? -0.2 : idle ? 0 : THREE.MathUtils.clamp(Math.atan2(s.vy, Math.max(4, s.vx)) * 0.7, -1, 1) - 0.25;
      let d = want - tilt; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      tilt += d * ease(0.25, dt); rage += ((fury ? 1 : 0) - rage) * ease(0.12, dt); reach += ((rope !== null ? 1 : 0) - reach) * ease(0.3, dt);
      root.position.set(s.x, s.y + (idle ? Math.sin(t * 3) * 6 : 0), 0);
      root.rotation.z = tilt; root.scale.setScalar(1.65 + rage * 0.5);
      body.rotation.x = fury ? Math.sin(t * 18) * 0.35 : 0;
      const flap = fury ? Math.sin(t * 40) * 0.5 : rope !== null ? 0.5 + Math.sin(t * 6) * 0.12 : Math.sin(t * 22) * 0.9;
      wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (0.5 + flap); });
      arms.forEach((a, i) => { a.rotation.z = (1 - reach) * (-1.9 + Math.sin(t * 9 + i * 2) * 0.3); a.rotation.x = (i ? 1 : -1) * reach * 0.45; });
      legs.forEach((l, i) => { l.rotation.z = rope !== null ? Math.sin(t * 5 + i * 2) * 0.35 : -0.6 + Math.sin(t * 12 + i * 3) * 0.3; });
      segs.forEach((m, i) => { m.position.y = i * 1.2 + Math.sin(t * 8 - i * 0.7) * i * 1.3; });
      flame.position.y = 6 + Math.sin(t * 8 - 3.5) * 6; flame.scale.setScalar(1 + Math.sin(t * 30) * 0.2 + rage);
      tail.rotation.z = rope !== null ? 0.2 : -0.25;
      ends.rotation.z = Math.sin(t * 14) * 0.25; ends.rotation.y = Math.sin(t * 9) * 0.3;
      (aura.material as THREE.SpriteMaterial).opacity = rage * (0.7 + Math.sin(t * 30) * 0.15);
      root.visible = !(s.safe > 0 && !s.dead && s.fury === 0 && Math.floor(time / 70) % 2 === 0);
      return tilt;
    },
  };
}

export function createSwingView(canvas: HTMLCanvasElement): SwingView {
  const profile = gameRenderProfile();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: profile.antialias, powerPreference: 'high-performance' });
  const quality = createAdaptiveRenderRatio(renderer, undefined, profile.maxRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(), bg = SKY[0]!.clone();
  const fog = new THREE.Fog(bg.getHex(), 1500, 5200);
  scene.background = bg; scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(50, 1, 20, 9000);
  scene.add(new THREE.HemisphereLight(0xd8c8ff, 0x7a1d8f, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-200, 500, 600); scene.add(sun);
  const glow = glowTexture(), tint = new THREE.Color();
  const sprite = (color: number, size: number, opacity = 0.8) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.setScalar(size); return sp; };

  // The abyss: a glowing sea far below with rising embers.
  const abyssMat = new THREE.MeshBasicMaterial({ color: 0x86198f });
  const abyss = put(new THREE.PlaneGeometry(9000, 5000), abyssMat, 0, -70, -1500); abyss.rotation.x = -Math.PI / 2;
  const haze = new THREE.Group();
  for (let i = 0; i < 9; i++) { const sp = sprite(i % 2 ? 0xf0abfc : 0xd946ef, 620 + rnd(i) * 300, 0.3); sp.position.set(-1600 + i * 400, -60, -300 - rnd(i + 7) * 500); haze.add(sp); }
  const moon = put(new THREE.CircleGeometry(190, 40), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false }), 0, 1150, -3000);
  const moonGlow = sprite(0xffe9a8, 1300, 0.45); moonGlow.position.set(0, 1150, -3010);
  scene.add(abyss, haze, moon, moonGlow);

  // Floating islands repeat every PERIOD, in two depths, so the sky never runs out of scenery.
  const PERIOD = 6400, rock = std(0x3b1d73, { roughness: 0.9, flatShading: true }), grass = std(0x34d399, { roughness: 0.8, emissive: 0x065f46, emissiveIntensity: 0.4 }), lamp = new THREE.MeshBasicMaterial({ color: 0xfde68a, fog: false });
  const islands = Array.from({ length: 10 }, (_, i) => {
    const g = new THREE.Group(), k = 0.8 + rnd(i + 3) * 1.4, far = i % 2 === 0;
    const base = put(new THREE.ConeGeometry(120, 210, 7), rock, 0, -105, 0); base.rotation.x = Math.PI;
    g.add(base, put(new THREE.CylinderGeometry(124, 118, 22, 7), grass, 0, 8, 0), put(new THREE.CylinderGeometry(14, 20, 90, 6), rock, 30, 60, 0), put(new THREE.ConeGeometry(30, 50, 6), std(0x7c3aed, { flatShading: true }), 30, 128, 0), put(new THREE.SphereGeometry(7, 8, 6), lamp, 30, 76, 20));
    g.scale.setScalar(k * (far ? 1.1 : 0.75));
    g.position.set(0, 120 + rnd(i + 20) * 900, far ? -2600 - rnd(i + 5) * 600 : -1500 - rnd(i + 9) * 500);
    g.userData['x'] = rnd(i + 40) * PERIOD; g.userData['par'] = far ? 0.15 : 0.3; scene.add(g); return g;
  });
  const S = 260, star = new Float32Array(S * 3);
  for (let i = 0; i < S; i++) { star[i * 3] = -2600 + rnd(i) * 5200; star[i * 3 + 1] = 200 + rnd(i + 300) * 2200; star[i * 3 + 2] = -3200; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(star, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ map: glow, color: 0xffffff, size: 26, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  stars.frustumCulled = false; scene.add(stars);

  const dragon = buildDragon(glow); scene.add(dragon.root);
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0xbff6ff, fog: false }), ropeGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const ropeGeo = new THREE.CylinderGeometry(1, 1, 1, 8), rope = new THREE.Group();
  const ropeCore = new THREE.Mesh(ropeGeo, ropeMat), ropeHalo = new THREE.Mesh(ropeGeo, ropeGlowMat);
  ropeCore.scale.set(2.2, 1, 2.2); ropeHalo.scale.set(7, 1, 7); rope.add(ropeCore, ropeHalo); rope.visible = false; scene.add(rope);
  const aim = new THREE.Mesh(new THREE.TorusGeometry(46, 3, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false })); aim.visible = false; scene.add(aim);

  const pool = (n: number, make: () => THREE.Object3D) => Array.from({ length: n }, () => { const o = make(); o.visible = false; scene.add(o); return o; });
  const crystalGeo = new THREE.OctahedronGeometry(26), ringGeo = new THREE.TorusGeometry(40, 3, 8, 28);
  const crystal = (color: number, emissive: number, halo: number, rings: number) => () => {
    const g = new THREE.Group(), m = new THREE.Mesh(crystalGeo, new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 1.1, roughness: 0.1, metalness: 0.3, flatShading: true })); m.scale.set(0.85, 1.45, 0.85);
    const spin = new THREE.Group();
    for (let i = 0; i < rings; i++) { const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: halo, fog: false })); r.rotation.x = Math.PI / 2 + i * 0.9; r.rotation.y = i * 0.7; spin.add(r); }
    g.add(m, spin, sprite(halo, 190, 0.6)); g.userData['spin'] = spin; g.userData['gem'] = m;
    return g;
  };
  const plain = pool(9, crystal(0x7dd3fc, 0x0ea5e9, 0x67e8f9, 1)), cracked = pool(5, crystal(0xfdba74, 0xea580c, 0xfb923c, 1)), floating = pool(5, crystal(0xc4b5fd, 0x7c3aed, 0xe879f9, 2));
  const gemGeo = new THREE.OctahedronGeometry(14), gemMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x2563eb, emissiveIntensity: 1, roughness: 0.08, metalness: 0.35, flatShading: true });
  const gems = pool(40, () => { const g = new THREE.Group(), m = new THREE.Mesh(gemGeo, gemMat); m.scale.set(0.8, 1.2, 0.8); g.add(m, sprite(0x60a5fa, 70, 0.5)); return g; });
  const hs = new THREE.Shape(); hs.moveTo(0, -12); hs.bezierCurveTo(-22, 4, -12, 20, 0, 8); hs.bezierCurveTo(12, 20, 22, 4, 0, -12);
  const heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 6, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 2 }).translate(0, 0, -3);
  const hearts = pool(3, () => { const g = new THREE.Group(), m = new THREE.Mesh(heartGeo, std(0xfb2c5a, { emissive: 0xbe123c, emissiveIntensity: 0.9, roughness: 0.25 })); m.scale.setScalar(1.5); g.add(m, sprite(0xfb7185, 120, 0.5)); return g; });
  const mineBody = new THREE.IcosahedronGeometry(24, 0), mineMat = std(0x1f1235, { roughness: 0.4, metalness: 0.5, flatShading: true }), spikeGeo = new THREE.ConeGeometry(6, 22, 6), spikeMat = std(0xf43f5e, { emissive: 0xbe123c, emissiveIntensity: 0.9 });
  const eyeW = new THREE.MeshBasicMaterial({ color: 0xffffff }), eyeD = new THREE.MeshBasicMaterial({ color: 0x0b0418 });
  const mines = pool(8, () => {
    const g = new THREE.Group(), ball = new THREE.Group(); ball.add(new THREE.Mesh(mineBody, mineMat));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, tiltZ = i % 2 ? 0.6 : -0.6, dir = new THREE.Vector3(Math.cos(a), Math.sin(a), tiltZ).normalize();
      const sp = new THREE.Mesh(spikeGeo, spikeMat); sp.position.copy(dir).multiplyScalar(30); sp.quaternion.setFromUnitVectors(UP, dir); ball.add(sp);
    }
    g.add(ball); g.userData['spin'] = ball;
    for (const side of [-1, 1]) {
      g.add(put(new THREE.SphereGeometry(6, 10, 8), eyeW, side * 9, 3, 23), put(new THREE.SphereGeometry(3, 8, 6), eyeD, side * 8, 2, 28));
      const brow = put(new THREE.BoxGeometry(13, 3, 1.5), eyeD, side * 9, 11, 27); brow.rotation.z = -side * 0.5; g.add(brow);
    }
    g.add(sprite(0xf43f5e, 170, 0.5));
    return g;
  });
  const pools: Record<number, THREE.Object3D[]> = { 0: plain, 1: cracked, 2: gems, 3: hearts, 4: mines, 5: floating };

  // Sparks: recycled additive points used for the fire trail and for bursts.
  const N = 320, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sparkGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: glow, size: 22, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  let next = 0, frame = 0, px = 0, py = 520;
  const emit = (x: number, y: number, vx: number, vy: number, color: number, ttl: number) => {
    const i = next; next = (next + 1) % N;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = (rnd(frame + i) - 0.5) * 16;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = 0; life[i] = ttl;
    tint.set(color); col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b;
  };

  let camDist = 1100, camX = 150, camY = 520, quake = 0, lastTime = 0, lead = 150, trail = 0;
  const hand = new THREE.Vector3(), tip = new THREE.Vector3(), dir = new THREE.Vector3();
  const resize = () => {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 640;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Far enough back to see the next crystal ahead on a narrow phone and the whole height on a wide screen.
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camDist = THREE.MathUtils.clamp(Math.max(330 / (tan * camera.aspect), 470 / tan), 800, 1700);
    lead = Math.min(330, camDist * tan * camera.aspect) * 0.36;
    camera.updateProjectionMatrix();
  };
  resize();

  return {
    resize,
    shake() { quake = 1; },
    burst(n, colors, power) {
      for (let k = 0; k < n; k++) {
        const a = rnd(frame * 7 + k * 13.37) * Math.PI * 2, v = power * (0.35 + rnd(frame * 3 + k * 5.1));
        emit(px, py, Math.cos(a) * v, Math.sin(a) * v, colors[k % colors.length] ?? 0xffffff, 24 + rnd(k * 9.7 + frame) * 26);
      }
    },
    draw(s, time, idle) {
      quality.frame(time);
      frame += 1;
      const dt = Math.min(3, (time - lastTime) / 16.67 || 1), t = time / 1000; lastTime = time;
      let anchor: SwingItem | null = null;
      if (s.hook) for (const it of s.items) if (it.id === s.hook) { anchor = it; break; }
      const tilt = dragon.update(s, time, idle, anchor ? Math.atan2(anchor.y - s.y, anchor.x - s.x) : null, dt);
      px = s.x; py = dragon.root.position.y;
      if (anchor) {
        hand.set(px - Math.sin(tilt) * 40, py + Math.cos(tilt) * 40, 0); tip.set(anchor.x, anchor.y, 0); dir.subVectors(tip, hand);
        const len = dir.length();
        rope.visible = len > 1; rope.position.copy(hand).addScaledVector(dir, 0.5); rope.scale.set(1, len, 1);
        if (len > 1) rope.quaternion.setFromUnitVectors(UP, dir.divideScalar(len));
        ropeHalo.scale.x = ropeHalo.scale.z = 7 + Math.sin(t * 30) * 2;
      } else rope.visible = false;
      const target = !anchor && s.fury === 0 && !s.dead && !s.won ? swingTarget(s) : null;
      aim.visible = !!target;
      if (target) { aim.position.set(target.x, target.y, 0); aim.scale.setScalar(1.25 + Math.sin(t * 9) * 0.2); aim.rotation.z = t * 2; }

      const used: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      for (const it of s.items) {
        if (it.gone) continue;
        const dx = it.x - s.x;
        if (dx > DRAW) break;
        if (dx < -700) continue;
        const o = pools[it.kind]?.[used[it.kind] ?? 0];
        if (!o) continue;
        used[it.kind]! += 1;
        o.visible = true; o.position.set(it.x, it.y, 0);
        if (it.kind === 2) { o.rotation.y = t * 3 + it.id; o.position.y += Math.sin(t * 4 + it.id) * 4; }
        else if (it.kind === 3) { o.rotation.y = Math.sin(t * 2) * 0.6; o.scale.setScalar(1 + Math.sin(t * 7) * 0.1); }
        else if (it.kind === 4) { const spin = o.userData['spin'] as THREE.Object3D; spin.rotation.z = t * 2 + it.id; o.scale.setScalar(1 + Math.sin(t * 6 + it.id) * 0.06); }
        else {
          const spin = o.userData['spin'] as THREE.Object3D, gem = o.userData['gem'] as THREE.Object3D, held = it.id === s.hook;
          spin.rotation.y = t * (held ? 6 : 1.5) + it.id; gem.rotation.y = t + it.id;
          const worn = it.kind === 1 ? 1 - it.hp / SWING.crackTicks : 0;
          o.position.x += worn > 0 ? Math.sin(t * 60) * worn * 6 : 0;
          o.scale.setScalar((held ? 1.2 : 1) * (1 - worn * 0.3));
        }
      }
      for (const key of [0, 1, 2, 3, 4, 5]) { const list = pools[key]!; for (let i = used[key] ?? 0; i < list.length; i++) list[i]!.visible = false; }

      // Fire trail behind the dragon: a thin line when flying, a comet during the fury.
      // One puff per rule step, whatever the screen refresh rate.
      trail += dt;
      const puff = trail >= 1;
      if (puff) trail %= 1;
      if (puff && !idle && !s.dead && !s.won) {
        const fury = s.fury > 0, count = fury ? 5 : s.hook ? 0 : 1;
        for (let k = 0; k < count; k++) emit(px - 20 - rnd(frame + k) * 20, py + (rnd(frame * 3 + k) - 0.5) * (fury ? 46 : 14), -1 - rnd(frame + k * 7) * (fury ? 5 : 1.5), (rnd(frame * 5 + k) - 0.5) * 2, fury ? [0xfde047, 0xfb923c, 0xef4444][k % 3]! : 0xc084fc, fury ? 34 : 22);
      }
      for (let i = 0; i < N; i++) {
        if (life[i]! <= 0) { pos[i * 3 + 1] = -99999; continue; }
        life[i]! -= dt; pos[i * 3]! += vel[i * 3]! * dt; pos[i * 3 + 1]! += vel[i * 3 + 1]! * dt; vel[i * 3 + 1]! -= 0.06 * dt;
        const fade = Math.pow(0.95, dt); col[i * 3]! *= fade; col[i * 3 + 1]! *= fade; col[i * 3 + 2]! *= fade;
      }
      sparkGeo.attributes['position']!.needsUpdate = true; sparkGeo.attributes['color']!.needsUpdate = true;

      const zone = Math.min(SKY.length - 1.001, Math.max(0, s.far / GOAL_X) * (SKY.length - 1)), zi = Math.floor(zone);
      bg.copy(SKY[zi]!).lerp(SKY[zi + 1]!, zone - zi);
      if (s.fury > 0) bg.lerp(tint.set(0x7c1d0a), 0.45);
      fog.color.copy(bg);
      abyssMat.color.set(s.fury > 0 ? 0xc2410c : 0x86198f).lerp(bg, 0.2 + Math.sin(t * 2) * 0.08);

      quake *= Math.pow(0.88, dt);
      const wantY = THREE.MathUtils.clamp(330 + py * 0.42, 380, 720);
      camX += (px + lead - camX) * Math.min(1, 0.2 * dt); camY += (wantY - camY) * Math.min(1, 0.08 * dt);
      const jx = quake > 0.02 ? (rnd(frame) - 0.5) * quake * 40 : 0, jy = quake > 0.02 ? (rnd(frame + 5) - 0.5) * quake * 30 : 0;
      camera.position.set(camX - 110 + jx, camY + 40 + jy, camDist);
      camera.lookAt(camX + 40, camY, 0);
      abyss.position.x = camX; haze.position.x = camX; stars.position.x = camX; moon.position.x = camX + 500 - (s.far / GOAL_X) * 900; moonGlow.position.x = moon.position.x;
      for (const g of islands) {
        const par = g.userData['par'] as number, off = ((((g.userData['x'] as number) - camX * par) % PERIOD) + PERIOD) % PERIOD;
        g.position.x = camX - PERIOD / 2 + off;
      }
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
