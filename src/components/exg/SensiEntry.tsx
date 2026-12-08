import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useHomeButtons } from '@/lib/home-buttons';
import artwork from '@/assets/sensi-skull.png.asset.json';

const KEY = 'ex-sensi-entry';
const fit = (p: { x: number; y: number }) => ({ x: Math.max(0, Math.min(innerWidth - 68, p.x)), y: Math.max(0, Math.min(innerHeight - 100, p.y)) });

/** Movable Home button that opens the sensitivity page. */
export function SensiEntry() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const { hidden, revealed } = useHomeButtons();
  const go = useNavigate();
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const gesture = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) setPosition(fit(p));
    } catch {}
    const resize = () => setPosition((p) => (p ? fit(p) : p));
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  if (!userId || (hidden.sensi && !revealed)) return null;
  const open = () => void go({ to: '/sensi' });
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={lang === 'ru' ? 'Настройки чувствительности' : 'Setări de sensibilitate'}
      className="social-floating sensi-floating"
      style={{ '--sensi-mask': `url(${artwork.url})`, ...(position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : {}) } as CSSProperties}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        gesture.current = { x: e.clientX, y: e.clientY, ox: r.x, oy: r.y, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (!g) return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (Math.abs(dx) + Math.abs(dy) > 8) g.moved = true;
        if (g.moved) setPosition(fit({ x: g.ox + dx, y: g.oy + dy }));
      }}
      onPointerUp={() => {
        const g = gesture.current;
        gesture.current = null;
        if (!g) return;
        if (g.moved) { if (position) try { localStorage.setItem(KEY, JSON.stringify(position)); } catch {} }
        else open();
      }}
      onPointerCancel={() => { gesture.current = null; }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(); }}
    >
      <img src={artwork.url} alt="" draggable={false} width={68} height={68} />
    </Button>
  );
}
