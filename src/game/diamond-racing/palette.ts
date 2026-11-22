import { useLayoutEffect, useState } from 'react';
const roles = ['garage-background', 'garage-light', 'garage-ground', 'platform', 'platform-rim', 'wood-post', 'wood-rail', 'wood-brace', 'grenade-body', 'grenade-cap', 'grenade-pin', 'grenade-ridge', 'blast-core', 'blast-flame', 'blast-smoke', 'clock-glow'] as const;
type Palette = Record<typeof roles[number], string>;
/** Three materials use CSS design tokens, resolved only after client mount. */
export function useRacePalette() {
  const [palette, setPalette] = useState<Palette | null>(null);
  useLayoutEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const colors = Object.fromEntries(roles.map(role => [role, css.getPropertyValue(`--race-${role}`).trim()])) as Palette;
    setPalette(colors);
  }, []);
  return palette;
}