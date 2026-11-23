import { useRef, useState } from 'react';
import { Crosshair, Heart, Package, RotateCw, Shield, Skull, Trophy, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ISLAND_RADIUS } from './mapData';
import { WEAPONS, type HudSnapshot, type WeaponId } from './types';
import type { BattleRoyaleEngine } from './BattleRoyaleEngine';

interface BattleRoyaleHudProps {
  hud: HudSnapshot;
  engine: BattleRoyaleEngine | null;
  lang: 'ro' | 'ru';
  onExit: () => void;
  onRestart: () => void;
}

export function BattleRoyaleHud({ hud, engine, lang, onExit, onRestart }: BattleRoyaleHudProps) {
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const joyOriginRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyOriginRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { id: e.pointerId, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = joyOriginRef.current;
    if (!origin || origin.id !== e.pointerId || !engine) return;
    const maxR = 44;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const nx = dist > 0.01 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 0.01 ? (dy / dist) * (clamped / maxR) : 0;
    setJoyKnob({ x: nx * maxR, y: ny * maxR });
    engine.input.moveX = nx;
    engine.input.moveZ = ny;
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current || joyOriginRef.current.id !== e.pointerId) return;
    joyOriginRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    if (engine) {
      engine.input.moveX = 0;
      engine.input.moveZ = 0;
    }
  };

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookTouchRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookTouchRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = lookTouchRef.current;
    if (!prev || prev.id !== e.pointerId || !engine) return;
    engine.rotateCamera(e.clientX - prev.x, e.clientY - prev.y);
    prev.x = e.clientX;
    prev.y = e.clientY;
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookTouchRef.current?.id === e.pointerId) {
      lookTouchRef.current = null;
    }
  };

  const mapSize = 96;
  const toMapCoord = (v: number) => ((v + ISLAND_RADIUS) / (ISLAND_RADIUS * 2)) * mapSize;
  const zoneR = (hud.zone.radius / (ISLAND_RADIUS * 2)) * mapSize;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none overflow-hidden text-white">
      {/* Full-screen camera drag surface on right 65% */}
      <div
        className="pointer-events-auto fixed inset-y-0 right-0 w-[68%] touch-none"
        onPointerDown={handleLookStart}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
      />

      {/* Damage / Storm red vignette */}
      {(hud.damageFlash > 0.02 || hud.inStorm) && (
        <div
          className="fixed inset-0 transition-opacity"
          style={{
            boxShadow: `inset 0 0 90px ${hud.inStorm ? 'rgba(56,189,248,0.55)' : 'rgba(239,68,68,0.65)'}`,
            opacity: hud.inStorm ? 0.85 : Math.min(1, hud.damageFlash * 2),
          }}
        />
      )}

      {/* Top-right Alive / Kills / Minimap */}
      <div className="fixed right-3 top-[max(8px,env(safe-area-inset-top))] flex items-start gap-2.5">
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/65 px-2.5 py-1 text-xs font-bold">
            <span className="text-amber-300">{L('ÎN VIAȚĂ', 'ЖИВЫХ')}: {hud.aliveCount}</span>
            <span className="text-white/30">|</span>
            <span className="flex items-center gap-1 text-rose-400">
              <Skull className="h-3.5 w-3.5" /> {hud.kills}
            </span>
            {hud.remotePlayersCount > 0 && (
              <>
                <span className="text-white/30">|</span>
                <span className="text-sky-300">ONLINE +{hud.remotePlayersCount}</span>
              </>
            )}
          </div>
          <div className="rounded bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
            {hud.zone.shrinking
              ? L('ZONA SE MICȘOREAZĂ!', 'ЗОНА СУЖАЕТСЯ!')
              : `${L('ZONA', 'ЗОНА')} ${hud.zone.phase} · ${Math.max(0, Math.ceil(hud.zone.timer))}s`}
          </div>
          {hud.killFeed.map((k) => (
            <div key={k.id} className="rounded bg-black/60 px-2 py-0.5 text-[10px] text-slate-200">
              <span className="font-bold text-amber-300">{k.killer}</span>
              <span className="mx-1 text-rose-400">[{k.weapon}{k.headshot ? ' HS' : ''}]</span>
              <span>{k.victim}</span>
            </div>
          ))}
        </div>

        {/* Minimap */}
        <div
          className="relative overflow-hidden rounded-lg border border-white/25 bg-[#1e3a2f]/90 shadow-lg"
          style={{ width: mapSize, height: mapSize }}
        >
          <svg width={mapSize} height={mapSize} className="block">
            <circle
              cx={toMapCoord(hud.zone.centerX)}
              cy={toMapCoord(hud.zone.centerZ)}
              r={Math.max(2, zoneR)}
              fill="rgba(56,189,248,0.12)"
              stroke="#38bdf8"
              strokeWidth="1.5"
            />
            {hud.actors.map((a) => (
              <circle
                key={a.id}
                cx={toMapCoord(a.x)}
                cy={toMapCoord(a.z)}
                r={a.kind === 'player' ? 3.5 : 2.3}
                fill={a.kind === 'player' ? '#facc15' : a.kind === 'remote' ? '#38bdf8' : '#ef4444'}
              />
            ))}
          </svg>
        </div>
      </div>

      {/* Center crosshair */}
      {hud.phase === 'combat' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className={`relative flex items-center justify-center ${hud.ads ? 'scale-75' : 'scale-100'} transition-transform`}>
            <div className="h-1 w-1 rounded-full bg-amber-300 shadow" />
            <div className="absolute -top-3 h-2 w-0.5 bg-white/85" />
            <div className="absolute -bottom-3 h-2 w-0.5 bg-white/85" />
            <div className="absolute -left-3 h-0.5 w-2 bg-white/85" />
            <div className="absolute -right-3 h-0.5 w-2 bg-white/85" />
            {hud.hitMarker !== 'none' && (
              <div
                className={`absolute h-5 w-5 rotate-45 border-2 ${hud.hitMarker === 'head' ? 'border-rose-500' : 'border-amber-300'}`}
              />
            )}
          </div>
        </div>
      )}

      {/* Plane / Freefall / Parachute action prompt */}
      {(hud.phase === 'plane' || hud.phase === 'freefall' || hud.phase === 'parachute') && (
        <div className="pointer-events-auto fixed bottom-20 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
          <div className="rounded-full border border-white/20 bg-black/70 px-3 py-1 text-xs font-bold text-amber-300">
            {hud.phase === 'plane'
              ? L('AVION DE TRANSPORT · ALEGE LOCUL DE SĂRITURĂ', 'САМОЛЁТ · ВЫБЕРИ МЕСТО ПРЫЖКА')
              : `${L('ALTITUDINE', 'ВЫСОТА')}: ${hud.altitude}m`}
          </div>
          {hud.phase === 'plane' && (
            <Button
              type="button"
              onClick={() => engine?.jumpFromPlane()}
              className="h-11 rounded-full bg-amber-500 px-8 font-display text-sm font-black tracking-wider text-black hover:bg-amber-400"
            >
              {L('SARI DIN AVION', 'ПРЫГНУТЬ')}
            </Button>
          )}
          {hud.phase === 'freefall' && (
            <Button
              type="button"
              onClick={() => engine?.deployParachute()}
              className="h-10 rounded-full bg-sky-500 px-7 text-xs font-black tracking-wider text-black hover:bg-sky-400"
            >
              {L('DESCHIDE PARAȘUTA', 'ОТКРЫТЬ ПАРАШЮТ')}
            </Button>
          )}
        </div>
      )}

      {/* Nearby Loot Pickup */}
      {hud.phase === 'combat' && hud.nearbyLoot && (
        <div className="pointer-events-auto fixed bottom-28 left-1/2 -translate-x-1/2">
          <Button
            type="button"
            size="sm"
            onClick={() => engine?.pickupNearbyLoot()}
            className="gap-1.5 border border-amber-400/60 bg-black/80 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
          >
            <Package className="h-3.5 w-3.5" />
            {L('IA', 'ВЗЯТЬ')}:{' '}
            {hud.nearbyLoot.kind === 'weapon' && hud.nearbyLoot.weaponId
              ? WEAPONS[hud.nearbyLoot.weaponId].name
              : hud.nearbyLoot.kind.toUpperCase()}
          </Button>
        </div>
      )}

      {/* Bottom-left Virtual Joystick + Character Switch */}
      <div className="pointer-events-auto fixed bottom-5 left-5 flex items-end gap-3">
        <div
          className="relative flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-white/25 bg-black/35"
          onPointerDown={handleJoyStart}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyEnd}
          onPointerCancel={handleJoyEnd}
        >
          <div
            className="h-11 w-11 rounded-full border-2 border-amber-300/80 bg-amber-400/35 shadow"
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
          />
        </div>
        <button
          type="button"
          onClick={() => engine?.switchGender()}
          className="flex h-9 items-center gap-1 rounded-full border border-white/20 bg-black/65 px-2.5 text-[10px] font-bold text-slate-200"
          title={L('Schimbă personaj', 'Сменить персонажа')}
        >
          <UserRound className="h-3.5 w-3.5 text-amber-300" />
          {hud.gender === 'male' ? 'M' : 'F'}
        </button>
      </div>

      {/* Bottom-center HP / Armor / Weapon Bar */}
      {hud.phase === 'combat' && (
        <div className="pointer-events-auto fixed bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
          <div className="flex items-center gap-1.5">
            {(['m4a1', 'mp5', 'awm'] as WeaponId[]).map((wid) => {
              const owned = hud.ownedWeapons.includes(wid);
              const active = hud.weaponId === wid;
              return (
                <button
                  key={wid}
                  type="button"
                  disabled={!owned}
                  onClick={() => engine?.selectWeapon(wid)}
                  className={`rounded border px-2.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : owned
                        ? 'border-white/20 bg-black/60 text-slate-200'
                        : 'border-white/10 bg-black/30 text-slate-500'
                  }`}
                >
                  {WEAPONS[wid].name}
                </button>
              );
            })}
          </div>
          <div className="flex w-56 flex-col gap-1 rounded-lg border border-white/15 bg-black/65 p-1.5">
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <Shield className="h-3 w-3 text-sky-400" />
              <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/15">
                <div className="h-full bg-sky-400" style={{ width: `${hud.armor}%` }} />
              </div>
              <span className="w-7 text-right text-sky-300">{hud.armor}</span>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <Heart className="h-3 w-3 text-emerald-400" />
              <div className="h-2 flex-1 overflow-hidden rounded bg-white/15">
                <div className="h-full bg-emerald-400" style={{ width: `${hud.hp}%` }} />
              </div>
              <span className="w-7 text-right text-emerald-300">{hud.hp}</span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-right Action Buttons: FIRE, AIM, JUMP, CROUCH, RELOAD, MEDKIT */}
      {hud.phase === 'combat' && (
        <div className="pointer-events-auto fixed bottom-4 right-4 flex items-end gap-2.5">
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => engine?.useMedkit()}
              className="flex h-10 w-10 flex-col items-center justify-center rounded-full border border-emerald-400/50 bg-black/70 text-[10px] font-bold text-emerald-300"
            >
              <Heart className="h-3.5 w-3.5" />
              <span>{hud.medkits}</span>
            </button>
            <button
              type="button"
              onClick={() => engine?.toggleCrouch()}
              className={`flex h-11 w-11 items-center justify-center rounded-full border text-[10px] font-bold ${
                hud.crouching ? 'border-amber-400 bg-amber-500/35 text-amber-200' : 'border-white/25 bg-black/65 text-white'
              }`}
            >
              {L('JOS', 'ПРИС')}
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (engine) engine.input.ads = !engine.input.ads;
              }}
              className={`flex h-12 w-12 items-center justify-center rounded-full border text-xs font-bold ${
                hud.ads ? 'border-amber-400 bg-amber-500/35 text-amber-200' : 'border-white/25 bg-black/65 text-white'
              }`}
            >
              <Crosshair className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => engine?.triggerJump()}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/65 text-[10px] font-bold text-white"
            >
              {L('SARI', 'ПРЫЖ')}
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => engine?.startReload()}
              className="flex h-11 w-11 flex-col items-center justify-center rounded-full border border-white/25 bg-black/65 text-[9px] font-bold text-slate-200"
            >
              <RotateCw className={`h-3.5 w-3.5 ${hud.reloading ? 'animate-spin text-amber-300' : ''}`} />
              <span>{hud.ammoInMag}/{hud.ammoReserve}</span>
            </button>
            <button
              type="button"
              onPointerDown={() => {
                if (engine) engine.input.firing = true;
              }}
              onPointerUp={() => {
                if (engine) engine.input.firing = false;
              }}
              onPointerLeave={() => {
                if (engine) engine.input.firing = false;
              }}
              className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500/80 font-display text-xs font-black tracking-wider text-black shadow-lg active:scale-95"
            >
              FIRE
            </button>
          </div>
        </div>
      )}

      {/* Victory / Eliminated End Overlay */}
      {(hud.phase === 'victory' || hud.phase === 'eliminated') && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 p-6 text-center backdrop-blur-sm">
          {hud.phase === 'victory' ? (
            <Trophy className="h-14 w-14 text-amber-400" />
          ) : (
            <Skull className="h-14 w-14 text-rose-500" />
          )}
          <h2 className="font-display text-3xl font-black tracking-wider text-white">
            {hud.phase === 'victory' ? L('BOOYAH! VICTORIE!', 'ПОБЕДА! BOOYAH!') : L('ELIMINAT', 'ВЫБЫЛ')}
          </h2>
          <p className="text-sm text-slate-300">
            {L('Eliminări', 'Убийств')}: <strong className="text-amber-300">{hud.kills}</strong>
          </p>
          <div className="flex gap-3">
            <Button type="button" onClick={onRestart} className="bg-amber-500 font-bold text-black hover:bg-amber-400">
              {L('Joacă din nou', 'Играть снова')}
            </Button>
            <Button type="button" variant="secondary" onClick={onExit}>
              {L('Înapoi în Lobby', 'Назад в лобби')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}