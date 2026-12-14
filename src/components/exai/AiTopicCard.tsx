import { Music2, Wallet } from 'lucide-react';
import { aiTopicName, type AiTopicId } from '@/lib/ex-ai-topics';
import { RETAKES_COVER_URL } from '@/lib/games';
import wheelCover from '@/assets/lucky-wheel-nexus-cover.jpg';
import racingCover from '@/assets/diamond-racing-cover.jpg';
import pianoCover from '@/assets/piano-tiles-cover.png.asset.json';
import lastZoneCover from '@/assets/last-zone-cover.png.asset.json';
import combatCover from '@/assets/combat/cover.png.asset.json';
import runnerCover from '@/assets/ex-runner-cover.webp.asset.json';
import jumpCover from '@/assets/ex-jump-cover.webp.asset.json';
import dashCover from '@/assets/ex-dash-cover.webp.asset.json';
import swingCover from '@/assets/ex-swing-cover.webp.asset.json';
import puzzleCover from '@/assets/ex-puzzle-cover.webp.asset.json';
import draughtsCover from '@/assets/draughts-cover.png.asset.json';
import shopIcon from '@/assets/menu-shop-neon.png.asset.json';
import gamingIcon from '@/assets/menu-gaming-neon.png.asset.json';
import sensiIcon from '@/assets/sensi-skull.png.asset.json';
import calendarIcon from '@/assets/activity-calendar.asset.json';
import flameIcon from '@/assets/missions/menu-flame.webp.asset.json';
import postsIcon from '@/assets/social-entry.png.asset.json';
import aiLogo from '@/assets/ex-ai-logo.webp.asset.json';
import ticketIcon from '@/assets/ticket-cube/ff-ticket.webp.asset.json';

/** The same picture the player held a finger on. */
const ART: Partial<Record<AiTopicId, { src: string; fit: 'cover' | 'contain' }>> = {
  'lucky-wheel': { src: wheelCover, fit: 'cover' }, 'diamond-racing': { src: racingCover, fit: 'cover' },
  'ex-runner': { src: runnerCover.url, fit: 'cover' }, 'ex-jump': { src: jumpCover.url, fit: 'cover' }, 'ex-dash': { src: dashCover.url, fit: 'cover' },
  'ex-swing': { src: swingCover.url, fit: 'cover' }, 'ex-puzzle': { src: puzzleCover.url, fit: 'cover' }, 'piano-tiles': { src: pianoCover.url, fit: 'cover' },
  'last-zone': { src: lastZoneCover.url, fit: 'cover' }, 'combat-3d': { src: combatCover.url, fit: 'cover' }, 'russian-draughts': { src: draughtsCover.url, fit: 'cover' },
  'retakes-io': { src: RETAKES_COVER_URL, fit: 'cover' },
  shop: { src: shopIcon.url, fit: 'contain' }, gaming: { src: gamingIcon.url, fit: 'contain' }, sensi: { src: sensiIcon.url, fit: 'contain' },
  calendar: { src: calendarIcon.url, fit: 'contain' }, flame: { src: flameIcon.url, fit: 'contain' }, posts: { src: postsIcon.url, fit: 'cover' }, ai: { src: aiLogo.url, fit: 'contain' }, tickets: { src: ticketIcon.url, fit: 'contain' },
};

export function AiTopicCard({ id, ru }: { id: AiTopicId; ru: boolean }) {
  const art = ART[id];
  return <figure className="exai-topic" data-fit={art?.fit ?? 'icon'}>
    {art ? <img src={art.src} alt="" width={160} height={160} loading="lazy" draggable={false} />
      : <span className="exai-topic-icon" data-kind={id}>{id === 'wallet' ? <Wallet aria-hidden="true" /> : <Music2 aria-hidden="true" />}</span>}
    <figcaption>{aiTopicName(id, ru)}</figcaption>
  </figure>;
}
