import sprite from "@/assets/rank-badges.jpg.asset.json";

// Free Fire BR rank codes: 301-303 Bronze, 304-306 Silver, 307-310 Gold, 311-314 Platinum,
// 315-318 Diamond, 319-320 Heroic, 321+ Grandmaster. Sprite holds the 20 official-looking badges in that order.
const NAMES = ["Bronze I","Bronze II","Bronze III","Silver I","Silver II","Silver III","Gold I","Gold II","Gold III","Gold IV","Platinum I","Platinum II","Platinum III","Platinum IV","Diamond I","Diamond II","Diamond III","Diamond IV","Heroic","Grandmaster"];

export function rankIndex(code: number | null | undefined): number | null {
  if (code == null || !Number.isFinite(code)) return null;
  const n = code % 100;
  if (n < 1) return null;
  if (n <= 18) return n - 1;
  return n <= 20 ? 18 : 19;
}

export function RankBadge({ code, size = 30 }: { code: number | null | undefined; size?: number }) {
  const i = rankIndex(code);
  if (i == null) return null;
  return (
    <span
      role="img"
      aria-label={NAMES[i]}
      title={NAMES[i]}
      className="inline-block shrink-0 rounded-md"
      style={{ width: size, height: size, backgroundImage: `url(${sprite.url})`, backgroundSize: `${size * 20}px ${size}px`, backgroundPosition: `-${i * size}px 0` }}
    />
  );
}
