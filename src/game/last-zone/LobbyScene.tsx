import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface LobbySceneProps {
  hasTeammate?: boolean;
  graphics?: 'low' | 'medium' | 'high';
}

function buildCharacter(variant: 'lead' | 'mate'): THREE.Group {
  const root = new THREE.Group();
  const isLead = variant === 'lead';

  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a786, roughness: 0.65 });
  const jacketMain = new THREE.MeshStandardMaterial({
    color: isLead ? 0x161925 : 0x1b1429,
    roughness: 0.45,
    metalness: 0.2,
  });
  const jacketAccent = new THREE.MeshStandardMaterial({
    color: isLead ? 0xf8fafc : 0x38bdf8,
    roughness: 0.4,
    metalness: 0.15,
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.3,
    metalness: 0.75,
    emissive: 0x422006,
    emissiveIntensity: 0.35,
  });
  const pants = new THREE.MeshStandardMaterial({ color: isLead ? 0x1e222d : 0x2c1d18, roughness: 0.7 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
  const cap = new THREE.MeshStandardMaterial({
    color: isLead ? 0x7c3aed : 0xd4a373,
    roughness: 0.5,
  });

  // Legs
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 6, 12), pants);
    leg.position.set(side * 0.14, 0.48, 0);
    leg.castShadow = true;
    root.add(leg);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoe);
    foot.position.set(side * 0.14, 0.06, 0.05);
    root.add(foot);
  }

  // Torso (jacket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.26), jacketMain);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;
  root.add(torso);

  // White/accent chest panels
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.27), jacketAccent);
    panel.position.set(side * 0.16, 1.12, 0.005);
    root.add(panel);
  }

  // Gold chest trim
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.28), goldTrim);
  trim.position.set(0, 1.12, 0.01);
  root.add(trim);

  // Arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.52, 6, 10), jacketMain);
    arm.position.set(side * 0.34, 1.08, 0.02);
    arm.rotation.z = side * 0.12;
    arm.castShadow = true;
    root.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skin);
    hand.position.set(side * 0.38, 0.77, 0.04);
    root.add(hand);
  }

  // Head + Cap + Visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 16), skin);
  head.position.set(0, 1.61, 0);
  head.castShadow = true;
  root.add(head);

  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    cap,
  );
  capDome.position.set(0, 1.63, 0);
  root.add(capDome);

  const glasses = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.065, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.15 }),
  );
  glasses.position.set(0, 1.61, 0.15);
  root.add(glasses);

  return root;
}

export function LobbyScene({ hasTeammate = false, graphics = 'medium' }: LobbySceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rotRef = useRef({ yaw: 0.18, dragging: false, lastX: 0 });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x130c29, 0.042);

    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 80);
    camera.position.set(0, 1.45, 4.35);
    camera.lookAt(0, 1.08, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: graphics !== 'low', alpha: false, powerPreference: 'high-performance' });
    const maxDpr = graphics === 'high' ? 2 : graphics === 'medium' ? 1.5 : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);

    // Lights
    scene.add(new THREE.AmbientLight(0x8b7cc8, 0.85));
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.7);
    keyLight.position.set(3, 6, 5);
    scene.add(keyLight);

    const portalLight = new THREE.PointLight(0x7c3aed, 6.5, 16);
    portalLight.position.set(0.9, 2.2, -3.1);
    scene.add(portalLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 3.2, 12);
    rimLight.position.set(-2.5, 2.6, -1.5);
    scene.add(rimLight);

    // Arena floor with neon trim ring
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(7.5, 8.2, 0.3, 48),
      new THREE.MeshStandardMaterial({ color: 0x161229, roughness: 0.35, metalness: 0.55 }),
    );
    floor.position.y = -0.15;
    scene.add(floor);

    const neonRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.26, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    );
    neonRing.rotation.x = -Math.PI / 2;
    neonRing.position.y = 0.01;
    scene.add(neonRing);

    // Glowing triangular energy portal (inspired by IMG_6215..6218)
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0.85, 1.85, -3.4);

    const triShape = new THREE.Shape();
    triShape.moveTo(0, 2.5);
    triShape.lineTo(-2.1, -1.75);
    triShape.lineTo(2.1, -1.75);
    triShape.closePath();

    const portalCore = new THREE.Mesh(
      new THREE.ShapeGeometry(triShape),
      new THREE.MeshBasicMaterial({
        color: 0x6d5dfc,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
    );
    portalGroup.add(portalCore);

    const portalInner = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 32),
      new THREE.MeshBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.6 }),
    );
    portalInner.position.set(0, -0.15, 0.04);
    portalGroup.add(portalInner);

    const portalSwirl = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.06, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 }),
    );
    portalSwirl.position.set(0, -0.15, 0.08);
    portalGroup.add(portalSwirl);
    scene.add(portalGroup);

    // Stadium twilight backdrop ring
    const stadium = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 7, 40, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x241744, side: THREE.BackSide }),
    );
    stadium.position.y = 2.8;
    scene.add(stadium);

    // Characters
    const lead = buildCharacter('lead');
    lead.position.set(hasTeammate ? -0.42 : -0.15, 0, 0.15);
    scene.add(lead);

    let mate: THREE.Group | null = null;
    if (hasTeammate) {
      mate = buildCharacter('mate');
      mate.position.set(0.95, 0, -0.45);
      mate.rotation.y = -0.3;
      scene.add(mate);
    }

    // Floating companion orb/pet
    const pet = new THREE.Group();
    const petBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.4, metalness: 0.25 }),
    );
    const petVisor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.09, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    petVisor.position.set(0, 0.04, 0.16);
    pet.add(petBody, petVisor);
    pet.position.set(0.42, 0.42, 0.32);
    scene.add(pet);

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      lead.rotation.y = rotRef.current.yaw;
      lead.position.y = Math.sin(t * 2.1) * 0.025;
      if (mate) mate.position.y = Math.sin(t * 2.1 + 1.2) * 0.02;
      pet.position.y = 0.42 + Math.sin(t * 3.1) * 0.07;
      pet.rotation.y = Math.sin(t * 1.4) * 0.35;
      portalSwirl.rotation.z = t * 0.85;
      portalInner.scale.setScalar(0.95 + Math.sin(t * 2.8) * 0.07);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [hasTeammate, graphics]);

  return (
    <div
      ref={hostRef}
      className="lz-canvas-layer"
      data-scene-ready="true"
      onPointerDown={(e) => {
        rotRef.current.dragging = true;
        rotRef.current.lastX = e.clientX;
      }}
      onPointerMove={(e) => {
        if (!rotRef.current.dragging) return;
        const dx = e.clientX - rotRef.current.lastX;
        rotRef.current.lastX = e.clientX;
        rotRef.current.yaw += dx * 0.012;
      }}
      onPointerUp={() => {
        rotRef.current.dragging = false;
      }}
      onPointerCancel={() => {
        rotRef.current.dragging = false;
      }}
    />
  );
}