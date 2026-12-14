import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from '@tanstack/react-router';
import { useI18n } from '@/lib/i18n';
import { bankSounds } from '@/lib/menu-sounds';
import { BANK_PILE_MAX, bankPileCount, formatCoins, pileSpot } from '@/lib/coin-bank';
import { useCoinBalance } from '@/lib/use-coin-bank';
import { BackButton } from './BackButton';
import bankArt from '@/assets/coin-bank/coin-bank.webp.asset.json';
import coinArt from '@/assets/ticket-cube/ff-coin.webp.asset.json';

export const coinImage = coinArt.url;

/**
 * The owner's glass bank. Resting coins lie inside it, under the glass and behind the front plate;
 * `dropping` more coins fall in through the neck one after another. An empty bank shows no coin.
 */
export function BankArt({ coins, dropping = 0, firstDropMs = 0, stepMs = 280, className = '' }: { coins: number; dropping?: number; firstDropMs?: number; stepMs?: number; className?: string }) {
  const resting = Math.min(BANK_PILE_MAX, Math.max(0, coins));
  const falling = Math.max(0, dropping);
  return <div className={`cb-art ${className}`}>
    <img className="cb-layer" src={bankArt.url} alt="" width={820} height={749} draggable={false} />
    {resting + falling > 0 && <>
      <div className="cb-inside" aria-hidden="true">
        {Array.from({ length: resting + falling }, (_, i) => {
          const spot = pileSpot(i), drop = i >= resting;
          return <img key={i} className={drop ? 'cb-coin cb-drop' : 'cb-coin'} src={coinArt.url} alt="" draggable={false}
            style={{ left: `${spot.x}%`, '--y': `${spot.y}%`, '--turn': `${spot.turn}deg`, ...(drop ? { animationDelay: `${firstDropMs + (i - resting) * stepMs}ms` } : {}) } as CSSProperties} />;
        })}
      </div>
      <img className="cb-layer cb-glass" src={bankArt.url} alt="" draggable={false} aria-hidden="true" />
      <img className="cb-layer cb-plate" src={bankArt.url} alt="" draggable={false} aria-hidden="true" />
    </>}
  </div>;
}

/** The bank page: only the bank, the coins inside it and how many there are. */
export function CoinBankPage() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const bank = useCoinBalance();
  const balance = bank.data ?? 0;
  const [shake, setShake] = useState(0);
  const greeted = useRef(false);
  useEffect(() => { if (bank.isSuccess && balance > 0 && !greeted.current) { greeted.current = true; bankSounds.open(); } }, [bank.isSuccess, balance]);
  const knock = () => { setShake((n) => n + 1); if (balance > 0) bankSounds.rattle(Math.min(6, bankPileCount(balance))); else bankSounds.empty(); try { navigator.vibrate?.(14); } catch { /* no vibration on this phone */ } };

  return <>
    <div className="tx-bg cb-bg" aria-hidden="true" />
    <div className="cb-page">
      <header className="tx-head"><BackButton /><h1>{L('Banca', 'Банк')}</h1><span className="cb-head-space" aria-hidden="true" /></header>

      <button type="button" key={shake} className={`cb-bank ${shake ? 'cb-shake' : ''}`} onClick={knock} aria-label={L('Scutură banca', 'Встряхнуть банк')}>
        <BankArt coins={bankPileCount(balance)} />
      </button>

      <section className="tx-glass cb-total" aria-live="polite">
        <p className="tx-label">{L('Monedele mele', 'Мои монеты')}</p>
        <p className="cb-number" data-testid="coin-balance"><img src={coinArt.url} alt="" width={64} height={64} draggable={false} />{bank.isPending ? '…' : formatCoins(balance)}</p>
        {balance >= 1000 && <p className="tx-small">{balance.toLocaleString(lang === 'ru' ? 'ru-RU' : 'ro-RO')} {L('monede', 'монет')}</p>}
        {bank.isError && <p role="alert" className="tx-small">{L('Banca nu a putut fi citită. Încearcă din nou.', 'Не удалось прочитать банк. Попробуй ещё раз.')}</p>}
        {bank.isSuccess && balance === 0 && <p className="tx-small">{L('Banca e goală. Prinde monede la antrenamentul de la intrare.', 'Банк пуст. Лови монеты на тренировке при входе.')}</p>}
      </section>

      <Link to="/gaming/dame" search={{ room: undefined }} className="cb-play">{L('JOACĂ ȘAȘKI PE MONEDE', 'ИГРАТЬ В ШАШКИ НА МОНЕТЫ')}</Link>
      <p className="tx-glass tx-note">{L('În fiecare zi, la antrenamentul de reacție, monedele prinse cad în bancă. La șașki 1 la 1 alegi câte monede pui, iar câștigătorul le ia pe toate. Monedele nu sunt diamante și nu se retrag.', 'Каждый день на тренировке реакции пойманные монеты падают в банк. В шашках 1 на 1 ты выбираешь ставку, и победитель забирает всё. Монеты — не алмазы, их нельзя вывести.')}</p>
    </div>
  </>;
}
