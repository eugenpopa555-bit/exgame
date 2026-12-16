import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { bankSounds, missionSounds } from '@/lib/menu-sounds';
import { coinBankKey } from '@/lib/use-coin-bank';
import { CARDS, RARITIES, RARITY_NAMES, SET_COINS, asClaimResult, cardsOf, nextChest, ownedCount, setComplete, type CardSet, type ChestStatus } from '@/lib/card-chest';
import { BackButton } from './BackButton';
import { CardFace, ChestOpener, cardChestKey, cardCoinImage, chestImage, useCardChest } from './CardChest';

/** The Album page: the player's cards by rarity, the day's chests and the rewards for finished sets. */
export function CardAlbumPage() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const chest = useCardChest();
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState<CardSet | null>(null);
  const status = chest.data ?? null;
  const offer = status ? nextChest(status) : null;

  const claim = async (set: CardSet) => {
    if (busy) return;
    setBusy(set);
    try {
      const { data, error } = await supabase.rpc('card_set_claim', { _set: set });
      const paid = error ? null : asClaimResult(data);
      if (!paid) {
        toast.error(/Prize not active/.test(error?.message ?? '') ? L('Premiul albumului nu este pornit încă.', 'Приз за альбом пока не включён.') : L('Premiul nu a putut fi luat. Încearcă din nou.', 'Не удалось забрать приз. Попробуй ещё раз.'));
        void chest.refetch();
        return;
      }
      client.setQueryData<ChestStatus | null>(cardChestKey(userId), (now) => (now ? { ...now, coins: paid.balance, claimed: [...now.claimed, set] } : now));
      void client.invalidateQueries({ queryKey: coinBankKey(userId) });
      if (paid.diamonds > 0) { missionSounds.ready(); void client.invalidateQueries({ queryKey: ['prize-wallet'] }); toast.success(L(`+${paid.diamonds} 💎 în portofel`, `+${paid.diamonds} 💎 в кошелёк`)); }
      else { bankSounds.open(); toast.success(L(`+${paid.coins} monede în bancă`, `+${paid.coins} монет в банк`)); }
    } finally { setBusy(null); }
  };

  return <>
    <div className="tx-bg" aria-hidden="true" />
    <div className="cb-page ka-page">
      <header className="tx-head"><BackButton /><h1>{L('Album', 'Альбом')}</h1><span className="cb-head-space" aria-hidden="true" /></header>

      <section className="tx-glass ka-chest">
        <img src={chestImage} alt="" width={512} height={504} draggable={false} />
        <div>
          <p className="ka-count" data-testid="album-count">{status ? ownedCount(status.cards) : '…'} / {CARDS.length} {L('cărți', 'карт')}</p>
          {chest.isSuccess && !status && <p role="alert" className="ka-hint">{L('Albumul nu a putut fi citit. Încearcă din nou.', 'Не удалось прочитать альбом. Попробуй ещё раз.')}</p>}
          {status && (offer
            ? <button type="button" className="cb-play ka-open" onClick={() => setOpening(true)}>
              {offer.paid ? <>{L('CUFĂR', 'СУНДУК')} · {offer.cost} <img src={cardCoinImage} alt={L('monede', 'монет')} width={64} height={64} draggable={false} /></> : L('CUFĂR GRATUIT', 'БЕСПЛАТНЫЙ СУНДУК')}
            </button>
            : <p className="ka-hint">{status.enabled ? L('Azi ai deschis toate cuferele. Revino mâine!', 'Сегодня все сундуки открыты. Возвращайся завтра!') : L('Cufărul este închis acum.', 'Сундук сейчас закрыт.')}</p>)}
        </div>
      </section>

      {status && RARITIES.map((rarity) => {
        const done = setComplete(status.cards, rarity), taken = status.claimed.includes(rarity);
        return <section key={rarity} className="tx-glass ka-set" data-rarity={rarity}>
          <header>
            <h2>{RARITY_NAMES[rarity][lang === 'ru' ? 1 : 0]}</h2>
            {taken
              ? <span className="ka-chip ka-chip-done">✓ {L('Luat', 'Получено')}</span>
              : done
                ? <button type="button" className="ka-chip ka-chip-claim" disabled={busy !== null} onClick={() => void claim(rarity)}>{L('Ia', 'Забрать')} +{SET_COINS[rarity]} <img src={cardCoinImage} alt="" width={64} height={64} draggable={false} /></button>
                : <span className="ka-chip">{L('Set complet', 'Весь набор')}: {SET_COINS[rarity]} <img src={cardCoinImage} alt="" width={64} height={64} draggable={false} /></span>}
          </header>
          <div className="ka-grid">{cardsOf(rarity).map((card) => { const copies = status.cards[card.id] ?? 0; return <CardFace key={card.id} id={card.id} locked={copies < 1} copies={copies} />; })}</div>
        </section>;
      })}

      {status && <section className="tx-glass ka-all">
        <h2>{L('Albumul complet', 'Весь альбом')}</h2>
        {status.claimed.includes('all')
          ? <p className="ka-hint">✓ {L('Ai luat premiul mare. Felicitări!', 'Главный приз получен. Поздравляем!')}</p>
          : status.album.active
            ? <>
              <p className="ka-gems">{status.album.diamonds} 💎</p>
              <p className="ka-hint">{L('Strânge toate cele 12 cărți și diamantele intră în portofel.', 'Собери все 12 карт, и алмазы попадут в кошелёк.')}</p>
              {setComplete(status.cards, 'all') && <button type="button" className="cb-play" disabled={busy !== null} onClick={() => void claim('all')}>{L('IA PREMIUL', 'ЗАБРАТЬ ПРИЗ')}</button>}
            </>
            : <p className="ka-hint">{L('Premiul mare pentru toate cele 12 cărți va fi anunțat de administrator.', 'Главный приз за все 12 карт объявит администратор.')}</p>}
      </section>}

      <p className="tx-glass tx-note">{L('În fiecare zi primești un cufăr gratuit; încă două se deschid cu monede din bancă. O carte pe care o ai deja îți întoarce monede. Monedele nu sunt diamante și nu se retrag.', 'Каждый день ты получаешь бесплатный сундук; ещё два открываются за монеты из банка. Карта, которая уже есть, возвращает монеты. Монеты — не алмазы, их нельзя вывести.')}</p>
    </div>
    {opening && status && <ChestOpener status={status} onClose={() => setOpening(false)} />}
  </>;
}
