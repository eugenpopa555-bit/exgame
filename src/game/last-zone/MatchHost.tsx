import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import type { LastZoneMode, LastZoneSettings } from './modes';
import { BattleRoyaleEngine } from './br/BattleRoyaleEngine';
import { BattleRoyaleHud } from './br/BattleRoyaleHud';
import type { HudSnapshot } from './br/types';

interface MatchHostProps {
  mode: LastZoneMode;
  settings: LastZoneSettings;
  lang: 'ro' | 'ru';
  onExit: () => void;
}

export function MatchHost({ mode, settings, lang, onExit }: MatchHostProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);
  const { session, profile } = useAuth();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [matchKey, setMatchKey] = useState(0);
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    setStatus('loading');
    setErrorMsg(null);

    const playerId = session?.user?.id ?? `guest-${Math.random().toString(36).slice(2, 8)}`;
    const playerName = profile?.ff_nickname || 'EX Player';

    const engine = new BattleRoyaleEngine({
      canvas,
      mode,
      settings,
      playerId,
      playerName,
      onHudUpdate: (snap) => {
        if (!disposed) setHud(snap);
      },
    });
    engineRef.current = engine;

    (async () => {
      try {
        await engine.init();
        if (!disposed) setStatus('ready');
      } catch (err) {
        if (!disposed) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      }
    })();

    return () => {
      disposed = true;
      engineRef.current = null;
      engine.dispose();
    };
  }, [mode, settings, session?.user?.id, profile?.ff_nickname, matchKey]);

  return (
    <div className="lz-match-host" data-last-zone-match={status} data-scene-ready={status === 'ready' ? 'true' : 'false'}>
      <canvas ref={canvasRef} className="lz-match-canvas" />

      {status === 'ready' && hud && (
        <BattleRoyaleHud
          hud={hud}
          engine={engineRef.current}
          lang={lang}
          onExit={onExit}
          onRestart={() => setMatchKey((k) => k + 1)}
        />
      )}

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
          <p className="text-sm text-slate-300">{L('Se încarcă personajele 3D și insula…', 'Загрузка 3D-персонажей и острова…')}</p>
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