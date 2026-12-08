import { useEffect, type ReactNode, type RefObject } from 'react';

/**
 * Lightweight page effects for the public download page: scroll reveals, a typing heading,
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

type TypePart = { text: string; accent?: boolean };

/** Heading whose letters type in one by one, with a moving caret, once it scrolls into view. */
export function TypeHeading({ parts, className = '', step = 75 }: { parts: TypePart[]; className?: string; step?: number }) {
  const full = parts.map((p) => p.text).join(' ');
  let index = 0;
  const total = full.replace(/ /g, '').length;
  const nodes: ReactNode[] = [];
  parts.forEach((part, partIndex) => {
    if (partIndex > 0) { nodes.push(' '); index += 1; }
    part.text.split(' ').forEach((word, wordIndex) => {
      if (wordIndex > 0) { nodes.push(' '); index += 1; }
      nodes.push(
        <span key={`${partIndex}-${wordIndex}`} className={`dl-type-word${part.accent ? ' dl-heading-accent' : ''}`}>
          {Array.from(word).map((char, charIndex) => {
            const i = index++;
            return (
              <span key={charIndex} className={`dl-type-char${i === full.length - 1 ? ' dl-type-last' : ''}`} style={{ ['--i' as string]: i }}>
                {char}
              </span>
            );
          })}
        </span>,
      );
    });
  });
  return (
    <h2 data-reveal className={`dl-type ${className}`} style={{ ['--step' as string]: `${step}ms`, ['--total' as string]: `${(full.length) * step}ms` }} aria-label={full} data-letters={total}>
      <span aria-hidden>{nodes}</span>
    </h2>
  );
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
