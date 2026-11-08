import garland from "@/assets/xmas-garland.png";

// Positions (%) of bulbs in the garland image; each gets a twinkling multicolor glow.
const BULBS: [number, number][] = [
  [5.7, 12.5], [54.7, 22.5], [97.7, 28.6], [5.5, 30.6], [45.7, 36.2], [93, 37.8], [83, 43.7], [10.5, 48.1],
  [63.6, 47.7], [52.7, 48.3], [79.5, 48.4], [48.1, 50.2], [87.6, 52], [42.1, 53.3], [68.9, 52.7], [76, 58.8],
  [36.1, 62.8], [18.5, 65.1], [65.4, 68.5], [28, 72.7], [74.6, 75.8], [38, 78.5], [84, 78.5], [31.4, 90.4], [72.2, 90.2],
];
const COLORS = ["#ff3b3b", "#ffd23b", "#3bff6a", "#3bb4ff", "#ff4fd8", "#ff8a2b"];

/** Decorative, pointer-inert New Year garland with twinkling lights under the header. */
export function NewYearGarland() {
  return (
    <div aria-hidden className="ny-garland">
      <img src={garland} alt="" width={1920} height={405} />
      {BULBS.map(([x, y], i) => (
        <span
          key={i}
          className="ny-bulb"
          style={{
            left: `${x}%`,
            top: `${y}%`,
            ["--c" as string]: COLORS[i % COLORS.length],
            animationDelay: `${(i * 0.37) % 2.4}s`,
          }}
        />
      ))}
    </div>
  );
}
