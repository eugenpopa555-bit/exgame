import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Bot, Eye, Flag, Gem, LockKeyhole, MessageCircle, Play, Users, ChevronDown, ChevronUp, Check } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { readDraughts } from '@/lib/draughts.functions';
import cover from '@/assets/draughts-cover.png.asset.json';
import { useGameSchedules } from '@/lib/game-schedule';

type Member = Awaited<ReturnType<typeof readDraughts>>['members'][number];
type Props = {
  id: string | undefined; userId: string; players: Member[]; spectators: Member[]; me: Member | undefined;
  busy: boolean; closed: boolean; loading: boolean; host: boolean;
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
        <p>{L('DEMO gratuit, fără diamante și premii. Doar doi jucători. Albele încep; captura este obligatorie, inclusiv înapoi. Continuă captura cu aceeași piesă. Damca merge pe diagonale libere. 10 minute/jucător. La ieșire, adversarul câștigă.', 'Бесплатное ДЕМО, без алмазов и призов. Только два игрока. Белые начинают; взятие обязательно, в том числе назад. Продолжай взятие той же шашкой. Дамка ходит по свободным диагоналям. 10 минут/игрок. При выходе соперник побеждает.')}</p>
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

export function DraughtsModeChoice({ onDemo, onRobot, onBack }: { onDemo: () => void; onRobot: () => void; onBack: () => void }) {
  const { lang } = useI18n(); const L = (a: string, b: string) => lang === 'ru' ? b : a;
  const schedules = useGameSchedules();
  const robotPrizes = schedules.data?.some(s => s.game==='russian-draughts' && s.reward_mode==='real');
  return <section className="draughts-mode-choice" role="dialog" aria-modal="true" aria-label={L('Alege modul de joc', 'Выбери режим игры')}>
    <div className="draughts-mode-art"><img src={cover.url} alt={L('Dame rusești', 'Русские шашки')}/><h2 className="font-display">EX · {L('DAME RUSEȘTI', 'РУССКИЕ ШАШКИ')}<span>1 VS 1</span></h2></div>
    <div className="draughts-mode-content"><h1 className="font-display">{L('CUM VREI SĂ JOCI?', 'КАК ХОЧЕШЬ ИГРАТЬ?')}</h1><div className="draughts-mode-options"><Button variant="outline" className="draughts-mode-option demo-option" onClick={onDemo}><Users/><b>DEMO</b><span>{L('Cu un jucător', 'С игроком')}</span></Button><Button variant="outline" className="draughts-mode-option robot-option" onClick={onRobot}><Bot/><b>{L('ROBOT', 'РОБОТ')}</b><span>{robotPrizes ? L('Victorie → Voucher 7 sau 30 zile', 'Победа → Ваучер 7 или 30 дней') : L('Expert · foarte greu', 'Эксперт · очень трудно')}</span></Button><Button variant="outline" disabled className="draughts-mode-option diamonds-option"><Gem/><b>{L('DIAMANTE', 'АЛМАЗЫ')}</b><span><LockKeyhole/>{L('Indisponibil', 'Недоступно')}</span></Button></div><p className="text-muted-foreground">{robotPrizes ? L('Participare gratuită. Învinge robotul pe Ușor pentru voucherul de o săptămână sau pe Greu pentru cel de o lună. Înfrângerea nu scade soldul; DEMO între jucători rămâne fără premii.', 'Участие бесплатно. Победи робота на лёгком и получи ваучер на неделю, на трудном — на месяц. Проигрыш не уменьшает баланс; ДЕМО между игроками без призов.') : L('DEMO și robotul sunt gratuite, fără premii. Diamantele reale din portofel nu pot fi puse ca miză între jucători.', 'ДЕМО и робот бесплатны, без призов. Реальные алмазы из кошелька нельзя ставить в игре против других игроков.')}</p><Button variant="ghost" className="justify-start" onClick={onBack}>{L('Înapoi la Jocuri', 'Назад к Играм')}</Button></div>
  </section>;
}