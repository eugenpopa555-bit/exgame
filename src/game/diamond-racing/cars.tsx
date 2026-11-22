import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import { SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import { Button } from '@/components/ui/button';
import coupe from '@/assets/models/ex-coupe.glb.asset.json';
import sedan from '@/assets/models/ex-sedan.glb.asset.json';
import type { RaceCar } from './rules';
import { useRacePalette } from './palette';

const urls = { coupe: coupe.url, sedan: sedan.url };
export function RaceCarVisual({ car }: { car: RaceCar }) {
  const { scene } = useGLTF(urls[car]);
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene]);
  useLayoutEffect(() => {
    clone.traverse(object => { if (object instanceof THREE.Mesh) { object.castShadow = true; object.receiveShadow = true; } });
  }, [clone]);
  return <primitive object={clone} />;
}

function Turntable({ car, x }: { car: RaceCar; x: number }) {
  const palette = useRacePalette();
  const turn = useRef<THREE.Group>(null);
  useFrame((_, delta) => { if (turn.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) turn.current.rotation.y += Math.min(delta, .05) * .45; });
  if (!palette) return null;
  return <group position-x={x}>
    <mesh position-y={-.14} receiveShadow><cylinderGeometry args={[2.65, 2.75, .22, 64]} /><meshStandardMaterial color={palette['platform']} metalness={.75} roughness={.3} /></mesh>
    <mesh rotation-x={-Math.PI / 2} position-y={-.018}><ringGeometry args={[2.58, 2.65, 64]} /><meshBasicMaterial color={palette['platform-rim']} /></mesh>
    <group ref={turn} rotation-y={.35}><RaceCarVisual car={car} /></group>
  </group>;
}

export function CarPicker({ lang, value, onChange, onConfirm, onClose, busy = false }: { lang: string; value: RaceCar; onChange: (car: RaceCar) => void; onConfirm: () => void; onClose: () => void; busy?: boolean }) {
  const palette = useRacePalette();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  if (!palette) return null;
  return <section className="race-garage" role="dialog" aria-modal="true" aria-label={L('Alege mașina', 'Выбери машину')}>
    <Canvas camera={{ position: [0, 6.2, 13.5], fov: 42 }} dpr={1}>
      <color attach="background" args={[palette['garage-background']]} />
      <hemisphereLight intensity={2.4} args={[palette['garage-light'], palette['garage-ground']]} />
      <directionalLight position={[0, 8, 4]} intensity={3} />
      <Environment><Lightformer intensity={3} position={[0, 5, 0]} scale={[16, 8, 1]} /><Lightformer intensity={2} position={[-6, 3, 2]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} /></Environment>
      <Suspense fallback={null}><Turntable car="coupe" x={-3.25} /><Turntable car="sedan" x={3.25} /></Suspense>
    </Canvas>
    <header className="race-garage-heading"><Button variant="ghost" size="icon" onClick={onClose} aria-label={L('Înapoi', 'Назад')}>‹</Button><h2>{L('ALEGE MAȘINA', 'ВЫБЕРИ МАШИНУ')}</h2><span>EX GARAGE</span></header>
    <div className="race-garage-choices" role="group" aria-label={L('Mașini', 'Машины')}>
      <Button variant="outline" className={value === 'coupe' ? 'is-selected' : ''} aria-pressed={value === 'coupe'} onClick={() => onChange('coupe')}>{value === 'coupe' ? '●' : '○'} EX COUPE · CSL</Button>
      <Button variant="outline" className={value === 'sedan' ? 'is-selected' : ''} aria-pressed={value === 'sedan'} onClick={() => onChange('sedan')}>{value === 'sedan' ? '●' : '○'} EX SEDAN · GT</Button>
    </div>
    <footer className="race-garage-footer"><Button className="race-start-button" disabled={busy} onClick={onConfirm}>{busy ? '…' : L('CONTINUĂ', 'ПРОДОЛЖИТЬ')} ›</Button></footer>
  </section>;
}

useGLTF.preload(coupe.url);
useGLTF.preload(sedan.url);