import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { SearchX, ShieldCheck, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { scanPercent, type ScanAccount, type ScanPlayer } from '@/lib/account-scan';
import { findAccountForRecovery } from '@/lib/account-scan.functions';

const TXT = {
  ro: {
    scanning: 'Se caută contul în EX GAMING…', found: 'Am găsit contul', ask: 'Acesta este contul tău?', yes: 'Da, e contul meu', no: 'Nu, alt ID',
    missing: 'Nu am găsit acest cont', missingHint: (id: string) => `ID ${id} nu este înregistrat în EX GAMING. Verifică cifrele și încearcă din nou.`,
    error: 'Căutarea nu a reușit', errorHint: 'Verifică internetul și încearcă din nou.', retry: 'Încearcă din nou', other: 'Schimbă ID-ul',
    lv: 'Nv.', noClan: 'Fără clan', cancel: 'Anulează',
  },
  ru: {
    scanning: 'Ищем аккаунт в EX GAMING…', found: 'Аккаунт найден', ask: 'Это твой аккаунт?', yes: 'Да, это мой', no: 'Нет, другой ID',
    missing: 'Аккаунт не найден', missingHint: (id: string) => `ID ${id} не зарегистрирован в EX GAMING. Проверь цифры и попробуй снова.`,
    error: 'Поиск не удался', errorHint: 'Проверь интернет и попробуй снова.', retry: 'Повторить', other: 'Изменить ID',
    lv: 'Ур.', noClan: 'Без клана', cancel: 'Отмена',
  },
};

function Photo({ url, name, className }: { url: string | null; name: string; className: string }) {
  return url ? <img src={url} alt="" className={`${className} object-cover`} /> : <span className={`${className} grid place-items-center bg-muted font-display text-xs`}>{name.slice(0, 2).toUpperCase()}</span>;
}

/** The confirmed-account card, in the look of the game profile header. */
export function AccountCard({ account }: { account: ScanAccount }) {
  const { lang } = useI18n();
  const L = TXT[lang === 'ru' ? 'ru' : 'ro'];
  return (
    <section className="ff-id-header text-left" data-testid="scan-account">
      <div className="ff-id-top">
        <span className="ff-id-brand">FREE FIRE</span>
        <span className="ff-id-clan justify-end"><ShieldCheck className="h-4 w-4 shrink-0" /><span className="truncate">{account.clanName ?? L.noClan}</span></span>
      </div>
      <div className="ff-id-body">
        <div className="ff-id-portrait">
          <Photo url={account.avatarUrl} name={account.nickname} className="ff-id-photo h-[76px] w-[76px]" />
          <span className="ff-id-level">{L.lv}{account.level ?? '—'}</span>
        </div>
        <div className={`ff-id-details${account.bannerUrl ? ' has-banner' : ''}`} style={account.bannerUrl ? { backgroundImage: `linear-gradient(90deg, rgb(0 0 0 / .55), rgb(0 0 0 / .25)), url("${account.bannerUrl}")` } : undefined}>
          <h2 className="ff-id-name min-w-0">{account.nickname}</h2>
          <div className="ff-id-meta"><span className="ff-id-registered">EX GAMING</span></div>
        </div>
      </div>
      <div className="ff-id-bottom"><span className="px-2 py-1.5 text-xs">UID: {account.uid}</span></div>
    </section>
  );
}

function Row({ player, noClan, lv, uid }: { player: ScanPlayer | null; noClan: string; lv: string; uid?: string }) {
  return (
    <li className="ff-search-result">
      <div className="ff-search-game-row">
        <div className="ff-search-profile">
          <span className="ff-search-avatar">
            {player ? <Photo url={player.avatarUrl} name={player.nickname} className="ff-search-avatar-image" /> : <span className="ff-search-avatar-image block animate-pulse" />}
            <Star className="ff-search-star" fill="currentColor" strokeWidth={1.5} aria-hidden />
          </span>
          <span className="ff-search-copy">
            <b className="ff-search-name">{player?.nickname ?? '• • • • •'}</b>
            <span className="ff-search-details">
              <span className="ff-search-clan">{player ? player.clanName ?? noClan : '• • •'}</span>
              <span className="ff-search-level">{lv}{player?.level ?? '—'}</span>
            </span>
          </span>
        </div>
      </div>
      <div className="ff-search-extras"><span className="ff-search-mutual">EX GAMING</span><span className={uid ? 'ff-search-online' : 'ff-search-offline'}>ID {uid ?? '• • • • •'}</span></div>
    </li>
  );
}

type Phase = 'scan' | 'lock' | 'found' | 'missing' | 'error';

/** How long the found card stays circled before the screen darkens into the profile. */
const LOCK_MS = 1900;

/** Darkens the screen, runs through player cards like a scanner and asks the player to confirm the account it found. */
export function AccountScanner({ uid, onConfirm, onClose }: { uid: string; onConfirm: (account: ScanAccount) => void; onClose: () => void }) {
  const { lang } = useI18n();
  const L = TXT[lang === 'ru' ? 'ru' : 'ro'];
  const find = useServerFn(findAccountForRecovery);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('scan');
  const [percent, setPercent] = useState(0);
  const [players, setPlayers] = useState<ScanPlayer[]>([]);
  const [account, setAccount] = useState<ScanAccount | null>(null);
  const answer = useRef<Phase | null>(null);

  useEffect(() => {
    let live = true;
    const started = Date.now();
    answer.current = null;
    setPhase('scan'); setPercent(0); setAccount(null);
    find({ data: { uid } }).then((result) => {
      if (!live) return;
      setPlayers(result.players);
      setAccount(result.account);
      answer.current = result.account ? 'found' : 'missing';
    }).catch(() => { if (live) answer.current = 'error'; });
    const timer = setInterval(() => {
      const value = scanPercent(Date.now() - started, answer.current !== null);
      setPercent(value);
      if (value >= 100 && answer.current) { clearInterval(timer); setPhase(answer.current === 'found' ? 'lock' : answer.current); }
    }, 60);
    return () => { live = false; clearInterval(timer); };
  }, [uid, attempt, find]);

  useEffect(() => {
    if (phase !== 'lock') return;
    const timer = setTimeout(() => setPhase('found'), LOCK_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const rows: (ScanPlayer | null)[] = players.length ? players : [null, null, null, null];
  return (
    <div className="account-scan" data-phase={phase} role="dialog" aria-modal="true" aria-label={L.scanning}>
      <div className="account-scan-panel">
        {phase === 'scan' ? <>
          <div className="account-scan-window" aria-hidden>
            <ul className="account-scan-reel" style={{ animationDuration: `${Math.max(2, rows.length * 0.42)}s` }}>
              {[...rows, ...rows].map((player, index) => <Row key={index} player={player} noClan={L.noClan} lv={L.lv} />)}
            </ul>
            <span className="account-scan-beam" />
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{L.scanning}</span>
              <b className="font-display text-xl text-secondary" data-testid="scan-percent">{percent}%</b>
            </div>
            <div className="account-scan-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={L.scanning}><i style={{ width: `${percent}%` }} /></div>
            <p className="text-center text-xs text-muted-foreground">ID {uid}</p>
          </div>
          <Button type="button" variant="ghost" className="w-full text-xs text-muted-foreground" onClick={onClose}>{L.cancel}</Button>
        </> : phase === 'lock' && account ? <div className="account-scan-lock" data-testid="scan-lock">
          <p className="account-scan-lock-title" role="status">{L.found}</p>
          <ul className="account-scan-target">
            <Row player={account} noClan={L.noClan} lv={L.lv} uid={account.uid} />
            <span className="account-scan-ring" aria-hidden><i /><i /><i /><i /></span>
          </ul>
          <div className="account-scan-bar" aria-hidden><i style={{ width: '100%' }} /></div>
        </div> : phase === 'found' && account ? <div className="account-scan-reveal flex flex-col gap-3.5">
          <p className="text-center font-display text-lg text-secondary">{L.found}</p>
          <AccountCard account={account} />
          <p className="text-center text-base font-semibold">{L.ask}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={onClose}>{L.no}</Button>
            <Button type="button" onClick={() => onConfirm(account)}>{L.yes}</Button>
          </div>
        </div> : <>
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-destructive/15 text-destructive"><SearchX className="h-8 w-8" /></div>
          <p className="text-center font-display text-lg" role="alert">{phase === 'error' ? L.error : L.missing}</p>
          <p className="text-center text-sm text-muted-foreground">{phase === 'error' ? L.errorHint : L.missingHint(uid)}</p>
          {phase === 'error' && <Button type="button" className="w-full" onClick={() => setAttempt((n) => n + 1)}>{L.retry}</Button>}
          <Button type="button" variant={phase === 'error' ? 'outline' : 'default'} className="w-full" onClick={onClose}>{L.other}</Button>
        </>}
      </div>
    </div>
  );
}

/** Compact confirmed-account strip with the ID already filled in. */
export function ConfirmedAccount({ account, onChange }: { account: ScanAccount; onChange: () => void }) {
  const { lang } = useI18n();
  const L = TXT[lang === 'ru' ? 'ru' : 'ro'];
  return (
    <div className="space-y-1.5">
      <AccountCard account={account} />
      <button type="button" className="w-full text-center text-xs text-secondary" onClick={onChange}>{L.other}</button>
    </div>
  );
}
