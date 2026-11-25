import { useEffect, useRef, useState } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { readDraughts } from '@/lib/draughts.functions';
import { useDraughtsRooms } from '@/lib/use-draughts-rooms';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { bubblePixels, bubblePosition, isLiveDraughtsRoom, parseBubblePosition, resumableDraughtsRoom, type BubblePosition } from '@/lib/draughts-return';
import cover from '@/assets/draughts-cover.png.asset.json';

export function DraughtsRoomReturn() {
  const { userId, ready } = useAuth();
  const path = useRouterState({ select: state => state.location.pathname });
  const schedules = useGameSchedules();
  const rooms = useDraughtsRooms();
  const membership = resumableDraughtsRoom(rooms.data);
  const id = membership?.room_id;
  const read = useServerFn(readDraughts);
  const qc = useQueryClient();
  const visible = ready && !!userId && isGameVisible(schedules.data, 'russian-draughts');
  // Keep a minimized waiting room discoverable. The original server clocks still run.
  // The game page owns its heartbeat while mounted; no duplicate timer there.
  const snapshot = useQuery({
    queryKey: ['draughts', id, userId],
    queryFn: () => read({ data: { room: id ?? '' } }),
    enabled: visible && !!id && path !== '/gaming/dame',
    refetchInterval: 15000,
    retry: 1,
  });
  const status = snapshot.data?.room.status;
  useEffect(() => {
    if (snapshot.isError || (status && !isLiveDraughtsRoom(status))) void qc.invalidateQueries({ queryKey: ['my-draughts', userId] });
  }, [status, snapshot.isError, qc, userId]);
  if (!visible || !id || !userId || (snapshot.isError && !snapshot.data) || (status && !isLiveDraughtsRoom(status)) ||
    path === '/auth' || path.startsWith('/gaming/')) return null;
  return <RoomReturnButton key={userId} userId={userId} roomId={id} />;
}

function RoomReturnButton({ userId, roomId }: { userId: string; roomId: string }) {
  const { lang } = useI18n();
  const label = lang === 'ru' ? 'Вернуться в комнату · Шашки' : 'Revino în cameră · Dame';
  const key = `ex-draughts-return-position:${userId}`;
  const [position, setPosition] = useState<BubblePosition>({ x: 1, y: 0.5 });
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);
  const positionRef = useRef(position);
  const drag = useRef<{ pointer: number; x: number; y: number; origin: BubblePosition; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    try {
      const saved = parseBubblePosition(localStorage.getItem(key));
      if (saved) { positionRef.current = saved; setPosition(saved); }
    } catch { /* Storage is optional. */ }
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [key]);
  if (!viewport) return null;
  const pixels = bubblePixels(position, viewport.width, viewport.height);
  return <Button asChild variant="ghost" size="icon" className="fixed z-40 h-16 w-16 touch-none select-none rounded-full border-2 border-secondary bg-background p-0 shadow-glow hover:bg-background focus-visible:ring-secondary" style={{ left: pixels.x, top: pixels.y }}>
    <Link to="/gaming/dame" search={{ room: roomId }} aria-label={label} title={label} draggable={false}
      onClickCapture={event => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        suppressClick.current = false;
        drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, origin: pixels, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const current = drag.current;
        if (!current || current.pointer !== event.pointerId) return;
        const dx = event.clientX - current.x, dy = event.clientY - current.y;
        if (Math.hypot(dx, dy) > 7) current.moved = true;
        if (!current.moved) return;
        suppressClick.current = true;
        const next = bubblePosition(current.origin.x + dx, current.origin.y + dy, viewport.width, viewport.height);
        positionRef.current = next;
        setPosition(next);
      }}
      onPointerUp={event => {
        const current = drag.current;
        if (!current || current.pointer !== event.pointerId) return;
        if (current.moved) { try { localStorage.setItem(key, JSON.stringify(positionRef.current)); } catch { /* Storage is optional. */ } }
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => { drag.current = null; suppressClick.current = true; }}>
      <img src={cover.url} alt="" draggable={false} width={64} height={64} className="pointer-events-none h-full w-full rounded-full object-cover" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border border-secondary bg-background text-secondary"><RotateCcw className="h-3.5 w-3.5" /></span>
    </Link>
  </Button>;
}