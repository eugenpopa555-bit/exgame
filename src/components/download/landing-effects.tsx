import { useEffect, type RefObject } from 'react';

/**
 * Lightweight page effects for the public download page: scroll reveals,
 * 3D pointer tilt and drifting embers. Everything animates transform/opacity only, is set up
 * after hydration and stays off for visitors who prefer reduced motion.
 */
export function useLandingEffects(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.dataset['fx'] = 'on';

    const reveal = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset['shown'] = 'true';
        reveal.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.01 });
    root.querySelectorAll('[data-reveal]').forEach((el) => reveal.observe(el));

    // Pause hero sparks while the hero is off screen.
    const hero = root.querySelector<HTMLElement>('.dl-hero');
    const heroWatch = new IntersectionObserver(([entry]) => {
      if (hero && entry) hero.dataset['paused'] = entry.isIntersecting ? '' : 'true';
    });
    if (hero) heroWatch.observe(hero);

    const cleanups: Array<() => void> = [];
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      root.querySelectorAll<HTMLElement>('[data-tilt]').forEach((el) => {
        const max = Number(el.dataset['tilt'] || 8);
        let frame = 0;
        const move = (event: PointerEvent) => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            const box = el.getBoundingClientRect();
            const x = (event.clientX - box.left) / box.width;
            const y = (event.clientY - box.top) / box.height;
            el.style.setProperty('--rx', `${((0.5 - y) * max).toFixed(2)}deg`);
            el.style.setProperty('--ry', `${((x - 0.5) * max).toFixed(2)}deg`);
            el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
            el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
            el.dataset['tilting'] = 'true';
          });
        };
        const leave = () => {
          cancelAnimationFrame(frame);
          el.style.setProperty('--rx', '0deg');
          el.style.setProperty('--ry', '0deg');
          delete el.dataset['tilting'];
        };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', leave);
        cleanups.push(() => {
          cancelAnimationFrame(frame);
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerleave', leave);
        });
      });
    }

    return () => {
      reveal.disconnect();
      heroWatch.disconnect();
      cleanups.forEach((fn) => fn());
      delete root.dataset['fx'];
    };
  }, [rootRef]);
}

const EMBERS = Array.from({ length: 18 }, (_, n) => ({
  x: (n * 37 + 11) % 100,
  size: 4 + ((n * 7) % 6),
  duration: 7 + ((n * 13) % 7),
  delay: -((n * 1.7) % 9),
  drift: ((n % 2 ? 1 : -1) * (10 + ((n * 9) % 30))),
}));

/** Drifting fire sparks over the hero; pure CSS transform animations. */
export function Embers() {
  return (
    <div className="dl-embers" aria-hidden>
      {EMBERS.map((e, n) => (
        <span
          key={n}
          className="dl-ember"
          style={{
            left: `${e.x}%`,
            width: e.size,
            height: e.size,
            animationDuration: `${e.duration}s`,
            animationDelay: `${e.delay}s`,
            ['--drift' as string]: `${e.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
