import { useRef, type TouchEvent } from 'react';
import { swipeSide } from '@/lib/ex-search';

/** Writing fields, players and anything that scrolls sideways keep their own finger movement. */
function keepsTouch(target: EventTarget, root: Element): boolean {
  for (let node = target instanceof Element ? target : null; node && node !== root; node = node.parentElement) {
    if (node.matches('input, textarea, iframe, [data-noswipe]')) return true;
    if (node.scrollWidth > node.clientWidth + 8 && /auto|scroll/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

/** Reports a quick one-finger swipe to the left or right over the element. */
export function useSideSwipe(on: (side: 'left' | 'right') => void) {
  const start = useRef<{ x: number; y: number; at: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent<HTMLElement>) => {
      const touch = event.touches[0];
      start.current = event.touches.length === 1 && touch && !keepsTouch(event.target, event.currentTarget) ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp } : null;
    },
    onTouchEnd: (event: TouchEvent<HTMLElement>) => {
      const from = start.current; start.current = null;
      const touch = event.changedTouches[0];
      if (!from || !touch) return;
      const side = swipeSide(touch.clientX - from.x, touch.clientY - from.y, event.timeStamp - from.at);
      if (side) on(side);
    },
  };
}
