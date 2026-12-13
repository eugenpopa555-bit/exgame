import verifiedArt from '@/assets/entry-spin/badge-verified.webp.asset.json';

/** Timed profile badges won from the entry box; the server reports only badges that have not expired. */
export type PlayerBadges = { verified: boolean; vip: boolean };

const SEAL = Array.from({ length: 96 }, (_, i) => {
  const angle = (i / 96) * Math.PI * 2, radius = 43 + 4.5 * Math.cos(angle * 12);
  return `${(50 + radius * Math.cos(angle)).toFixed(2)},${(50 + radius * Math.sin(angle)).toFixed(2)}`;
}).join(' ');

/** Gold seal in the shape of the verified badge, for the VIP prize. */
export function VipSeal({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 100 100" role="img" aria-label="VIP">
    <defs>
      <linearGradient id="vip-seal-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3b0" /><stop offset="0.45" stopColor="#ffc93c" /><stop offset="1" stopColor="#e08a00" /></linearGradient>
      <linearGradient id="vip-seal-shine" x1="0" y1="0" x2="0.6" y2="0.8"><stop offset="0" stopColor="#fff" stopOpacity="0.75" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
    <polygon points={SEAL} fill="url(#vip-seal-gold)" stroke="#b36a00" strokeWidth="1.2" strokeLinejoin="round" />
    <polygon points={SEAL} fill="url(#vip-seal-shine)" />
    <text x="50" y="61" textAnchor="middle" fontFamily="var(--font-display)" fontStyle="italic" fontSize="30" fill="#4a2500">VIP</text>
  </svg>;
}

export function VerifiedSeal({ className, label }: { className?: string; label: string }) {
  return <img className={className} src={verifiedArt.url} alt={label} title={label} width={384} height={384} draggable={false} />;
}

/** The small marks next to FREE FIRE in a profile header. */
export function ProfileBadges({ badges, ru }: { badges?: PlayerBadges | null | undefined; ru: boolean }) {
  if (!badges?.verified && !badges?.vip) return null;
  return <span className="ff-id-badges">
    {badges.verified && <VerifiedSeal className="ff-id-verified" label={ru ? 'Проверен' : 'Verificat'} />}
    {badges.vip && <span className="ff-id-vip" title="VIP">VIP</span>}
  </span>;
}
