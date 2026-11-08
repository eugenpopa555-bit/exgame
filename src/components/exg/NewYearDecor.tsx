import garland from "@/assets/xmas-garland.png";

const COLORS = ["#ff3b3b", "#ffd23b", "#3bff6a", "#3bb4ff", "#ff4fd8", "#ff8a2b"];
const BULBS = Array.from({ length: 24 }, (_, i) => ({
  x: 3 + (i % 12) * 8.5,
  edge: i < 12 ? "top" : "bottom",
}));

/** Decorative, pointer-inert garland replacing the winter header's icy edges. */
export function NewYearGarland() {
  return (
    <div aria-hidden className="ny-garland">
      <img className="ny-strand ny-strand-top" src={garland} alt="" width={1920} height={405} />
      <img className="ny-strand ny-strand-bottom" src={garland} alt="" width={1920} height={405} />
      {BULBS.map(({ x, edge }, i) => (
        <span
          key={`${edge}-${x}`}
          className={`ny-bulb ny-bulb-${edge}`}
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
