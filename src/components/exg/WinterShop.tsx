import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import music from "@/assets/winterlands-lobby.mp3.asset.json";

/** Decorative scene only: never owns products, prices or checkout state. */
export function WinterSnow() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = host.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    // Starts after the page is on screen, so arriving here (for example on leaving a game) is not held up by decoration.
    const start = window.setTimeout(() => void import("three").then((THREE) => {
      if (cancelled) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false }); }
      catch { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      node.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 40);
      camera.position.z = 12;
      const flake = document.createElement("canvas");
      flake.width = flake.height = 64;
      const ctx = flake.getContext("2d");
      if (!ctx) { renderer.dispose(); renderer.domElement.remove(); return; }
      const snowColor = getComputedStyle(node).getPropertyValue("--winter-snow").trim();
      ctx.strokeStyle = snowColor;
      ctx.lineWidth = 3;
      ctx.translate(32, 32);
      for (let arm = 0; arm < 6; arm++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 25);
        ctx.moveTo(0, 16); ctx.lineTo(-7, 21);
        ctx.moveTo(0, 16); ctx.lineTo(7, 21); ctx.stroke();
      }
      const texture = new THREE.CanvasTexture(flake);
      const geometry = new THREE.BufferGeometry();
      const count = 160;
      const positions = new Float32Array(count * 3);
      const speeds = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 26;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 26;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
        speeds[i] = 0.6 + Math.random() * 0.9;
      }
      const positionAttribute = new THREE.BufferAttribute(positions, 3);
      geometry.setAttribute("position", positionAttribute);
      const material = new THREE.PointsMaterial({ map: texture, size: 0.18, transparent: true, opacity: 0.65, depthWrite: false });
      scene.add(new THREE.Points(geometry, material));
      const resize = () => {
        renderer.setSize(node.clientWidth, node.clientHeight);
        camera.aspect = node.clientWidth / Math.max(node.clientHeight, 1);
        camera.updateProjectionMatrix();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(node); resize();
      let previous = 0;
      renderer.setAnimationLoop((time) => {
        const dt = previous ? Math.min((time - previous) / 1000, 0.05) : 0;
        previous = time;
        if (document.hidden) return;
        for (let i = 0; i < count; i++) {
          const y = (positions[i * 3 + 1] ?? 0) - (speeds[i] ?? 1) * dt;
          positions[i * 3 + 1] = y < -13 ? 13 : y;
          positions[i * 3] = (positions[i * 3] ?? 0) + Math.sin(time * 0.0003 + i) * dt * 0.2;
        }
        positionAttribute.needsUpdate = true;
        renderer.render(scene, camera);
        node.dataset['sceneReady'] = "true";
      });
      dispose = () => {
        observer.disconnect(); renderer.setAnimationLoop(null);
        geometry.dispose(); material.dispose(); texture.dispose(); renderer.dispose();
        renderer.domElement.remove();
      };
    }), 450);
    return () => { cancelled = true; window.clearTimeout(start); dispose?.(); };
  }, []);
  return <div ref={host} aria-hidden="true" className="winter-snow" />;
}

export function WinterMusic() {
  const { lang } = useI18n();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const preference = useRef(false);
  useEffect(() => {
    const track = audio.current;
    if (!track) return;
    preference.current = localStorage.getItem("exg-shop-muted") === "true";
    track.volume = 0.3;
    const start = () => {
      if (!preference.current) void track.play().catch(() => {});
    };
    const visibility = () => { if (document.hidden) track.pause(); else start(); };
    start();
    document.addEventListener("pointerdown", start);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("pointerdown", start);
      document.removeEventListener("visibilitychange", visibility);
      track.pause();
    };
  }, []);
  const label = playing ? (lang === "ru" ? "Выключить музыку" : "Oprește muzica") : (lang === "ru" ? "Включить музыку" : "Pornește muzica");
  return <>
    <audio ref={audio} src={music.url} loop preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    <Button variant="outline" size="icon" className="winter-sound shrink-0" aria-label={label} title={label} aria-pressed={playing} onPointerDown={(event) => event.stopPropagation()} onClick={() => {
      const track = audio.current;
      if (!track) return;
      const mute = !track.paused;
      preference.current = mute;
      localStorage.setItem("exg-shop-muted", String(mute));
      if (mute) track.pause(); else void track.play().catch(() => setPlaying(false));
    }}>{playing ? <Volume2 /> : <VolumeX />}</Button>
  </>;
}