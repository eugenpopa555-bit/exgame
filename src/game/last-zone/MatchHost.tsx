import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LastZoneMode, LastZoneSettings } from './modes';
import './engine/styles/main.css';

interface MatchHostProps {
  mode: LastZoneMode;
  settings: LastZoneSettings;
  lang: 'ro' | 'ru';
  onExit: () => void;
}

export function MatchHost({ mode, settings, lang, onExit }: MatchHostProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);

  useEffect(() => {
    const canvas = canvasRef.current;
    const uiRoot = uiRef.current;
    if (!canvas || !uiRoot) return;

    let disposed = false;
    let activeGame: { dispose?: () => void } | null = null;

    (async () => {
      try {
        const { createGame } = await import('./engine/core/engine.js');
        if (disposed) return;
        const { game, loading } = await createGame({ canvas, uiRoot });
        if (disposed) {
          game.dispose?.();
          return;
        }
        activeGame = game;

        // Apply sensitivity from EX LAST ZONE settings if camera/input exposes it
        const look = game.services?.get?.('pointerLook') as { sensitivity?: number } | undefined;
        if (look && typeof look.sensitivity === 'number') {
          look.sensitivity = 0.001 + (settings.sensitivityGeneral / 100) * 0.004;
        }

        await loading.warmup(game);
        if (disposed) {
          game.dispose?.();
          return;
        }
        game.start();
        await loading.hide();

        // Drop straight into gameplay without showing the old standalone menu
        const menu = game.getSystem?.('menu') as { close?: () => void } | undefined;
        menu?.close?.();

        setStatus('ready');
      } catch (err) {
        if (!disposed) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      }
    })();

    return () => {
      disposed = true;
      try {
        activeGame?.dispose?.();
      } catch {
        // ignore teardown errors
      }
    };
  }, [settings.sensitivityGeneral]);

  return (
    <div className="lz-match-host" data-last-zone-match={status}>
      <canvas ref={canvasRef} className="lz-match-canvas" />
      <div ref={uiRef} className="lz-match-ui" />

      {/* Always-accessible Lobby Return + Mode badge */}
      <div className="pointer-events-none fixed left-3 top-[max(8px,env(safe-area-inset-top))] z-40 flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onExit}
          className="pointer-events-auto h-8 gap-1.5 border border-white/20 bg-black/70 px-2.5 text-xs font-bold text-white hover:bg-black/90"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {L('LOBBY', 'ЛОББИ')}
        </Button>
        <span className="rounded border border-amber-400/40 bg-black/65 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          {lang === 'ru' ? mode.titleRu : mode.titleRo}
        </span>
      </div>

      {status === 'loading' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#0a0816]/95 text-center">
          <p className="font-display text-2xl italic tracking-wider text-amber-300">EX LAST ZONE</p>
          <p className="text-sm text-slate-300">{L('Se încarcă harta 3D și armele…', 'Загрузка 3D-карты и оружия…')}</p>
        </div>
      )}

      {status === 'error' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0a0816]/95 p-6 text-center">
          <ShieldAlert className="h-10 w-10 text-amber-400" />
          <p className="font-display text-lg text-white">{L('Nu s-a putut porni meciul 3D', 'Не удалось запустить 3D-матч')}</p>
          {errorMsg && <p className="max-w-sm text-xs text-slate-400">{errorMsg}</p>}
          <Button type="button" onClick={onExit}>{L('Înapoi în Lobby', 'Назад в лобби')}</Button>
        </div>
      )}
    </div>
  );
}