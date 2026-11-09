import { createFileRoute, Link } from '@tanstack/react-router';
import { Gamepad2, RotateCcw, Snowflake } from 'lucide-react';
import { BackButton } from '@/components/exg/BackButton';
import { NewYearGarland } from '@/components/exg/NewYearDecor';
import { WinterSnow } from '@/components/exg/WinterShop';
import { Button } from '@/components/ui/button';
import { GAME_CATALOG } from '@/lib/games';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import wheelCover from '@/assets/lucky-wheel-game-cover.png.asset.json';
import racingCover from '@/assets/diamond-racing-cover.jpg';
import snowCap from '@/assets/winter-snow-cap.png';

export const Route = createFileRoute('/gaming/')({
  head: () => ({ meta: [
    { title: 'Jocuri de iarnă | EX GAMING' },
    { name: 'description', content: 'Alege jocul EX GAMING și intră în Roata norocului de iarnă pentru o rotire demonstrativă gratuită.' },
    { property: 'og:title', content: 'Jocuri de iarnă | EX GAMING' },
    { property: 'og:description', content: 'Descoperă jocurile EX GAMING și deschide Roata norocului din cartonașul său de cristal.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: GamingCatalog,
});

function GamingCatalog() {
  const winter = useWinter();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;

  return <main className="winter-shop relative isolate min-h-dvh px-4 pb-28 pt-3">
    {winter && <WinterSnow />}
    <div className="relative z-10 mx-auto max-w-xl">
      <header className="winter-garland-header relative flex items-center gap-3 py-2">
        <NewYearGarland />
        <BackButton />
        <h1 className="winter-heading flex-1 text-center text-2xl italic">{L('GAMING', 'ИГРЫ')}</h1>
        {winter ? <Snowflake className="text-secondary" aria-hidden="true" /> : <Gamepad2 className="text-primary" aria-hidden="true" />}
      </header>
      <div className="mb-6 mt-5 text-center">
        <p className="text-xs text-secondary">{winter ? 'EX GAMING · WINTERLANDS' : 'EX GAMING'}</p>
        <h2 className="mt-2 font-display text-2xl">{L('ALEGE JOCUL', 'ВЫБЕРИ ИГРУ')}</h2>
      </div>
      <div className="game-catalog" aria-label={L('Jocuri disponibile', 'Доступные игры')}>
        {GAME_CATALOG.map(game => <article key={game.id} className="game-card winter-panel">
          <Link to={game.to} className="game-card-cover" aria-label={L(`Deschide ${game.titleRo}`, `Открыть ${game.titleRu}`)}>
            {game.id === 'lucky-wheel' && winter
              ? <img src={wheelCover.url} alt={L('Roata norocului cu cristal și zăpadă', 'Колесо удачи с кристаллами и снегом')} width={820} height={820} />
              : game.id === 'diamond-racing'
                ? <img src={racingCover} alt={L('Mașină sport albastră și diamante pe un traseu de iarnă', 'Синий спортивный автомобиль и алмазы на зимней трассе')} width={1024} height={1024} loading="lazy" />
                : <span className="game-card-neutral" aria-hidden="true"><RotateCcw /></span>}
          </Link>
          <h3 className="game-card-title">{lang === 'ru' ? game.titleRu : game.titleRo}</h3>
          <p className="game-card-detail">{lang === 'ru' ? game.detailRu : game.detailRo}</p>
          <Button asChild className="game-play">
            <Link to={game.to}>
              {winter && <img src={snowCap} alt="" width={1536} height={512} aria-hidden="true" />}
              {L('JOACĂ', 'ИГРАТЬ')}
            </Link>
          </Button>
        </article>)}
      </div>
    </div>
  </main>;
}
