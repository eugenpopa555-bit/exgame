import { CalendarClock, Shield, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { DraughtsLevel } from '@/lib/draughts-bot';
import { robotVoucherOffer, type RobotVoucherWaits } from '@/lib/draughts-robot-match';

/** "3 zile" / "5 ore" until a voucher can be won again. */
export function robotWaitText(at: number, now: number, ru: boolean): string {
  const ms = Math.max(0, at - now);
  if (ms < 86_400_000) { const h = Math.max(1, Math.ceil(ms / 3_600_000)); return ru ? `${h} ч` : h === 1 ? '1 oră' : `${h} ore`; }
  const d = Math.ceil(ms / 86_400_000);
  return ru ? `${d} дн.` : d === 1 ? '1 zi' : `${d} zile`;
}

/** What a win on the picked level earns right now; display only, the database decides the prize. */
export function DraughtsVoucherNotice({ level, waits, now, onHard, won }: { level: DraughtsLevel; waits: RobotVoucherWaits | null; now: number; onHard?: () => void; won?: boolean }) {
  const { lang } = useI18n(), ru = lang === 'ru';
  const L = (ro: string, r: string) => ru ? r : ro;
  const weekly = waits?.weeklyAt ?? null, monthly = waits?.monthlyAt ?? null;
  if (!weekly && !monthly) return <div className="draughts-voucher-note">
    <p className="flex items-start gap-2 text-gold"><Ticket className="h-5 w-5 shrink-0"/>{L('Ușor → Voucher de o săptămână (o dată la 7 zile).', 'Легко → Ваучер на неделю (раз в 7 дней).')}</p>
    <p className="flex items-start gap-2 text-gold"><Shield className="h-5 w-5 shrink-0"/>{L('Greu → Voucher de o lună (o dată la 30 de zile).', 'Трудно → Ваучер на месяц (раз в 30 дней).')}</p>
  </div>;
  const offer = robotVoucherOffer(level, waits);
  return <div className="draughts-voucher-note draughts-voucher-won" role="status">
    <b className="flex items-center gap-2 text-gold"><Ticket className="h-5 w-5 shrink-0"/>{won ? L('Victorie înregistrată!', 'Победа записана!') : weekly && monthly ? L('Ai câștigat deja ambele vouchere ✓', 'Ты уже выиграл оба ваучера ✓') : weekly ? L('Ai câștigat deja voucherul de o săptămână ✓', 'Ты уже выиграл ваучер на неделю ✓') : L('Ai câștigat deja voucherul de o lună ✓', 'Ты уже выиграл ваучер на месяц ✓')}</b>
    <p className="flex items-start gap-2"><CalendarClock className="h-4 w-4 shrink-0"/><span>{[weekly ? L(`Cel de o săptămână: din nou peste ${robotWaitText(weekly, now, ru)}`, `На неделю: снова через ${robotWaitText(weekly, now, ru)}`) : null, monthly ? L(`Cel de o lună: din nou peste ${robotWaitText(monthly, now, ru)}`, `На месяц: снова через ${robotWaitText(monthly, now, ru)}`) : null].filter(Boolean).join(' · ')}</span></p>
    {weekly && monthly ? <p>{L('Până atunci poți juca oricât, dar fără premii.', 'До тех пор можно играть сколько угодно, но без призов.')}</p>
      : weekly ? offer ? <p>{L('Pe Greu joci acum pentru voucherul de o lună.', 'На трудном ты сейчас играешь за ваучер на месяц.')}</p>
        : <div className="draughts-voucher-go"><p>{L('Pe Ușor joci acum fără premiu. Vrei premiu? Greu → voucher de o lună.', 'На лёгком сейчас без приза. Хочешь приз? Трудно → ваучер на месяц.')}</p>
          {onHard && <Button size="sm" variant="outline" className="shrink-0 border-gold/60 text-gold" onClick={onHard}><Shield/>{L('Joacă pe Greu', 'Играть на трудном')}</Button>}</div>
      : <p>{L('Până atunci, o victorie pe Ușor sau Greu aduce voucherul de o săptămână.', 'До тех пор победа на лёгком или трудном приносит ваучер на неделю.')}</p>}
  </div>;
}
