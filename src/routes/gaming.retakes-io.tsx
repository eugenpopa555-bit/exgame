import { createFileRoute, Link } from '@tanstack/react-router';
import { ExternalLink } from 'lucide-react';
import { BackButton } from '@/components/exg/BackButton';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { isGameVisible, useGameSchedules } from '@/lib/game-schedule';
import { RETAKES_COVER_URL, RETAKES_OFFICIAL_URL } from '@/lib/games';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/gaming/retakes-io')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Retakes.io | EX GAMING' },
    { name: 'description', content: 'Retakes.io: FPS multiplayer în browser. Se deschide pe pagina oficială Y8, cu serverele originale ale jocului.' },
    { property: 'og:title', content: 'Retakes.io | EX GAMING' },
    { property: 'og:description', content: 'FPS multiplayer în browser, deschis din EX GAMING pe pagina oficială Y8.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: RetakesPage,
});

function RetakesPage() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const schedules = useGameSchedules(true);
  const available = !!userId && isGameVisible(schedules.data, 'retakes-io');

  return <main className="winter-shop relative isolate min-h-dvh px-4 pb-28 pt-3">
    <div className="relative z-10 mx-auto max-w-xl">
      <header className="relative flex items-center gap-3 py-2">
        <BackButton to="/gaming" />
        <h1 className="winter-heading flex-1 text-center text-2xl italic">RETAKES.IO</h1>
        <span className="w-9 shrink-0" aria-hidden="true" />
      </header>
      {userId && schedules.isPending
        ? <p role="status" className="p-6 text-center text-sm text-muted-foreground">{L('Se verifică jocul…', 'Проверяем игру…')}</p>
        : !available
          ? <div className="space-y-4 p-6 text-center">
              <p className="text-sm text-muted-foreground">{L('Jocul nu este disponibil acum.', 'Игра сейчас недоступна.')}</p>
              <Button asChild><Link to="/gaming">{L('Înapoi la Jocuri', 'Назад к играм')}</Link></Button>
            </div>
          : <div className="game-catalog mt-5">
              <article className="game-card winter-panel relative">
                <div className="game-card-cover">
                  <img src={RETAKES_COVER_URL} alt={L('Retakes.io: FPS multiplayer în browser', 'Retakes.io: многопользовательский шутер в браузере')} width={380} height={285} />
                </div>
                <h2 className="game-card-title">RETAKES.IO</h2>
                <p className="game-card-detail">{L('FPS multiplayer: Deathmatch, Casual, Arms Race și Retakes. Mouse, tastatură sau ecran tactil.', 'Многопользовательский шутер: Deathmatch, Casual, Arms Race и Retakes. Мышь, клавиатура или сенсорный экран.')}</p>
                <p className="mb-6 text-center text-xs leading-relaxed text-muted-foreground">{L('Jocul se deschide pe pagina oficială Y8, cu serverele lui originale. Acolo îl poți pune pe tot ecranul; pentru a reveni în EX GAME, închide fila jocului sau apasă Înapoi.', 'Игра открывается на официальной странице Y8 с оригинальными серверами. Там её можно развернуть на весь экран; чтобы вернуться в EX GAME, закройте вкладку игры или нажмите «Назад».')}</p>
                <Button asChild className="game-play">
                  <a href={RETAKES_OFFICIAL_URL} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden="true" />{L('JOACĂ', 'ИГРАТЬ')}
                  </a>
                </Button>
              </article>
            </div>}
    </div>
  </main>;
}
