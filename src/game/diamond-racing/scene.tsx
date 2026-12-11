import { memo, Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { MutableRefObject } from 'react';
import rivalCarUrl from '@/assets/models/diamond-rival-car.glb.asset.json';
import barrierUrl from '@/assets/models/diamond-barrier.glb.asset.json';
import pineUrl from '@/assets/models/diamond-pine.glb.asset.json';
import realisticFirUrl from '@/assets/models/diamond-realistic-fir.glb.asset.json';
import cabinUrl from '@/assets/models/diamond-snowy-cabin.glb.asset.json';
import citySkyscraperAUrl from '@/assets/models/diamond-city-skyscraper-a.glb.asset.json';
import citySkyscraperBUrl from '@/assets/models/diamond-city-skyscraper-b.glb.asset.json';
import citySkyscraperCUrl from '@/assets/models/diamond-city-skyscraper-c.glb.asset.json';
import {
  BOT_COUNT,
  DIAMOND_COUNT,
  ROAD_HALF_WIDTH,
  TRACK_LENGTH,
  createCityLayout,
  mergeRaceInput,
  raceIntroStage,
  startRace,
  stepRace,
  trackPosition,
  type RaceCinematic,
  type RaceInput,
  type RaceSettings,
  type RaceState,
} from './rules';
import { RACE_MAX_FRAMES, packRaceFrame, readRaceFrame } from './replay';
import type { RaceAudio } from './audio';
import { RaceCarVisual } from './cars';
import type { RaceCar } from './rules';
import { useRacePalette } from './palette';

export interface RaceHud {
  phase: RaceState['phase'];
  speed: number;
  timeLeft: number;
  progress: number;
  collected: number;
  boostTime: number;
  magnetTime: number;
  bots: { progress: number; lateral: number }[];
}

interface SceneProps {
  car?: RaceCar;
  game: MutableRefObject<RaceState>;
  input: MutableRefObject<RaceInput>;
  keys: MutableRefObject<Set<string>>;
  settings: MutableRefObject<RaceSettings>;
  audio: MutableRefObject<RaceAudio | null>;
  quality: RaceSettings['quality'];
  winter: boolean;
  onHud: (hud: RaceHud) => void;
  onReady: () => void;
  wrapper: MutableRefObject<HTMLDivElement | null>;
  /** Runs before each simulation step (versus: sync remote cars / spectator camera target). */
  beforeStep?: MutableRefObject<((state: RaceState, dt: number) => void) | null>;
  intro?: MutableRefObject<RaceCinematic | null>;
  onIntroDone?: () => void;
  /** Solo DIAMOND: the frames of the running race, for the server's replay. */
  record?: MutableRefObject<number[] | null>;
}

function makeAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#424b58';
  context.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const noise = ((x * 37 + y * 71 + x * y * 3) % 29) / 29;
      context.fillStyle = `rgba(220,235,245,${noise * 0.12})`;
      context.fillRect(x, y, 2, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 85);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#dcecf1';
  context.fillRect(0, 0, 128, 128);
  for (let index = 0; index < 900; index++) {
    const x = (index * 47) % 128;
    const y = (index * 83) % 128;
    const light = 218 + index % 37;
    context.fillStyle = `rgba(${light},${Math.min(255, light + 8)},255,${0.12 + index % 5 * 0.05})`;
    context.fillRect(x, y, index % 7 === 0 ? 2 : 1, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(28, 220);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function ribbonGeometry(halfWidth: number, height: number) {
  const segments = 220;
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let index = 0; index <= segments; index++) {
    const progress = index / segments * (TRACK_LENGTH + 70) - 25;
    const left = trackPosition(progress, -halfWidth);
    const right = trackPosition(progress, halfWidth);
    positions.push(left.x, height, left.z, right.x, height, right.z);
    uv.push(0, index / segments, 1, index / segments);
    if (index < segments) {
      const start = index * 2;
      indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Road({ winter }: { winter: boolean }) {
  const road = useMemo(() => ribbonGeometry(ROAD_HALF_WIDTH, 0), []);
  const shoulder = useMemo(() => ribbonGeometry(ROAD_HALF_WIDTH + 2.2, -0.07), []);
  const asphalt = useMemo(makeAsphaltTexture, []);
  const snowTexture = useMemo(makeSnowTexture, []);
  const markers = useRef<THREE.InstancedMesh>(null);
  const rails = useRef<THREE.InstancedMesh>(null);
  const markerCount = Math.floor(TRACK_LENGTH / 12) * 2;
  const railCount = Math.floor(TRACK_LENGTH / 9) * 2;

  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    let index = 0;
    for (let progress = 8; progress < TRACK_LENGTH; progress += 12) {
      for (const lane of [-2.15, 2.15]) {
        const point = trackPosition(progress, lane);
        quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), point.yaw);
        matrix.compose(new THREE.Vector3(point.x, 0.025, point.z), quaternion, scale);
        markers.current?.setMatrixAt(index++, matrix);
      }
    }
    if (markers.current) markers.current.instanceMatrix.needsUpdate = true;
    index = 0;
    for (let progress = 0; progress < TRACK_LENGTH; progress += 9) {
      for (const side of [-1, 1]) {
        const point = trackPosition(progress, side * (ROAD_HALF_WIDTH + 0.35));
        quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), point.yaw);
        matrix.compose(new THREE.Vector3(point.x, 0.42, point.z), quaternion, scale);
        rails.current?.setMatrixAt(index++, matrix);
      }
    }
    if (rails.current) rails.current.instanceMatrix.needsUpdate = true;
  }, []);

  return <group>
    <mesh geometry={shoulder} receiveShadow>
      <meshStandardMaterial color={winter ? '#c8e4ed' : '#65714d'} roughness={0.96} />
    </mesh>
    <mesh geometry={road} receiveShadow>
      <meshStandardMaterial map={asphalt} color="#b8c0ca" roughness={0.88} metalness={0.06} />
    </mesh>
    <instancedMesh ref={markers} args={[undefined, undefined, markerCount]} receiveShadow>
      <boxGeometry args={[0.13, 0.035, 4.8]} />
      <meshStandardMaterial color="#e6eef2" roughness={0.7} />
    </instancedMesh>
    <instancedMesh ref={rails} args={[undefined, undefined, railCount]} castShadow receiveShadow>
      <boxGeometry args={[0.16, 0.52, 8.7]} />
      <meshStandardMaterial color={winter ? '#b9d8e5' : '#9099a4'} metalness={0.65} roughness={0.38} />
    </instancedMesh>
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.18, TRACK_LENGTH / 2]} receiveShadow>
      <planeGeometry args={[240, TRACK_LENGTH + 400]} />
      <meshStandardMaterial map={winter ? snowTexture : null} color={winter ? '#eef8fa' : '#506440'} roughness={0.94} metalness={0.02} />
    </mesh>
    <mesh rotation-x={-Math.PI / 2} position={[trackPosition(425).x, -0.1, 425]}>
      <planeGeometry args={[65, 105]} />
      <meshStandardMaterial color="#4e9bb4" metalness={0.35} roughness={0.22} />
    </mesh>
  </group>;
}

interface InstanceTransform {
  progress: number;
  lateral: number;
  scale: number;
  y?: number;
  turn?: number;
}

const CITY_MODEL_URLS = [citySkyscraperAUrl.url, citySkyscraperBUrl.url, citySkyscraperCUrl.url];

function CityDistricts({ quality }: { quality: RaceSettings['quality'] }) {
  const districts = useMemo(() => {
    const layout = createCityLayout(quality);
    const lastDistrict = Math.max(...layout.map(building => building.district));
    return Array.from({ length: lastDistrict + 1 }, (_, district) => ({
      district,
      models: CITY_MODEL_URLS.map((_, model) => layout.filter(building => building.district === district && building.model === model)),
    }));
  }, [quality]);
  return <group>{districts.map(district => <group key={district.district}>
    {district.models.map((transforms, model) => transforms.length > 0
      ? <ModelInstances key={CITY_MODEL_URLS[model]} url={CITY_MODEL_URLS[model]!} transforms={transforms} shadows={false} />
      : null)}
  </group>)}</group>;
}

function ModelInstances({ url, transforms, shadows = false, snow = false }: { url: string; transforms: InstanceTransform[]; shadows?: boolean; snow?: boolean }) {
  const { scene } = useGLTF(url);
  const meshes = useMemo(() => {
    scene.updateMatrixWorld(true);
    const found: THREE.Mesh[] = [];
    scene.traverse(object => { if (object instanceof THREE.Mesh) found.push(object); });
    return found;
  }, [scene]);

  return <group>
    {meshes.map((mesh, meshIndex) => <InstanceBatch key={meshIndex} mesh={mesh} transforms={transforms} shadows={shadows} snow={snow} />)}
  </group>;
}

function InstanceBatch({ mesh, transforms, shadows, snow }: { mesh: THREE.Mesh; transforms: InstanceTransform[]; shadows: boolean; snow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const material = useMemo(() => {
    if (!snow || Array.isArray(mesh.material)) return mesh.material;
    const snowyMaterial = mesh.material.name.includes('leaf') || mesh.material.name.includes('twigs');
    if (!snowyMaterial) return mesh.material;
    const copy = mesh.material.clone();
    if (copy instanceof THREE.MeshStandardMaterial) {
      copy.color.set('#d9f0f4');
      copy.emissive.set('#8daeb8');
      copy.emissiveIntensity = 0.22;
      copy.roughness = 0.9;
      if (copy.name.includes('twigs')) {
        copy.transparent = false;
        copy.alphaTest = 0.12;
        copy.depthWrite = true;
      }
    }
    return copy;
  }, [mesh.material, snow]);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    const base = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    transforms.forEach((transform, index) => {
      const point = trackPosition(transform.progress, transform.lateral);
      position.set(point.x, transform.y ?? 0, point.z);
      quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), point.yaw + (transform.turn ?? 0));
      scale.setScalar(transform.scale);
      base.compose(position, quaternion, scale);
      matrix.multiplyMatrices(base, mesh.matrixWorld);
      ref.current?.setMatrixAt(index, matrix);
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    }
  }, [mesh, transforms]);
  return <instancedMesh ref={ref} args={[mesh.geometry, material, transforms.length]} castShadow={shadows} receiveShadow />;
}

function MountainRange({ winter }: { winter: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    for (let index = 0; index < 24; index++) {
      const progress = -80 + index * 74;
      const point = trackPosition(progress, (index % 2 ? 1 : -1) * (66 + index % 4 * 12));
      const scale = new THREE.Vector3(1 + index % 3 * 0.28, 0.85 + index % 5 * 0.16, 1 + index % 3 * 0.28);
      matrix.compose(new THREE.Vector3(point.x, 18, point.z), quaternion, scale);
      ref.current?.setMatrixAt(index, matrix);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, []);
  return <instancedMesh ref={ref} args={[undefined, undefined, 24]} receiveShadow>
    <coneGeometry args={[24, 52, 7]} />
    <meshStandardMaterial color={winter ? '#c5dce5' : '#65756f'} roughness={0.98} flatShading />
  </instancedMesh>;
}

function makeFinishTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 320;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#101a29';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const size = 64;
  for (let y = 0; y < canvas.height; y += size) {
    for (let x = 0; x < canvas.width; x += size) {
      if (x >= 256 && x < canvas.width - 256) continue;
      context.fillStyle = (x / size + y / size) % 2 === 0 ? '#f4fbff' : '#17202c';
      context.fillRect(x, y, size, size);
    }
  }
  context.strokeStyle = '#8ddfff';
  context.lineWidth = 12;
  context.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
  context.fillStyle = '#f4fbff';
  context.font = '900 154px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = '#43bde9';
  context.shadowBlur = 24;
  context.fillText('EX FINISH', canvas.width / 2, canvas.height / 2 + 8);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function FinishFlag() {
  const texture = useMemo(makeFinishTexture, []);
  const point = trackPosition(TRACK_LENGTH);
  return <group position={[point.x, 0, point.z]} rotation-y={point.yaw}>
    <mesh position={[-7.5, 4.25, 0]} castShadow><cylinderGeometry args={[0.13, 0.18, 8.5, 12]} /><meshStandardMaterial color="#9bcfe2" metalness={0.75} roughness={0.28} /></mesh>
    <mesh position={[7.5, 4.25, 0]} castShadow><cylinderGeometry args={[0.13, 0.18, 8.5, 12]} /><meshStandardMaterial color="#9bcfe2" metalness={0.75} roughness={0.28} /></mesh>
    <mesh position={[0, 8.35, 0]} castShadow><boxGeometry args={[15.3, 0.18, 0.18]} /><meshStandardMaterial color="#c4ecfa" metalness={0.7} roughness={0.3} /></mesh>
    <mesh position={[0, 6.8, 0]} rotation-y={Math.PI}>
      <planeGeometry args={[15, 3.1]} />
      <meshBasicMaterial map={texture} side={THREE.DoubleSide} />
    </mesh>
  </group>;
}

function Scenery({ winter, quality }: { winter: boolean; quality: RaceSettings['quality'] }) {
  const treeCount = quality === 'low' ? 32 : quality === 'high' ? 56 : 44;
  const trees = useMemo<InstanceTransform[]>(() => Array.from({ length: treeCount }, (_, index) => ({
    progress: 18 + index * (TRACK_LENGTH / treeCount),
    lateral: (index % 2 ? 1 : -1) * (20 + (index * 17 % 17)),
    scale: 2.5 + (index % 4) * 0.28,
    turn: index * 1.7,
  })), [treeCount]);
  const detailedTrees = useMemo<InstanceTransform[]>(() => {
    const positions = quality === 'low' ? [34, 500] : quality === 'high' ? [34, 76, 129, 280, 420, 560, 700, 840, 980, 1120, 1290, 1430] : [34, 129, 420, 760, 1100, 1430];
    return positions.map((progress, index) => ({
      progress,
      lateral: (index % 2 ? 1 : -1) * (11.5 + index % 3 * 2.2),
      scale: 0.9 + index % 3 * 0.12,
      turn: index * 1.37,
    }));
  }, [quality]);
  const cabins = useMemo<InstanceTransform[]>(() => {
    const count = quality === 'low' ? 2 : quality === 'high' ? 7 : 3;
    return Array.from({ length: count }, (_, index) => {
      const side = index % 2 ? 1 : -1;
      return {
        progress: 62 + index * (TRACK_LENGTH - 145) / Math.max(1, count - 1),
        lateral: side * (18 + index % 3 * 2),
        scale: 1.75 + index % 2 * 0.18,
        turn: side > 0 ? -Math.PI / 2 : Math.PI / 2,
      };
    });
  }, [quality]);
  const tunnel = useMemo<InstanceTransform[]>(() => Array.from({ length: 8 }, (_, index) => ({ progress: 714 + index * 9, lateral: 0, scale: 1 })), []);
  const { scene: barrierScene } = useGLTF(barrierUrl.url);
  void barrierScene;

  return <group>
    <ModelInstances url={pineUrl.url} transforms={trees} shadows={false} snow={winter} />
    <ModelInstances url={realisticFirUrl.url} transforms={detailedTrees} shadows={quality === 'high'} />
    <MountainRange winter={winter} />
    <ModelInstances url={cabinUrl.url} transforms={cabins} shadows={quality === 'high'} />
    <CityDistricts quality={quality} />
    <ModelInstances url={barrierUrl.url} transforms={[]} />
    <group>
      {tunnel.map((transform, index) => {
        const point = trackPosition(transform.progress);
        return <group key={index} position={[point.x, 0, point.z]} rotation-y={point.yaw}>
          <mesh position={[-7.1, 3.1, 0]} castShadow><boxGeometry args={[0.65, 6.2, 1]} /><meshStandardMaterial color="#648494" metalness={0.4} roughness={0.5} /></mesh>
          <mesh position={[7.1, 3.1, 0]} castShadow><boxGeometry args={[0.65, 6.2, 1]} /><meshStandardMaterial color="#648494" metalness={0.4} roughness={0.5} /></mesh>
          <mesh position={[0, 6.05, 0]} castShadow><boxGeometry args={[14.8, 0.6, 1]} /><meshStandardMaterial color={winter ? '#c9e5ee' : '#657786'} metalness={0.35} roughness={0.55} /></mesh>
          <pointLight position={[0, 4.8, 0]} color="#8edcff" intensity={quality === 'low' ? 0 : 8} distance={13} />
        </group>;
      })}
    </group>
    <FinishFlag />
  </group>;
}

function Obstacles({ game }: { game: MutableRefObject<RaceState> }) {
  const palette = useRacePalette();
  const transforms = useMemo(() => game.current.obstacles.filter(obstacle => !obstacle.surprise).map(obstacle => ({ ...obstacle, scale: 1.65 })), [game]);
  const fences = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const surprises = game.current.obstacles.filter(obstacle => obstacle.surprise);
    fences.current?.children.forEach((child, index) => {
      const obstacle = surprises[index];
      if (!obstacle) { child.visible = false; return; }
      child.visible = !!obstacle.revealed && !obstacle.hit;
      const point = trackPosition(obstacle.progress, obstacle.lateral);
      child.position.x = point.x;
      child.position.z = point.z;
      child.rotation.y = point.yaw;
      child.position.y = THREE.MathUtils.damp(child.position.y, obstacle.revealed ? 0 : -2.5, 18, delta);
    });
  });
  if (!palette) return null;
  return <group>
    <ModelInstances url={barrierUrl.url} transforms={transforms} shadows />
    <group ref={fences}>{Array.from({ length: 6 }, (_, index) => <group key={index} visible={false} position-y={-2.5}>
      {[-2.2, 0, 2.2].map(x => <mesh key={x} position={[x, .8, 0]} castShadow><boxGeometry args={[.22, 1.6, .24]} /><meshStandardMaterial color={palette['wood-post']} roughness={.96} /></mesh>)}
      {[.5, 1.15].map(y => <mesh key={y} position={[0, y, 0]} castShadow><boxGeometry args={[4.9, .3, .18]} /><meshStandardMaterial color={palette['wood-rail']} roughness={.92} /></mesh>)}
      <mesh position={[0, .82, .13]} rotation-z={.2} castShadow><boxGeometry args={[4.6, .18, .13]} /><meshStandardMaterial color={palette['wood-brace']} roughness={.96} /></mesh>
    </group>)}</group>
  </group>;
}

function RecoveryHazards({ game }: { game: MutableRefObject<RaceState> }) {
  const palette = useRacePalette();
  const grenades = useRef<THREE.Group>(null);
  const clocks = useRef<THREE.Group>(null);
  const blast = useRef<THREE.Group>(null);
  const clockTexture = useMemo(() => makeIconTexture('⏱️', palette?.['clock-glow'] ?? 'transparent'), [palette]);
  useFrame(({ clock }) => {
    grenades.current?.children.forEach((child, index) => {
      const grenade = game.current.grenades[index]; child.visible = !!grenade && !grenade.taken;
      if (!grenade) return;
      const point = trackPosition(grenade.progress, grenade.lateral); child.position.set(point.x, .8 + Math.sin(clock.elapsedTime * 3 + index) * .12, point.z); child.rotation.y = clock.elapsedTime;
    });
    clocks.current?.children.forEach((child, index) => {
      const pickup = game.current.recoveryClocks[index]; child.visible = !!pickup && !pickup.taken;
      if (!pickup) return;
      const point = trackPosition(pickup.progress, pickup.lateral); child.position.set(point.x, 1.4 + Math.sin(clock.elapsedTime * 3) * .15, point.z);
    });
    if (blast.current) {
      const state = game.current; blast.current.visible = state.explosionTime > 0;
      const point = trackPosition(state.progress, state.lateral); blast.current.position.set(point.x, 1.1, point.z);
      blast.current.scale.setScalar(.4 + (1 - state.explosionTime) * 3.5);
      blast.current.rotation.y = clock.elapsedTime * 2;
    }
  });
  if (!palette) return null;
  return <group>
    <group ref={grenades}>{Array.from({ length: 4 }, (_, index) => <group key={index} visible={false}>
      <mesh castShadow><sphereGeometry args={[.55, 16, 12]} /><meshStandardMaterial color={palette['grenade-body']} roughness={.8} metalness={.3} /></mesh>
      <mesh position-y={.56}><cylinderGeometry args={[.17, .23, .27, 12]} /><meshStandardMaterial color={palette['grenade-cap']} metalness={.7} roughness={.4} /></mesh>
      <mesh position={[.22, .67, 0]} rotation-y={Math.PI / 2}><torusGeometry args={[.18, .04, 8, 16]} /><meshStandardMaterial color={palette['grenade-pin']} metalness={.85} roughness={.25} /></mesh>
      {[-.25, 0, .25].map(y => <mesh key={y} position-y={y} rotation-x={Math.PI / 2}><torusGeometry args={[Math.sqrt(.55 * .55 - y * y), .035, 6, 16]} /><meshStandardMaterial color={palette['grenade-ridge']} roughness={.9} /></mesh>)}
    </group>)}</group>
    <group ref={clocks}>{[0, 1].map(index => <sprite key={index} visible={false} scale={[2.6, 2.6, 1]}><spriteMaterial map={clockTexture} transparent depthWrite={false} /></sprite>)}</group>
    <group ref={blast} visible={false}>
      <mesh><icosahedronGeometry args={[1, 1]} /><meshBasicMaterial color={palette['blast-core']} transparent opacity={.9} /></mesh>
      {Array.from({ length: 9 }, (_, index) => <mesh key={index} position={[Math.sin(index * 2.4) * .85, Math.cos(index * 1.7) * .6, Math.cos(index * 2.4) * .85]}><icosahedronGeometry args={[.55, 0]} /><meshBasicMaterial color={index % 2 ? palette['blast-flame'] : palette['blast-smoke']} transparent opacity={.75} /></mesh>)}
    </group>
  </group>;
}

function BotFleet({ game }: { game: MutableRefObject<RaceState> }) {
  const { scene } = useGLTF(rivalCarUrl.url);
  const meshes = useMemo(() => {
    scene.updateMatrixWorld(true);
    const found: THREE.Mesh[] = [];
    scene.traverse(object => { if (object instanceof THREE.Mesh) found.push(object); });
    return found;
  }, [scene]);
  return <group>{meshes.map((mesh, index) => <BotInstanceBatch key={index} mesh={mesh} game={game} />)}</group>;
}

function BotInstanceBatch({ mesh, game }: { mesh: THREE.Mesh; game: MutableRefObject<RaceState> }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const base = useMemo(() => new THREE.Matrix4(), []);
  const position = useMemo(() => new THREE.Vector3(), []);
  const quaternion = useMemo(() => new THREE.Quaternion(), []);
  const scale = useMemo(() => new THREE.Vector3(1.55, 1.55, 1.55), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  useLayoutEffect(() => {
    if (ref.current) ref.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }, []);
  useFrame(() => {
    game.current.bots.forEach((bot, index) => {
      const point = trackPosition(bot.progress, bot.lateral);
      position.set(point.x, 0.05, point.z);
      quaternion.setFromAxisAngle(up, point.yaw + (bot.targetLateral - bot.lateral) * 0.05);
      base.compose(position, quaternion, scale);
      matrix.multiplyMatrices(base, mesh.matrixWorld);
      ref.current?.setMatrixAt(index, matrix);
    });
    if (ref.current) {
      ref.current.count = Math.min(BOT_COUNT, game.current.bots.length);
      ref.current.instanceMatrix.needsUpdate = true;
    }
  });
  // Six moving cars must never disappear while their simulation collisions remain active.
  return <instancedMesh ref={ref} args={[mesh.geometry, mesh.material, BOT_COUNT]} castShadow receiveShadow frustumCulled={false} />;
}

function Diamonds({ game }: { game: MutableRefObject<RaceState> }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const quaternion = useMemo(() => new THREE.Quaternion(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  const position = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    game.current.diamonds.forEach((diamond, index) => {
      const point = trackPosition(diamond.progress, diamond.lateral);
      position.set(point.x, 1.05 + Math.sin(clock.elapsedTime * 3 + index) * 0.16, point.z);
      quaternion.setFromEuler(new THREE.Euler(0.18, clock.elapsedTime * 1.8 + index, 0.12));
      scale.setScalar(diamond.collected || diamond.missed ? 0 : 0.72);
      matrix.compose(position, quaternion, scale);
      ref.current?.setMatrixAt(index, matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, DIAMOND_COUNT]} castShadow>
    <octahedronGeometry args={[0.85, 0]} />
    <meshStandardMaterial color="#5cd9ff" emissive="#158ac6" emissiveIntensity={1.25} metalness={0.25} roughness={0.16} />
  </instancedMesh>;
}

function makeIconTexture(emoji: string, glow: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 62);
  gradient.addColorStop(0, glow);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  context.font = '84px serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(emoji, 64, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Lightning (boost) and magnet pickups drawn as floating billboards above a glowing floor ring. */
function PowerUps({ game }: { game: MutableRefObject<RaceState> }) {
  const boostTexture = useMemo(() => makeIconTexture('⚡', 'rgba(255,214,64,0.95)'), []);
  const magnetTexture = useMemo(() => makeIconTexture('🧲', 'rgba(255,90,110,0.9)'), []);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((child, index) => {
      const power = game.current.powerUps[index];
      if (!power) return;
      child.visible = !power.taken;
      const point = trackPosition(power.progress, power.lateral);
      child.position.set(point.x, 0, point.z);
      const icon = child.children[0];
      if (icon) icon.position.y = 1.5 + Math.sin(clock.elapsedTime * 3 + index) * 0.2;
    });
  });
  return <group ref={group}>
    {game.current.powerUps.map((power, index) => <group key={index}>
      <sprite scale={[2.2, 2.2, 1]}>
        <spriteMaterial map={power.kind === 'boost' ? boostTexture : magnetTexture} transparent depthWrite={false} />
      </sprite>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
        <ringGeometry args={[0.8, 1.35, 32]} />
        <meshBasicMaterial color={power.kind === 'boost' ? '#ffd23f' : '#ff5a6e'} transparent opacity={0.85} />
      </mesh>
    </group>)}
  </group>;
}

function Snow({ winter, quality }: { winter: boolean; quality: RaceSettings['quality'] }) {
  const points = useRef<THREE.Points>(null);
  const count = quality === 'low' ? 120 : 330;
  const positions = useMemo(() => {
    const values = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) {
      values[index * 3] = ((index * 47) % 100) - 50;
      values[index * 3 + 1] = (index * 31) % 28;
      values[index * 3 + 2] = ((index * 73) % 150) - 25;
    }
    return values;
  }, [count]);
  useFrame((_, delta) => {
    if (!winter || !points.current) return;
    const attribute = points.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let index = 0; index < count; index++) {
      attribute.array[index * 3 + 1] = Number(attribute.array[index * 3 + 1]) - delta * (2 + index % 4);
      if (Number(attribute.array[index * 3 + 1]) < 0) attribute.array[index * 3 + 1] = 28;
    }
    attribute.needsUpdate = true;
  });
  if (!winter) return null;
  return <points ref={points} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial color="#f1fbff" size={0.13} transparent opacity={0.82} sizeAttenuation depthWrite={false} />
  </points>;
}

function Stepper({ game, input, keys, settings, audio, onHud, onReady, wrapper, player, snow, beforeStep, intro, onIntroDone, record }: SceneProps & {
  player: MutableRefObject<THREE.Group | null>;
  snow: MutableRefObject<THREE.Points | null>;
}) {
  const { camera, gl } = useThree();
  const hudIn = useRef(0);
  const ready = useRef(false);
  const generation = useRef(game.current.carGeneration);
  const desiredCamera = useMemo(() => new THREE.Vector3(), []);
  const lookAt = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = game.current;
    beforeStep?.current?.(state, dt);
    const cinematic = intro?.current ?? null;
    const introStage = cinematic ? raceIntroStage(performance.now() - cinematic.startedAt, cinematic.racers.length) : null;
    if (cinematic && introStage?.stage === 'done') {
      if (intro) intro.current = null;
      if (state.phase === 'ready') startRace(state);
      onIntroDone?.();
    }
    const merged = mergeRaceInput(keys.current, input.current, settings.current.sensitivity);
    // A recorded race advances with the rounded frame values, exactly as the server replays them.
    const log = record?.current;
    let events: ReturnType<typeof stepRace> = [];
    if (log && state.phase === 'running') {
      const frame = packRaceFrame(dt, merged);
      const step = readRaceFrame(frame);
      if (step.time > 0) {
        if (log.length <= RACE_MAX_FRAMES) log.push(frame);
        events = stepRace(state, step.input, step.dt);
      }
    } else events = stepRace(state, merged, dt);
    for (const event of events) audio.current?.event(event);
    audio.current?.update(state.speed, merged.throttle);

    const updateCar = (group: THREE.Group | null, progress: number, lateral: number, heading: number, speed: number, time: number) => {
      if (!group) return;
      const point = trackPosition(progress, lateral);
      group.position.set(point.x, 0.05, point.z);
      group.rotation.y = point.yaw + heading;
      for (const wheel of (group.userData['wheels'] ?? []) as THREE.Object3D[]) wheel.rotation.x -= speed * dt * 0.72;
      const visual = group.userData['visual'] as THREE.Group | undefined;
      if (visual) {
        visual.position.y = Math.sin(time * 17) * Math.min(speed / 2500, 0.018);
        visual.rotation.z = THREE.MathUtils.lerp(visual.rotation.z, -heading * 0.13, 1 - Math.exp(-7 * dt));
      }
    };
    updateCar(player.current, state.progress, state.lateral, state.heading, state.speed, performance.now() / 1000);
    if (player.current) player.current.visible = state.explosionTime <= 0;

    const point = trackPosition(state.progress, state.lateral);
    const yaw = point.yaw + state.heading;
    const featuredIndex = cinematic && introStage?.stage === 'cars' ? introStage.index : -1;
    const featured = cinematic && featuredIndex >= 0 ? cinematic.racers[featuredIndex] : null;
    if (featured) {
      const view = trackPosition(featured.progress, featured.lateral);
      const side = featuredIndex % 2 === 0 ? 1 : -1;
      desiredCamera.set(
        view.x + Math.cos(view.yaw) * side * 4 + Math.sin(view.yaw) * 6.8,
        2.8,
        view.z - Math.sin(view.yaw) * side * 4 + Math.cos(view.yaw) * 6.8,
      );
      camera.position.lerp(desiredCamera, 1 - Math.exp(-12 * dt));
      lookAt.set(view.x, 0.85, view.z);
    } else {
      desiredCamera.set(point.x - Math.sin(yaw) * 10.5, 5.2, point.z - Math.cos(yaw) * 10.5);
      if (generation.current !== state.carGeneration) { generation.current = state.carGeneration; camera.position.copy(desiredCamera); }
      else camera.position.lerp(desiredCamera, 1 - Math.exp(-5 * dt));
      lookAt.set(point.x + Math.sin(yaw) * 9, 1.2, point.z + Math.cos(yaw) * 9);
    }
    camera.lookAt(lookAt);
    if (snow.current) snow.current.position.set(point.x, 0, point.z);

    hudIn.current += dt;
    if (hudIn.current >= 0.1 || events.length) {
      hudIn.current = 0;
      onHud({ phase: state.phase, speed: state.speed, timeLeft: state.timeLeft, progress: state.progress, collected: state.collected, boostTime: state.boostTime, magnetTime: state.magnetTime, bots: state.bots.map(bot => ({ progress: bot.progress, lateral: bot.lateral })) });
      if (wrapper.current) {
        wrapper.current.dataset['drawCalls'] = String(gl.info.render.calls);
        wrapper.current.dataset['triangles'] = String(gl.info.render.triangles);
      }
    }
    if (!ready.current) {
      ready.current = true;
      if (wrapper.current) wrapper.current.dataset['sceneReady'] = 'true';
      onReady();
    }
  }, -1);
  return null;
}

function World(props: SceneProps & { player: MutableRefObject<THREE.Group | null> }) {
  const snow = useRef<THREE.Points>(null);
  return <>
    <color attach="background" args={[props.winter ? '#a9c9db' : '#8aa6b8']} />
    <fog attach="fog" args={[props.winter ? '#b5cfdb' : '#91a9b4', 55, props.quality === 'low' ? 165 : 245]} />
    <hemisphereLight args={['#e5f5ff', '#526677', 1.65]} />
    <directionalLight position={[35, 60, -20]} intensity={2.25} color="#fff4df" castShadow={props.quality === 'high'} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-45} shadow-camera-right={45} shadow-camera-top={45} shadow-camera-bottom={-45} shadow-camera-far={180} />
    <Environment>
      <Lightformer intensity={1.8} position={[0, 8, 0]} scale={[14, 14, 1]} />
      <Lightformer intensity={1.1} color="#b6e5ff" position={[-8, 3, -4]} rotation-y={Math.PI / 2} scale={[18, 3, 1]} />
    </Environment>
    <Road winter={props.winter} />
    <Scenery winter={props.winter} quality={props.quality} />
    <Obstacles game={props.game} />
    <Diamonds game={props.game} />
    <PowerUps game={props.game} />
    <RecoveryHazards game={props.game} />
    <group ref={props.player}><RaceCarVisual key={props.game.current.carGeneration} car={props.car ?? props.game.current.car} /></group>
    <BotFleet game={props.game} />
    <Snow winter={props.winter} quality={props.quality} />
    <Stepper {...props} snow={snow} />
  </>;
}

export const DiamondScene = memo(function DiamondScene(props: SceneProps) {
  const player = useRef<THREE.Group>(null);
  return <Canvas
    shadows={props.quality === 'high' ? 'percentage' : false}
    dpr={props.quality === 'high' ? [1, 1.6] : 1}
    camera={{ position: [0, 5.2, -10.5], fov: 64, near: 0.1, far: 480 }}
    gl={{ antialias: props.quality !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: true }}
    onPointerMissed={event => event.preventDefault()}
  >
    <Suspense fallback={null}>
      <World {...props} player={player} />
    </Suspense>
  </Canvas>;
});

useGLTF.preload(rivalCarUrl.url);
useGLTF.preload(barrierUrl.url);
useGLTF.preload(pineUrl.url);
useGLTF.preload(realisticFirUrl.url);
useGLTF.preload(cabinUrl.url);
useGLTF.preload(citySkyscraperAUrl.url);
useGLTF.preload(citySkyscraperBUrl.url);
useGLTF.preload(citySkyscraperCUrl.url);
