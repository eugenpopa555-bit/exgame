import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import brSoldierModel from '@/assets/models/br-soldier.glb.asset.json';
import brFemaleModel from '@/assets/models/br-female.glb.asset.json';
import type { CharacterGender } from './types';

export interface LoadedCharacterAssets {
  male: GLTF;
  female: GLTF;
}

let cachedAssetsPromise: Promise<LoadedCharacterAssets> | null = null;

export function loadCharacterAssets(): Promise<LoadedCharacterAssets> {
  if (!cachedAssetsPromise) {
    const loader = new GLTFLoader();
    cachedAssetsPromise = Promise.all([
      loader.loadAsync(brSoldierModel.url),
      loader.loadAsync(brFemaleModel.url),
    ]).then(([male, female]) => ({ male, female }));
  }
  return cachedAssetsPromise;
}

export interface CharacterRigInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<'Idle' | 'Walk' | 'Run', THREE.AnimationAction>>;
  activeAnim: 'Idle' | 'Walk' | 'Run';
  setAnim: (name: 'Idle' | 'Walk' | 'Run') => void;
  setCrouch: (crouching: boolean) => void;
  update: (dt: number) => void;
}

function createTacticalRifle(): THREE.Group {
  const gun = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.42, metalness: 0.72 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x2c343f, roughness: 0.65, metalness: 0.25 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.6 });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.46), darkMetal);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), darkMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.38);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.1, 0.22), polymer);
  stock.position.set(0, -0.01, 0.3);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.08), accent);
  mag.position.set(0, -0.12, -0.04);
  mag.rotation.x = 0.22;
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), darkMetal);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.09, 0.02);

  gun.add(receiver, barrel, stock, mag, scope);
  return gun;
}

export function createCharacterRig(
  assets: LoadedCharacterAssets,
  gender: CharacterGender,
  tintHex?: number,
): CharacterRigInstance {
  const source = gender === 'female' ? assets.female : assets.male;
  const root = new THREE.Group();
  const cloned = SkeletonUtils.clone(source.scene);

  // Normalize height to ~1.78m and face forward (-Z)
  const box = new THREE.Box3().setFromObject(cloned);
  const size = box.getSize(new THREE.Vector3());
  const targetHeight = gender === 'female' ? 1.72 : 1.8;
  const scale = size.y > 0.01 ? targetHeight / size.y : 1;
  cloned.scale.setScalar(scale);

  const postBox = new THREE.Box3().setFromObject(cloned);
  cloned.position.y -= postBox.min.y;

  // Soldier.glb faces -Z by default; Michelle.glb faces +Z so flip her 180deg
  if (gender === 'female') {
    cloned.rotation.y = Math.PI;
  }

  let rightHandBone: THREE.Object3D | null = null;
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (tintHex !== undefined && mesh.material) {
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
        mat.color.lerp(new THREE.Color(tintHex), 0.28);
        mesh.material = mat;
      }
    }
    if (!rightHandBone && /righthand|hand_r/i.test(obj.name)) {
      rightHandBone = obj;
    }
  });

  // Attach tactical rifle to character right hand or chest side
  const rifle = createTacticalRifle();
  if (rightHandBone) {
    rifle.scale.setScalar(1 / scale);
    rifle.position.set(0.05 / scale, 0.06 / scale, 0.04 / scale);
    rifle.rotation.set(Math.PI * 0.48, 0, Math.PI * 0.5);
    (rightHandBone as THREE.Object3D).add(rifle);
  } else {
    rifle.position.set(0.28, 1.18, -0.35);
    root.add(rifle);
  }

  root.add(cloned);

  const mixer = new THREE.AnimationMixer(cloned);
  const actions: Partial<Record<'Idle' | 'Walk' | 'Run', THREE.AnimationAction>> = {};

  if (gender === 'male') {
    for (const clip of source.animations) {
      if (clip.name === 'Idle' || clip.name === 'Walk' || clip.name === 'Run') {
        actions[clip.name] = mixer.clipAction(clip);
      }
    }
  } else if (source.animations[0]) {
    // Female GLB ships with a dance clip; reuse it gently slowed for idle/move or T-pose-free motion
    const baseAction = mixer.clipAction(source.animations[0]);
    actions.Idle = baseAction;
    actions.Walk = baseAction;
    actions.Run = baseAction;
  }

  let activeAnim: 'Idle' | 'Walk' | 'Run' = 'Idle';
  if (actions.Idle) {
    actions.Idle.play();
    if (gender === 'female') actions.Idle.timeScale = 0.22;
  }

  let isCrouching = false;
  let walkBobTime = 0;

  return {
    root,
    mixer,
    actions,
    activeAnim,
    setAnim(name) {
      if (activeAnim === name) return;
      const prev = actions[activeAnim];
      const next = actions[name];
      activeAnim = name;
      if (gender === 'female' && next) {
        next.timeScale = name === 'Run' ? 1.15 : name === 'Walk' ? 0.65 : 0.18;
        return;
      }
      if (prev && next && prev !== next) {
        next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        prev.crossFadeTo(next, 0.18, false);
      }
    },
    setCrouch(crouching) {
      isCrouching = crouching;
      cloned.scale.set(scale, scale * (crouching ? 0.72 : 1), scale);
    },
    update(dt) {
      mixer.update(dt);
      if (activeAnim !== 'Idle' && !isCrouching) {
        walkBobTime += dt * (activeAnim === 'Run' ? 11 : 7);
        cloned.position.y = -postBox.min.y + Math.abs(Math.sin(walkBobTime)) * 0.04;
      } else {
        cloned.position.y = -postBox.min.y;
      }
    },
  };
}