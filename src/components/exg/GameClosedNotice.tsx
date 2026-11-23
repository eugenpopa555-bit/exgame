import { Link } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import { isGameVisible, scheduleLabel, useGameOpen, useGameSchedules, type GameKey } from '@/lib/game-schedule';

export function GameClosedNotice({ game }: { game: GameKey }) {
  const { lang } = useI18n();
  const open = useGameOpen(game);
  const schedules = useGameSchedules();
  const hidden = !isGameVisible(schedules.data, game);
  if (!hidden && open.data !== false) return null;
  const s = schedules.data?.find(x => x.game === game);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 p-6">
      <div className="glass-card max-w-xs space-y-3 p-6 text-center">
        <div className="text-4xl">🔒</div>
        <h2 className="text-xl">{hidden ? (lang === 'ru' ? 'Игра недоступна' : 'Jocul nu este disponibil') : (lang === 'ru' ? 'Игра сейчас закрыта' : 'Jocul este închis acum')}</h2>
        {!hidden && s?.enabled && <p className="text-sm text-muted-foreground">{lang === 'ru' ? 'Открыто:' : 'Deschis:'} {scheduleLabel(s, lang)}</p>}
        <Link to="/gaming" className="inline-block text-primary">{lang === 'ru' ? 'Назад к играм' : 'Înapoi la jocuri'}</Link>
      </div>
    </div>
  );
}
