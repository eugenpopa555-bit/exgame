import { useEffect, type ReactNode } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { isGameVisible, useGameSchedules, type GameKey } from '@/lib/game-schedule';

/** Do not mount engines, audio or participation effects until visibility is confirmed. */
export function GameVisibilityGate({ game, children }: { game: GameKey; children: ReactNode }) {
  const schedules = useGameSchedules(true), router = useRouter();
  // The games list is fetched while the game is open, so leaving a game opens it without a wait.
  useEffect(() => { void router.preloadRoute({ to: '/gaming' }).catch(() => undefined); }, [router]);
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  if (!schedules.isError && isGameVisible(schedules.data, game)) return children;
  return <section className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-background p-6 text-center" role={schedules.isPending ? 'status' : 'alert'}>
    <h1 className="text-xl">{schedules.isPending ? L('Se verifică jocul…', 'Проверяем игру…') : schedules.isError ? L('Jocul nu a putut fi verificat', 'Не удалось проверить игру') : L('Jocul nu este disponibil', 'Игра недоступна')}</h1>
    {schedules.isError && <Button variant="outline" disabled={schedules.isFetching} onClick={() => void schedules.refetch()}>{L('Reîncearcă', 'Повторить')}</Button>}
    <Button asChild variant="secondary"><Link to="/gaming">{L('Înapoi la jocuri', 'Назад к играм')}</Link></Button>
  </section>;
}