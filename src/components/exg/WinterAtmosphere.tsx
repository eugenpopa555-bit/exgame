const FLAKES = Array.from({ length: 14 }, (_, i) => i);

export function WinterAtmosphere() {
  return <div className="winter-atmosphere" aria-hidden="true">
    {FLAKES.map(i => <span key={i} className={`winter-atmosphere-flake winter-atmosphere-flake-${i % 7}`} style={{ left: `${(i * 37 + 5) % 100}%`, animationDelay: `-${i * 1.7}s` }}>❄</span>)}
  </div>;
}