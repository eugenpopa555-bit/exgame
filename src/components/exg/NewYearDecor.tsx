import garland from "@/assets/xmas-garland-straight.png";
import { useWinter } from "@/lib/season-provider";

const COLORS = ["#ff3b3b", "#ffd23b", "#3bff6a", "#3bb4ff", "#ff4fd8", "#ff8a2b"];
const BULBS = Array.from({ length: 12 }, (_, i) => ({
  x: 3 + i * 8.5,
}));

/** Decorative, pointer-inert thin garland for winter page headers. */
export function NewYearGarland() {
  const winter = useWinter();
  if (!winter) return null;
  return (
    <div aria-hidden className="ny-garland">
      <img className="ny-strand ny-strand-bottom" src={garland} alt="" width={1920} height={405} />
      {BULBS.map(({ x }, i) => (
        <span
          key={x}
          className="ny-bulb ny-bulb-bottom"
          style={{
            left: `${x}%`,
            ["--c" as string]: COLORS[i % COLORS.length],
            animationDelay: `${(i * 0.31) % 2.4}s`,
          }}
        />
      ))}
    </div>
  );
}
