import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Bot, Flag, MessageCircle, Minus, Play, Plus, Users, ChevronDown, ChevronUp, Check, Undo2 } from 'lucide-react';
import { MAX_COIN_STAKE, STAKE_PRESETS, canStake, formatCoins } from '@/lib/coin-bank';
import { useCoinBalance } from '@/lib/use-coin-bank';
import { bankSounds } from '@/lib/menu-sounds';
import { coinImage } from './CoinBank';
import { useI18n } from '@/lib/i18n';
import type { readDraughts } from '@/lib/draughts.functions';
import cover from '@/assets/draughts-cover.png.asset.json';
import { useGameSchedules } from '@/lib/game-schedule';

type Member = Awaited<ReturnType<typeof readDraughts>>['members'][number];
type Props = {
  id: string | undefined; userId: string; players: Member[]; spectators: Member[]; me: Member | undefined;
  busy: boolean; closed: boolean; loading: boolean; host: boolean; stake: number;
  onMatch: () => void; onRobot: () => void; onStart: () => void; onReady: () => void; onInvite: () => void; onChat: () => void;
  onProfile: (p: Member) => void;
};
export function DraughtsLobby(p: Props) {
  const { lang } = useI18n(); const L = (a: string, b: string) => lang === 'ru' ? b : a;
  const [spectatorsOpen, setSpectatorsOpen] = useState(false);
  const confirmed = p.players.filter(m => m.ready).length;
  return <section className="draughts-lobby">
    <aside className="draughts-lobby-left">
      <div className="kw-room-panel draughts-description">
        <h2 className="font-display">{p.id ? `ID ${p.id.slice(0, 8).toUpperCase()}` : 'EX 1 VS 1'}</h2>
        <img src={cover.url} alt={L('EX Dame rusești', 'EX Русские шашки')} width={1254} height={1254}/>
        <h3 className="font-semibold text-gold">{L('REGULI · DAME', 'ПРАВИЛА · ШАШКИ')}</h3>
        {p.stake > 0 && <p className="draughts-stake-rule"><img src={coinImage} alt="" width={32} height={32}/>{L(`Miză ${p.stake} · câștigătorul ia ${p.stake * 2}`, `Ставка ${p.stake} · победитель берёт ${p.stake * 2}`)}</p>}
        <p>{p.stake > 0 ? L('Monedele se iau la START; la remiză se întorc. Doar doi jucători. Albele încep; captura este obligatorie, inclusiv înapoi. Continuă captura cu aceeași piesă. Damca merge pe diagonale libere. 10 minute/jucător. La ieșire, adversarul câștigă miza.', 'Монеты списываются на СТАРТЕ; при ничьей возвращаются. Только два игрока. Белые начинают; взятие обязательно, в том числе назад. Продолжай взятие той же шашкой. Дамка ходит по свободным диагоналям. 10 минут/игрок. При выходе соперник забирает ставку.') : L('DEMO gratuit, fără diamante și premii. Doar doi jucători. Albele încep; captura este obligatorie, inclusiv înapoi. Continuă captura cu aceeași piesă. Damca merge pe diagonale libere. 10 minute/jucător. La ieșire, adversarul câștigă.', 'Бесплатное ДЕМО, без алмазов и призов. Только два игрока. Белые начинают; взятие обязательно, в том числе назад. Продолжай взятие той же шашкой. Дамка ходит по свободным диагоналям. 10 минут/игрок. При выходе соперник побеждает.')}</p>
      </div>
      <Button variant="ghost" disabled={!p.id} onClick={p.onChat} className="kw-room-panel draughts-chat-trigger" aria-label={L('Deschide chatul damelor', 'Открыть чат шашек')}><MessageCircle/><span>{L('Răspunde în chat', 'Ответить в чате')}</span></Button>
    </aside>
    <section className="draughts-lobby-right">
      <div className="kw-room-panel draughts-seats">
        <div className="draughts-roster-heading"><span className="flex shrink-0 items-center gap-1"><Users/>{p.players.length}/2</span><span className="min-w-0 truncate text-muted-foreground">{p.players.length < 2 ? L('Așteptăm adversarul', 'Ждём соперника') : L('Confirmați că sunteți gata', 'Подтвердите готовность')}</span></div>
        <div className="draughts-seat-grid">{(['white', 'black'] as const).map((side, i) => {
          const member = p.players.find(m => m.role === side);
          return <div key={side} className="draughts-seat"><span className="kw-room-num">{i + 1}</span><div className={`kw-room-slot ${member ? 'kw-room-slot-filled' : ''} ${member?.user_id === p.userId ? 'kw-room-slot-mine' : ''}`}>
            {member && <><Button variant="ghost" className="draughts-seat-name" onClick={() => p.onProfile(member)}><span className="truncate">{member.nickname ?? 'EX'}{side === 'white' ? ' ★' : ''}</span></Button><span className="shrink-0" aria-label={member.ready ? L('Gata', 'Готов') : L('În așteptare', 'Ожидает')}>{member.ready ? '✓' : '…'}</span></>}
          </div></div>;
        })}</div>
        <div className="draughts-spectators"><Button variant="ghost" className="kw-room-spec-tab" aria-expanded={spectatorsOpen} onClick={() => setSpectatorsOpen(v => !v)}>{L('LISTA SPECTATORILOR', 'СПИСОК ЗРИТЕЛЕЙ')} <span>({p.spectators.length}/30)</span>{spectatorsOpen ? <ChevronDown/> : <ChevronUp/>}</Button>
          {spectatorsOpen && <div className="draughts-spectator-list">{p.spectators.length ? p.spectators.map(s => <Button key={s.user_id} variant="ghost" size="sm" className="kw-room-slot kw-room-slot-filled" onClick={() => p.onProfile(s)}><span className="truncate">{s.nickname ?? 'EX'}</span></Button>) : <p className="text-xs text-muted-foreground">{L('Niciun spectator încă', 'Зрителей пока нет')}</p>}</div>}
        </div>
      </div>
      <div className="draughts-lobby-actions">
        {p.id && p.host && p.players.length < 2 && <Button variant="outline" size="sm" disabled={p.busy} onClick={p.onRobot}><Bot/>{L('JOACĂ CU ROBOTUL', 'ИГРАТЬ С РОБОТОМ')}</Button>}
        {p.id && p.me?.role !== 'spectator' && <><Button variant="ghost" className="kw-room-invite" disabled={p.busy} onClick={p.onInvite}><Flag/>{L('INVITĂ PRIETENI', 'ПРИГЛАСИТЬ ДРУЗЕЙ')}</Button><Button variant="outline" className="draughts-ready" disabled={p.busy} aria-pressed={p.me?.ready} onClick={p.onReady}>{p.me?.ready && <Check/>}{L('SUNT GATA', 'Я ГОТОВ')}</Button></>}
        {!p.id ? <Button variant="ghost" className="kw-room-start draughts-start" disabled={p.busy || p.closed || p.loading} onClick={p.onMatch}><Play/>{p.closed ? L('JOC ÎNCHIS', 'ИГРА ЗАКРЫТА') : L('JOACĂ · DEMO', 'ИГРАТЬ · ДЕМО')}</Button> : p.host ? <Button variant="ghost" className="kw-room-start draughts-start" disabled={p.busy || p.players.length !== 2 || confirmed !== 2} onClick={p.onStart}>{p.players.length !== 2 ? L('Așteptăm adversarul', 'Ждём соперника') : confirmed !== 2 ? L(`GATA ${confirmed}/2`, `ГОТОВЫ ${confirmed}/2`) : 'START'}</Button> : <p className="kw-room-start draughts-start draughts-wait-label">{L('Așteaptă START-ul gazdei', 'Ждём старта хоста')}</p>}
      </div>
    </section>
  </section>;
}

export function DraughtsModeChoice({ onDemo, onRobot, onBack, onCoins, busy = false }: { onDemo: () => void; onRobot: () => void; onBack: () => void; onCoins: (stake: number) => void; busy?: boolean }) {
  const { lang } = useI18n(); const L = (a: string, b: string) => lang === 'ru' ? b : a;
  const schedules = useGameSchedules();
  const robotPrizes = schedules.data?.some(s => s.game==='russian-draughts' && s.reward_mode==='real');
  const bank = useCoinBalance();
  const balance = bank.data ?? 0;
  const [picking, setPicking] = useState(false);
  const [stake, setStake] = useState(1);
  const enough = canStake(balance, stake);
  const choose = (value: number) => { bankSounds.pick(); setStake(Math.min(MAX_COIN_STAKE, Math.max(1, Math.floor(value) || 1))); };
  return <section className="draughts-mode-choice" role="dialog" aria-modal="true" aria-label={L('Alege modul de joc', 'Выбери режим игры')}>
    <div className="draughts-mode-art"><img src={cover.url} alt={L('Dame rusești', 'Русские шашки')}/><h2 className="font-display">EX · {L('DAME RUSEȘTI', 'РУССКИЕ ШАШКИ')}<span>1 VS 1</span></h2></div>
    {picking ? <div className="draughts-mode-content draughts-stake">
      <h1 className="font-display">{L('CÂTE MONEDE PUI?', 'СКОЛЬКО МОНЕТ СТАВИШЬ?')}</h1>
      <p className="draughts-stake-balance"><img src={coinImage} alt="" width={48} height={48}/><span>{L('În banca mea', 'В моём банке')}</span><b data-testid="stake-balance">{bank.isPending ? '…' : formatCoins(balance)}</b></p>
      <div className="draughts-stake-presets">{STAKE_PRESETS.map(n => <Button key={n} variant="outline" aria-pressed={stake === n} disabled={balance < n} onClick={() => choose(n)}>{n}</Button>)}<Button variant="outline" aria-pressed={stake === balance && balance > 0} disabled={balance < 1} onClick={() => choose(balance)}>{L('Tot', 'Всё')}</Button></div>
      <div className="draughts-stake-stepper">
        <Button variant="outline" size="icon" aria-label={L('Mai puțin', 'Меньше')} disabled={stake <= 1} onClick={() => choose(stake - 1)}><Minus/></Button>
        <p><img src={coinImage} alt="" width={48} height={48}/><b data-testid="stake-value">{stake}</b></p>
        <Button variant="outline" size="icon" aria-label={L('Mai mult', 'Больше')} disabled={stake >= balance} onClick={() => choose(stake + 1)}><Plus/></Button>
      </div>
      {!bank.isPending && !enough && <p role="alert" className="draughts-stake-short">{L('Sold insuficient. Prinde monede la antrenamentul de la intrare.', 'Недостаточно монет. Лови монеты на тренировке при входе.')}</p>}
      <Button className="draughts-stake-go" disabled={busy || bank.isPending || !enough} onClick={() => onCoins(stake)}><Play/>{L(`JOACĂ PE ${stake}`, `ИГРАТЬ НА ${stake}`)} · {L('câștigi', 'выигрыш')} {stake * 2}</Button>
      <p className="text-muted-foreground">{L('Cauți un adversar cu aceeași miză sau inviți un prieten. Monedele se iau la START, iar câștigătorul le ia pe toate.', 'Ищешь соперника с такой же ставкой или приглашаешь друга. Монеты списываются на СТАРТЕ, победитель забирает всё.')}</p>
      <Button variant="ghost" className="justify-start" onClick={() => setPicking(false)}><Undo2/>{L('Înapoi', 'Назад')}</Button>
    </div> : <div className="draughts-mode-content"><h1 className="font-display">{L('CUM VREI SĂ JOCI?', 'КАК ХОЧЕШЬ ИГРАТЬ?')}</h1><div className="draughts-mode-options"><Button variant="outline" className="draughts-mode-option demo-option" onClick={onDemo}><Users/><b>DEMO</b><span>{L('Cu un jucător', 'С игроком')}</span></Button><Button variant="outline" className="draughts-mode-option robot-option" onClick={onRobot}><Bot/><b>{L('ROBOT', 'РОБОТ')}</b><span>{robotPrizes ? L('Victorie → Voucher 7 sau 30 zile', 'Победа → Ваучер 7 или 30 дней') : L('Expert · foarte greu', 'Эксперт · очень трудно')}</span></Button><Button variant="outline" className="draughts-mode-option coins-option" onClick={() => { bankSounds.pick(); setStake(Math.min(Math.max(1, stake), Math.max(1, balance))); setPicking(true); }}><img src={coinImage} alt="" width={96} height={96}/><b>{L('MONEDE', 'МОНЕТЫ')}</b><span>{bank.isSuccess ? `${L('Ai', 'У тебя')} ${formatCoins(balance)}` : L('1 la 1 pe monede', '1 на 1 на монеты')}</span></Button></div><p className="text-muted-foreground">{L('DEMO este gratuit. La MONEDE joci 1 la 1 pe monedele din banca ta: alegi miza, iar câștigătorul le ia pe toate. Diamantele din portofel nu pot fi puse ca miză.', 'ДЕМО бесплатно. В режиме МОНЕТЫ ты играешь 1 на 1 на монеты из своего банка: выбираешь ставку, и победитель забирает всё. Алмазы из кошелька ставить нельзя.')}{robotPrizes ? ' ' + L('Robotul: Ușor → voucher de o săptămână, Greu → de o lună.', 'Робот: лёгкий → ваучер на неделю, трудный → на месяц.') : ''}</p><Button variant="ghost" className="justify-start" onClick={onBack}>{L('Înapoi la Jocuri', 'Назад к Играм')}</Button></div>}
  </section>;
}
