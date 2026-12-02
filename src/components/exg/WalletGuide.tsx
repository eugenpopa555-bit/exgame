import { ArrowDownToLine, Check, Gem, HelpCircle, ShieldCheck, Users, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

export function WalletGuide({ onUnderstood }: { onUnderstood: () => void }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const steps = [
    { icon: Gem, title: L('Total câștigat', 'Всего выиграно'), text: L('Diamantele reale din roată, curse și flacăra de activitate, inclusiv cele deja salvate sau livrate. Salvarea și retragerea nu măresc acest total.', 'Реальные алмазы из колеса, гонок и пламени активности, включая сохранённые и доставленные. Сохранение и вывод не увеличивают этот итог.') },
    { icon: Wallet, title: L('Păstrează premiile', 'Сохрани призы'), text: L('Tot ce câștigi intră automat în portofel, fără să alegi nimic. Diamantele rămân salvate până strângi cel puțin 500 💎 pentru extragere, iar după extragere poți publica un video cu câștigul tău. Premiile deja în verificare sau livrare separată nu pot fi salvate de două ori.', 'Всё, что ты выигрываешь, автоматически попадает в кошелёк, выбирать ничего не нужно. Алмазы хранятся, пока не накопится минимум 500 💎 для вывода, а после вывода можно опубликовать видео о выигрыше. Призы на проверке или с отдельной доставкой нельзя сохранить повторно.') },
    { icon: ArrowDownToLine, title: L('Alege pachetul', 'Выбери пакет'), text: L('Poți extrage doar 500, 1000, 1500, 2000, 2500 sau 6000 💎, dacă ai suficient sold disponibil. Nu se pot introduce alte sume.', 'Можно вывести только 500, 1000, 1500, 2000, 2500 или 6000 💎 при достаточном доступном балансе. Другие суммы недоступны.') },
    { icon: ShieldCheck, title: L('Confirmă contul tău', 'Подтверди свой аккаунт'), text: L('Verifică fotografia și ID-ul Free Fire, apoi confirmă extragerea. Administratorul primește cererea și livrează manual. Diamantele cerute rămân rezervate până la decizie; dacă cererea e respinsă, soldul revine.', 'Проверь фото и Free Fire ID, затем подтверди вывод. Администратор получит заявку и доставит вручную. Запрошенные алмазы резервируются до решения; при отказе баланс возвращается.') },
    { icon: Users, title: L('Jucătorii EX GAMING', 'Игроки EX GAMING'), text: L('Butonul cu jucători arată totalul câștigat de fiecare, nu soldul privat sau istoricul retragerilor. Apasă un jucător pentru profil. După o livrare confirmată, numele și suma extrasă sunt anunțate pe Telegram jucătorilor conectați.', 'Кнопка игроков показывает общий выигрыш каждого, но не личный баланс и историю вывода. Нажми на игрока, чтобы открыть профиль. После подтверждённой доставки имя и сумма вывода объявляются игрокам с подключённым Telegram.') },
  ];
  return <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 overflow-y-auto p-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
    <section className="space-y-2 border-b border-border pb-5">
      <HelpCircle className="h-10 w-10 text-secondary" aria-hidden />
      <h3 className="font-display text-2xl">{L('Premiile tale, pas cu pas', 'Твои призы, шаг за шагом')}</h3>
      <p className="text-sm text-muted-foreground">{L('Jocurile DEMO și voucherele de pian nu sunt diamante reale. Fără depuneri, pariuri sau transferuri între adversari.', 'ДЕМО-результаты и ваучеры пианино — не реальные алмазы. Без депозитов, ставок и переводов между соперниками.')}</p>
    </section>
    <ol className="space-y-5">{steps.map(({ icon: Icon, title, text }, i) => <li key={title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-b border-border pb-5">
      <div className="flex w-10 shrink-0 flex-col items-center gap-2 text-secondary"><Icon className="h-6 w-6" aria-hidden /><span className="font-display text-xs text-muted-foreground">0{i + 1}</span></div>
      <div className="min-w-0 space-y-2"><h4 className="font-display">{title}</h4><p className="text-sm leading-relaxed text-muted-foreground">{text}</p></div>
    </li>)}</ol>
    <Button className="h-12 w-full" onClick={onUnderstood}><Check />{L('Am înțeles', 'Понятно')}</Button>
  </main>;
}