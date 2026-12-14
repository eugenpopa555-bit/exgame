import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { bankPileCount } from '@/lib/coin-bank';
import { missionSounds, reactSounds } from '@/lib/menu-sounds';
import { BankArt, coinImage } from './CoinBank';

const FIRST_DROP_MS = 550, STEP_MS = 170;

/** After a coin game is won: the screen darkens and the winnings fall into the bank. Display only; the database already paid. */
export function DraughtsCoinWin({ coins, before, busy, onRematch, onClose }: { coins: number; before: number; busy: boolean; onRematch: () => void; onClose: () => void }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const shown = Math.min(12, coins);
  const [landed, setLanded] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    reactSounds.dark();
    const ids: number[] = [];
    for (let i = 0; i < shown; i += 1) ids.push(window.setTimeout(() => { reactSounds.clink(i); setLanded(Math.round(((i + 1) / shown) * coins)); try { navigator.vibrate?.(8); } catch { /* no vibration on this phone */ } }, FIRST_DROP_MS + i * STEP_MS + 350));
    ids.push(window.setTimeout(() => { missionSounds.claim(); setLanded(coins); setDone(true); }, FIRST_DROP_MS + shown * STEP_MS + 600));
    return () => { ids.forEach((id) => window.clearTimeout(id)); };
  }, [shown, coins]);
  return <section className="dw-screen" role="dialog" aria-modal="true" aria-label={L('Ai câștigat monedele', 'Ты выиграл монеты')} data-testid="draughts-coin-win">
    <div className="dw-bank ms-bank-art"><BankArt coins={Math.min(18, bankPileCount(before))} dropping={shown} firstDropMs={FIRST_DROP_MS} stepMs={STEP_MS} /></div>
    <div className="dw-side">
      <h2 className="font-display">{L('AI CÂȘTIGAT!', 'ТЫ ПОБЕДИЛ!')}</h2>
      <p className="dw-count" aria-live="polite"><img src={coinImage} alt="" width={64} height={64} draggable={false} />+{landed}</p>
      <p className="dw-note">{L('Monedele au intrat în banca ta.', 'Монеты упали в твой банк.')}</p>
      {done && <div className="dw-actions">
        <Button className="dw-rematch" disabled={busy} onClick={onRematch}><RotateCcw />{L('REVANȘĂ', 'РЕВАНШ')}</Button>
        <Button variant="ghost" className="dw-close" disabled={busy} onClick={onClose}>{L('Închide', 'Закрыть')}</Button>
      </div>}
    </div>
  </section>;
}
