import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import '@/game/diamond-racing/racing.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Eye, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReadFailure } from '@/components/exg/ReadFailure';
import { checkedRead } from '@/lib/checked-read';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { useAuth } from '@/lib/auth';
import { nextRaceUnread, raceReadyStatus, shouldShowRace } from '@/lib/race-room';
import { useFfProfile } from '@/components/exg/FfProfile';
import { useI18n } from '@/lib/i18n';
import { useWinter } from '@/lib/season-provider';
import { searchPlayers } from '@/lib/players.functions';
import { StoredAvatar } from '@/components/exg/Img';
import { NewYearGarland } from '@/components/exg/NewYearDecor';
import { uploadRaceFinishPhoto } from '@/lib/race-finish.functions';
import { createRaceFinishConfirmation } from '@/lib/race-finish-flow';
import { DiamondScene, type RaceHud } from '@/game/diamond-racing/scene';
import { RaceVideo, type RaceClip } from '@/game/diamond-racing/cinematic';
import { CarPicker } from '@/game/diamond-racing/cars';
import { finishCinematic } from '@/game/diamond-racing/cinematic-rules';
import { ControlEditor, ControlSetupPrompt, RaceControls, useControlLayout } from '@/game/diamond-racing/control-editor';
import { createRaceAudio, type RaceAudio } from '@/game/diamond-racing/audio';
import racingCover from '@/assets/diamond-racing-cover.jpg';
import {
  DEFAULT_RACE_SETTINGS,
  TRACK_LENGTH,
  VERSUS_SECONDS,
  createRaceState,
  normalizeRaceSettings,
  raceIntroMilliseconds,
  startRace,
  versusGridPosition,
  type BotState,
  type RaceCinematic,
  type RaceInput,
  type RaceSettings,
  type RaceState,
  type RaceCar,
} from '@/game/diamond-racing/rules';

export const Route = createFileRoute('/gaming/race-room/$id')({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [
    { title: 'Cursă DEMO între prieteni | EX GAMING' },
    { name: 'description', content: 'Cameră de cursă DEMO gratuită: invită prieteni și clanul, întreceți-vă până la finiș și lăsați spectatorii să privească.' },
    { property: 'og:title', content: 'Cursă DEMO între prieteni | EX GAMING' },
    { property: 'og:description', content: 'Întrecere gratuită EX Diamond Racing între prieteni, cu spectatori.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: RaceRoomPage,
});

type Member = { room_id: string; user_id: string; role: string; status: string; nickname: string | null; avatar: string | null; finished_at: string | null; ready_at: string | null };
type Room = { id: string; host_id: string; status: string; starts_at: string | null; winner_id: string | null; winner_name: string | null };
type Remote = { p: number; l: number; h: number; s: number; at: number };
type RaceMsg = Database['public']['Tables']['race_messages']['Row'];
const MAX_PLAYERS = 6;
const MAX_SPECTATORS = 30;

function useLandscape() {
  const [land, setLand] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia('(orientation: landscape)');
    const on = () => setLand(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return land;
}

function RaceRoomPage() {
  const { id } = Route.useParams();
  const { lang } = useI18n();
  const L = useCallback((ro: string, ru: string) => (lang === 'ru' ? ru : ro), [lang]);
  const land = useLandscape();
  const { userId, ready } = useAuth();
  const qc = useQueryClient();
  const [returnedToLobby, setReturnedToLobby] = useState(false);

  const data = useQuery({
    queryKey: ['raceroom', id, userId],
    enabled: !!userId,
    queryFn: async () => {
      const [room, members] = await Promise.all([
        checkedRead(supabase.from('race_rooms').select('id, host_id, status, starts_at, winner_id, winner_name').eq('id', id).maybeSingle()),
        checkedRead(supabase.from('race_room_members').select('room_id, user_id, role, status, nickname, avatar, finished_at, ready_at').eq('room_id', id).order('created_at')),
      ]);
      return { room: room as Room | null, members: (members ?? []) as Member[] };
    },
  });
  const raceStartedAt = data.data?.room?.starts_at ?? null;
  useEffect(() => { setReturnedToLobby(false); }, [raceStartedAt]);
  useEffect(() => {
    const ch = supabase
      .channel(`raceroom-${id}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'race_rooms', filter: `id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ['raceroom', id] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'race_room_members', filter: `room_id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ['raceroom', id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, qc]);

  if (land === null || !ready) return <div className="fixed inset-0 z-[60] bg-background" />;
  if (!land) return <main className="racing-game is-winter"><section className="race-rotate-screen" role="alert">
    <div className="race-phone-stage" aria-hidden="true"><div className="race-phone"><span /></div></div>
    <h1>{L('ÎNTOARCE TELEFONUL', 'ПОВЕРНИ ТЕЛЕФОН')}</h1>
    <p>{L('Întoarce telefonul pe orizontală pentru a intra în camera cursei!', 'Поверни телефон горизонтально, чтобы войти в комнату гонки!')}</p>
    <Link to="/gaming" className="text-secondary">‹ {L('Înapoi la jocuri', 'Назад к играм')}</Link>
  </section></main>;
  if (!userId) return <div className="fixed inset-0 z-[60] grid place-items-center bg-background"><Link to="/auth" search={{ next: `/gaming/race-room/${id}` }} className="text-primary">{L('Autentifică-te', 'Войти')}</Link></div>;
  if (data.isLoading) return <div className="fixed inset-0 z-[60] grid place-items-center bg-background text-muted-foreground">…</div>;
  if (data.isError && !data.data) return <ReadFailure className="fixed inset-0 z-[60] flex-col" onRetry={() => data.refetch()}/>;
  const room = data.data?.room;
  const members = (data.data?.members ?? []).filter(m => m.status === 'accepted');
  const me = members.find(m => m.user_id === userId);
  if (!room || room.status === 'closed' || !me) return <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-background p-6 text-center">
    <p className="font-display text-lg">{L('Camera nu mai este disponibilă', 'Комната больше недоступна')}</p>
    <p className="text-sm text-muted-foreground">{L('Intră doar dacă ai fost chemat și ai acceptat.', 'Вход только по приглашению.')}</p>
    <Link to="/gaming" className="text-primary">‹ {L('Jocuri', 'Игры')}</Link>
  </div>;
  if (shouldShowRace(room.status, returnedToLobby)) return <RaceView key={room.starts_at ?? 'x'} room={room} members={members} userId={userId} L={L} onBack={() => setReturnedToLobby(true)} />;
  return <Lobby key={room.starts_at ?? 'lobby'} room={room} members={members} all={data.data?.members ?? []} userId={userId} L={L} onResume={() => setReturnedToLobby(false)} />;
}

type LFn = (ro: string, ru: string) => string;

function Lobby({ room, members, all, userId, L, onResume }: { room: Room; members: Member[]; all: Member[]; userId: string; L: LFn; onResume: () => void }) {
  const { lang } = useI18n();
  const [choosingCar, setChoosingCar] = useState(false);
  const [controlPrompt, setControlPrompt] = useState(false);
  const [editingControls, setEditingControls] = useState(false);
  const [controlSettings, setControlSettings] = useState<RaceSettings>({ ...DEFAULT_RACE_SETTINGS });
  const controlLayout = useControlLayout(controlSettings.controls);
  useEffect(() => { try { setControlSettings(normalizeRaceSettings(JSON.parse(localStorage.getItem('exg-racing-settings-v1') ?? 'null'))); } catch { /* defaults */ } }, []);
  const [car, setCar] = useState<RaceCar>('coupe');
  useEffect(() => { setCar(localStorage.getItem('exg-racing-car') === 'sedan' ? 'sedan' : 'coupe'); }, []);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const ffp = useFfProfile({ landscape: true });
  const [invite, setInvite] = useState(false);
  const [chat, setChat] = useState(false);
  const [unread, setUnread] = useState(0);
  const [specOpen, setSpecOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const isHost = room.host_id === userId;
  const racing = room.status === 'racing';
  const players = members.filter(m => m.role === 'player');
  const spectators = members.filter(m => m.role === 'spectator');
  const mine = members.find(m => m.user_id === userId)!;
  const readiness = raceReadyStatus(players);
  const readyCount = readiness.confirmed;
  const allReady = readiness.allReady;
  const invited = all.filter(m => m.status === 'invited').length;
  const openProfile = (p: { user_id: string; nickname: string | null; avatar: string | null }) => ffp.open({ userId: p.user_id, nickname: p.nickname, avatar: p.avatar });

  useEffect(() => {
    const ch = supabase.channel(`race-unread-${room.id}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'race_messages', filter: `room_id=eq.${room.id}` }, payload => {
        const message = payload.new as RaceMsg;
        setUnread(count => nextRaceUnread(count, message.user_id === userId, chat));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [room.id, userId, chat]);
  useEffect(() => { if (chat) setUnread(0); }, [chat]);

  const run = async (fn: () => PromiseLike<{ data: unknown }>) => {
    setBusy(true);
    try {
      const { data } = await fn();
      if (data === 'full') toast.error(L('Locurile sunt ocupate', 'Мест нет'));
      else if (data === 'need_players') toast.error(L('Sunt necesari cel puțin 2 piloți', 'Нужно минимум 2 пилота'));
      else if (data === 'not_ready') toast.error(L('Toți piloții trebuie să confirme că sunt gata', 'Все пилоты должны подтвердить готовность'));
      else if (data !== 'ok') toast.error(L('Nu s-a putut', 'Не удалось'));
      if (data === 'ok') await qc.invalidateQueries({ queryKey: ['raceroom', room.id] });
    } finally { setBusy(false); }
  };
  const leave = async () => {
    await supabase.rpc('leave_race_room', { _room: room.id });
    navigate({ to: '/gaming' });
  };

  return <div className="kw-room winter-app fixed inset-0 z-[60] flex flex-col overflow-hidden text-foreground">
    <header className="winter-garland-header relative flex shrink-0 items-center gap-3 px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.25rem,env(safe-area-inset-top))]">
      <NewYearGarland />
      <div className="kw-room-me flex min-w-0 items-center gap-2 pr-6">
        <StoredAvatar bucket="avatars" path={profile?.avatar_url ?? null} fallback={profile?.ff_nickname ?? 'EX'} className="h-9 w-9 shrink-0 rounded-sm" />
        <p className="truncate text-xs font-semibold">{profile?.ff_nickname ?? '—'}</p>
        {profile?.ff_level ? <span className="shrink-0 rounded bg-background/60 px-1.5 text-[10px]">Lv.{profile.ff_level}</span> : null}
      </div>
      <div className="ml-auto flex items-center gap-2 pr-[max(0.75rem,env(safe-area-inset-right))]">
        <p className="font-display text-base uppercase tracking-wide">{L('CURSĂ', 'ГОНКА')} <sup className="text-[10px] text-secondary">DEMO</sup></p>
        <Link to="/" aria-label="Home" className="kw-room-iconbtn">⌂</Link>
        <button onClick={() => void leave()} aria-label={L('Ieși', 'Выйти')} className="kw-room-iconbtn">✕</button>
      </div>
    </header>

    <div className="flex min-h-0 flex-1 gap-3 px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2">
      <aside className="flex w-[34%] min-w-0 flex-col gap-2">
        <div className="kw-room-panel flex min-h-0 flex-1 flex-col p-2.5">
          <p className="mb-1.5 truncate font-display text-sm">ID {room.id.slice(0, 8).toUpperCase()}</p>
          <img src={racingCover} alt="EX Diamond Racing" width={1280} height={720} className="aspect-[16/8] w-full shrink-0 rounded-sm border border-primary/40 object-cover" />
          <p className="mt-2 text-xs font-semibold uppercase text-gold">{L('REGULI · ÎNTRECERE', 'ПРАВИЛА · ГОНКА')}</p>
          <p className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto text-xs text-muted-foreground">{L('Gratis, fără diamante și fără premii. Primul care ajunge la finiș câștigă. Pe drum sunt doar fulgere ⚡ de viteză. Pereții de pe margine sunt din cauciuc și te aruncă înapoi pe drum.', 'Бесплатно, без алмазов и призов. Кто первым финиширует — побеждает. На дороге только молнии ⚡ ускорения. Резиновые стены отбрасывают обратно на дорогу.')}</p>
        </div>
        {room.winner_name && <div className="kw-room-panel shrink-0 px-3 py-2 text-xs">🏆 {L('Ultimul câștigător', 'Последний победитель')}: <b className="text-gold">{room.winner_name}</b></div>}
        <button onClick={() => setChat(true)} className="kw-room-panel relative flex shrink-0 items-center gap-3 px-3 py-2 text-left text-xs" aria-label={L('Deschide chatul cursei', 'Открыть чат гонки')}>
          <span className="text-lg">💬</span>
          <span className="truncate text-muted-foreground">{L('Răspunde în chat', 'Ответить в чате')}</span>
          {unread > 0 && <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full border-2 border-background bg-destructive px-1 text-[10px] font-bold text-destructive-foreground" aria-label={L(`${unread} mesaje noi`, `${unread} новых сообщений`)}>{unread > 99 ? '99+' : unread}</span>}
        </button>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="kw-room-panel flex min-h-0 flex-1 flex-col p-2.5">
          <div className="mb-2 flex items-center gap-3 border-b border-border/60 pb-1.5 text-xs">
            <span className="font-semibold">👥 {players.length}/{MAX_PLAYERS}</span>
            <span className="truncate text-muted-foreground">{racing ? L('Cursa este în desfășurare', 'Гонка продолжается') : players.length < 2 ? L('Așteptăm piloții', 'Ждём пилотов') : isHost ? L('Poți porni cursa', 'Можно начинать') : L('Gazda pornește cursa', 'Хост запускает гонку')}{invited ? ` · ${invited} ${L('invitați', 'приглашены')}` : ''}</span>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-1">
            {Array.from({ length: MAX_PLAYERS }).map((_, i) => {
              const p = players[i];
              return <div key={i} className="flex gap-1">
                <div className="kw-room-num !w-6 !text-sm">{i + 1}</div>
                {p ? <div className={`kw-room-slot kw-room-slot-filled flex-1 ${p.user_id === userId ? 'kw-room-slot-mine' : ''}`}>
                  <button type="button" onClick={() => openProfile(p)} className="min-w-0 flex-1 truncate text-left" aria-label={L(`Profilul lui ${p.nickname ?? 'jucător'}`, `Профиль ${p.nickname ?? 'игрока'}`)}>{p.nickname ?? '—'}{p.user_id === room.host_id ? ' ★' : ''}</button>
                  <span className={`kw-room-ready-state ${p.ready_at ? 'is-ready' : ''}`} aria-label={p.ready_at ? L(`${p.nickname ?? 'Pilot'} este gata`, `${p.nickname ?? 'Пилот'} готов`) : L(`${p.nickname ?? 'Pilot'} nu este gata`, `${p.nickname ?? 'Пилот'} не готов`)}>{p.ready_at ? '✓' : '…'}</span>
                  {p.user_id === userId && !racing && <button disabled={busy} onClick={() => void run(() => supabase.rpc('move_race_seat', { _room: room.id, _role: 'spectator' }))} aria-label={L('Mută-te la spectatori', 'К зрителям')} className="ml-auto shrink-0 rounded-sm bg-background/40 px-1 text-[10px]">👁</button>}
                </div> : mine.role === 'spectator' && !racing ? <button disabled={busy} onClick={() => void run(() => supabase.rpc('move_race_seat', { _room: room.id, _role: 'player' }))} className="kw-room-slot kw-room-slot-free flex-1">+ {L('Ia locul', 'Занять место')}</button> : <div className="kw-room-slot flex-1" />}
              </div>;
            })}
          </div>
          <div className="relative mt-2 min-h-0 flex-1">
            <button onClick={() => setSpecOpen(v => !v)} className="kw-room-spec-tab">{L('LISTA SPECTATORILOR', 'СПИСОК ЗРИТЕЛЕЙ')} <span className="ml-2">({spectators.length}/{MAX_SPECTATORS})</span> <span className="ml-1">{specOpen ? '▼' : '▲'}</span></button>
            {specOpen && <div className="no-scrollbar mt-1 grid max-h-full grid-cols-3 gap-1 overflow-y-auto">
              {spectators.map(s => <button type="button" onClick={() => openProfile(s)} key={s.user_id} className={`kw-room-slot kw-room-slot-filled ${s.user_id === userId ? 'kw-room-slot-mine' : ''}`}><span className="truncate">{s.nickname ?? '—'}</span></button>)}
              {mine.role === 'player' && !racing && <button disabled={busy} onClick={() => void run(() => supabase.rpc('move_race_seat', { _room: room.id, _role: 'spectator' }))} className="kw-room-slot kw-room-slot-free">👁 {L('La spectatori', 'К зрителям')}</button>}
            </div>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {isHost && !racing && <button onClick={() => setInvite(true)} className="kw-room-invite">
            <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 shrink-0"><path d="M5 2v20" stroke="currentColor" strokeWidth="2.2" /><path d="M6 3c4-2 7 2 13 0l-3 5 4 5c-6 2-9-2-14 0z" fill="currentColor" /><path d="M2 18h6M5 15v6" stroke="currentColor" strokeWidth="2.4" /></svg>
            {L('INVITĂ PRIETENI', 'ПРИГЛАСИТЬ ДРУЗЕЙ')}
          </button>}
          {!racing && mine.role === 'player' && <button disabled={busy} onClick={() => mine.ready_at ? void run(() => supabase.rpc('set_race_ready', { _room: room.id, _ready: false })) : setChoosingCar(true)} className={`kw-room-ready ${mine.ready_at ? 'is-ready' : ''}`} aria-pressed={!!mine.ready_at}>
            {mine.ready_at ? `✓ ${L('SUNT GATA', 'Я ГОТОВ')}` : L('SUNT GATA', 'Я ГОТОВ')}
          </button>}
          {racing
            ? isHost
              ? <button disabled={busy} onClick={() => void run(() => supabase.rpc('end_race_room', { _room: room.id }))} className="kw-room-start !text-base">{L('ÎNCHEIE CURSA', 'ЗАВЕРШИТЬ ГОНКУ')}</button>
              : <button onClick={onResume} className="kw-room-start !text-base">{L('ÎNAPOI LA CURSĂ', 'НАЗАД К ГОНКЕ')}</button>
            : isHost
              ? <button disabled={busy || !allReady} onClick={() => void run(() => supabase.rpc('start_race_room', { _room: room.id }))} className="kw-room-start">{players.length < 2 ? L('Așteptăm piloții', 'Ждём пилотов') : allReady ? 'START' : L(`GATA ${readyCount}/${players.length}`, `ГОТОВЫ ${readyCount}/${players.length}`)}</button>
              : <p className="kw-room-start text-center !text-base">{allReady ? L('Așteaptă START-ul gazdei', 'Ждём старта хоста') : L(`Confirmări ${readyCount}/${players.length}`, `Готовы ${readyCount}/${players.length}`)}</p>}
        </div>
      </section>
    </div>
    {invite && <InvitePanel roomId={room.id} onClose={() => setInvite(false)} onProfile={openProfile} L={L} />}
    {chat && <ChatDrawer roomId={room.id} userId={userId} onClose={() => setChat(false)} onProfile={openProfile} L={L} />}
    {ffp.node}
    {choosingCar && <CarPicker lang={lang} value={car} onChange={value => { setCar(value); localStorage.setItem('exg-racing-car', value); }} onClose={() => setChoosingCar(false)} busy={busy} onConfirm={() => { setChoosingCar(false); setControlPrompt(true); }} />}
    {controlPrompt && !editingControls && <ControlSetupPrompt lang={lang} busy={busy} onEdit={() => setEditingControls(true)} onClose={() => setControlPrompt(false)} onContinue={() => { void run(() => supabase.rpc('set_race_ready', { _room: room.id, _ready: true })).then(() => setControlPrompt(false)); }} />}
    {editingControls && <ControlEditor lang={lang} layout={controlLayout.layout} steering={controlSettings.steering} side={controlSettings.controls} onSave={value => { controlLayout.save(value); setEditingControls(false); }} onCancel={() => setEditingControls(false)} />}
  </div>;
}

type Candidate = { user_id: string; nickname: string | null; level: number | null; avatar: string | null; relation: string; status: string | null; role: string | null };

function InvitePanel({ roomId, onClose, onProfile, L }: { roomId: string; onClose: () => void; onProfile: (p: { user_id: string; nickname: string | null; avatar: string | null }) => void; L: LFn }) {
  const search = useServerFn(searchPlayers);
  const [tab, setTab] = useState<'clan' | 'global'>('clan');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['racecand', roomId],
    queryFn: async () => ((await checkedRead(supabase.rpc('race_invite_candidates', { _room: roomId }))) ?? []) as Candidate[],
  });
  const found = useQuery({
    queryKey: ['racesearch', q],
    enabled: tab === 'global' && q.trim().length >= 2,
    queryFn: () => search({ data: { q: q.trim() } }),
  });
  const searching = q.trim().length >= 2;
  const online = useQuery({
    queryKey: ['race-online', roomId],
    enabled: tab === 'global' && !searching,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('race_online_candidates', { _room: roomId });
      if (error) throw error;
      return data as Candidate[];
    },
  });
  const send = async (target: string, role: 'player' | 'spectator') => {
    setBusy(target);
    try {
      const { data } = await supabase.rpc('invite_race_player', { _room: roomId, _user: target, _role: role });
      if (data === 'ok') toast.success(L('Cerere trimisă', 'Приглашение отправлено'));
      else toast.error(data === 'full' ? L('Locurile sunt ocupate', 'Мест нет') : data === 'already' ? L('Este deja în cameră', 'Уже в комнате') : L('Nu s-a putut', 'Не удалось'));
      await list.refetch();
      await online.refetch();
    } finally { setBusy(null); }
  };
  const rel = (r: string) => r === 'clan' ? L('În clan', 'В клане') : r === 'friend' ? L('Prieten', 'Друг') : L('Urmărit', 'Подписка');
  const rows: Candidate[] = tab === 'clan'
    ? (list.data ?? [])
    : !searching ? (online.data ?? []) : (found.data?.results ?? []).flatMap(p => {
      if (!p.id) return [];
      const known = list.data?.find(c => c.user_id === p.id);
      return [{ user_id: p.id, nickname: p.nickname, level: p.level, avatar: p.avatar, relation: 'global', status: known?.status ?? null, role: known?.role ?? null }];
    });
  return <>
    <div className="absolute inset-0 z-10 bg-background/40" onClick={onClose} />
    <div className="kw-room-invite-panel absolute inset-y-0 right-0 z-20 flex w-[min(46%,400px)] flex-col pr-[env(safe-area-inset-right)]">
      <div className="flex shrink-0 items-center gap-2 border-b border-gold/40 px-3 py-2">
        <Button variant="ghost" size="sm" onClick={() => setTab('clan')} className={`h-auto whitespace-normal rounded-sm px-2 py-1 font-display text-sm ${tab === 'clan' ? 'bg-foreground text-background' : 'text-muted-foreground'}`}>👤 {L('Clan și prieteni', 'Клан и друзья')}</Button>
        <Button variant="ghost" size="sm" onClick={() => setTab('global')} className={`h-auto rounded-sm px-2 py-1 font-display text-sm ${tab === 'global' ? 'bg-foreground text-background' : 'text-muted-foreground'}`}>🌍 Global</Button>
        <button onClick={onClose} aria-label={L('Închide', 'Закрыть')} className="ml-auto text-gold">›</button>
      </div>
      {tab === 'global' && <label className="mx-2 mt-2 flex shrink-0 items-center gap-2 rounded border border-border bg-background/60 px-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={L('Nume sau ID Free Fire', 'Ник или ID Free Fire')} className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </label>}
      {tab === 'global' && !searching && <p className="mx-3 mt-2 text-xs text-secondary">● {L('Online acum', 'Сейчас в сети')}</p>}
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {tab === 'clan' && list.isError && <ReadFailure onRetry={() => list.refetch()}/>}
        {(tab === 'clan' ? list.isLoading : searching ? found.isFetching : online.isLoading) && <p className="pt-4 text-center text-xs text-muted-foreground">…</p>}
        {tab === 'global' && (searching ? found.isError : online.isError) && <p role="alert" className="pt-4 text-center text-xs text-destructive">{L('Lista nu poate fi încărcată momentan.', 'Список временно недоступен.')}</p>}
        {tab === 'global' && !searching && !online.isLoading && !online.isError && rows.length === 0 && <p className="pt-4 text-center text-xs text-muted-foreground">{L('Niciun alt jucător online acum.', 'Других игроков сейчас нет в сети.')}</p>}
        {tab === 'global' && searching && !found.isFetching && !found.isError && rows.length === 0 && <p className="pt-4 text-center text-xs text-muted-foreground">{L('Niciun jucător găsit.', 'Игроки не найдены.')}</p>}
        {tab === 'clan' && !list.isLoading && !list.isError && rows.length === 0 && <p className="pt-4 text-center text-xs text-muted-foreground">{L('Nu ai încă colegi de clan sau prieteni. Caută în Global.', 'Нет соклановцев или друзей. Ищи в Global.')}</p>}
        {rows.map(p => {
          const inRoom = p.status === 'accepted';
          const state = inRoom ? (p.role === 'player' ? L('Pilot în cameră', 'Пилот в комнате') : L('Spectator', 'Зритель')) : p.status === 'invited' ? L('Invitat', 'Приглашён') : p.relation === 'online' ? L('● Online', '● В сети') : p.relation === 'global' ? 'EX GAMING' : rel(p.relation);
          const locked = inRoom || busy === p.user_id;
          return <div key={p.user_id} className="flex items-center gap-2">
            <button type="button" onClick={() => onProfile(p)} className="kw-room-friend flex min-w-0 flex-1 items-center gap-2 text-left">
              <StoredAvatar bucket="avatars" path={p.avatar} fallback={p.nickname ?? 'EX'} className="h-10 w-10 shrink-0 rounded-sm" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-semibold">{p.nickname ?? '—'}</p>
                <p className={`truncate text-[11px] ${p.status === 'invited' ? 'text-gold' : 'text-secondary'}`}>{state}{p.level ? ` · Lv.${p.level}` : ''}</p>
              </div>
            </button>
            <button disabled={locked} onClick={() => void send(p.user_id, 'player')} aria-label={L('Invită ca pilot', 'Пригласить пилотом')} className="kw-room-iconbtn disabled:opacity-40">＋</button>
            <button disabled={locked} onClick={() => void send(p.user_id, 'spectator')} aria-label={L('Invită ca spectator', 'Пригласить зрителем')} className="kw-room-iconbtn disabled:opacity-40">👁</button>
          </div>;
        })}
      </div>
      <p className="shrink-0 border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground">＋ {L('invită ca pilot', 'пилотом')} · 👁 {L('invită ca spectator', 'зрителем')}</p>
    </div>
  </>;
}

const emptyInput: RaceInput = { throttle: 0, brake: 0, steer: 0 };
const initialHud: RaceHud = { phase: 'ready', speed: 0, timeLeft: VERSUS_SECONDS, progress: 0, collected: 0, boostTime: 0, magnetTime: 0, bots: [] };

function RaceView({ room, members, userId, L, onBack }: { room: Room; members: Member[]; userId: string; L: LFn; onBack: () => void }) {
  const winter = useWinter();
  const { lang } = useI18n();
  const players = useMemo(() => members.filter(m => m.role === 'player'), [members]);
  const amPlayer = players.some(p => p.user_id === userId);
  const isHost = room.host_id === userId;
  const startsAt = room.starts_at ? Date.parse(room.starts_at) : Date.now();
  const game = useRef<RaceState>(createRaceState('versus'));
  const grid = useMemo(() => players.map((_, index) => versusGridPosition(index, players.length)), [players]);
  const myGridIndex = players.findIndex(player => player.user_id === userId);
  if (amPlayer && game.current.phase === 'ready') Object.assign(game.current, grid[myGridIndex] ?? versusGridPosition(0, players.length));
  const intro = useRef<RaceCinematic | null>(null);
  const [introActive, setIntroActive] = useState(() => Date.now() < startsAt);
  const [clip, setClip] = useState<RaceClip | null>(() => Date.now() < startsAt ? 'friends' : null);
  const finishPlayed = useRef(false);
  if (introActive && !intro.current) {
    const total = raceIntroMilliseconds(players.length);
    intro.current = {
      startedAt: performance.now() - (Date.now() - (startsAt - total)),
      racers: players.map((player, index) => ({ id: player.user_id, name: player.nickname ?? '—', progress: grid[index]!.progress, lateral: grid[index]!.lateral })),
    };
  }
  const input = useRef<RaceInput>({ ...emptyInput });
  const keys = useRef(new Set<string>());
  const settings = useRef<RaceSettings>({ ...DEFAULT_RACE_SETTINGS });
  const audio = useRef<RaceAudio | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const remotes = useRef(new Map<string, Remote>());
  const watch = useRef<string | null>(null);
  const finishRequest = useRef<Promise<{ data: unknown }> | null>(null);
  const confirmFinish = useMemo(() => createRaceFinishConfirmation(() => Promise.resolve(supabase.rpc('finish_race_room', { _room: room.id }))), [room.id]);
  const captureStarted = useRef(false);
  const finishPhotoUrl = useRef<string | null>(null);
  const beforeStep = useRef<((state: RaceState, dt: number) => void) | null>(null);
  const [hud, setHud] = useState<RaceHud>(initialHud);
  const [quality, setQuality] = useState<RaceSettings['quality']>('medium');
  const controlLayout = useControlLayout(settings.current.controls);
  const [watching, setWatching] = useState<string | null>(null);
  const [finishPhoto, setFinishPhoto] = useState<string | null>(null);
  const uploadFinishPhoto = useServerFn(uploadRaceFinishPhoto);
  const others = useMemo(() => players.filter(p => p.user_id !== userId), [players, userId]);
  const names = useMemo(() => new Map(players.map(p => [p.user_id, p.nickname ?? '—'])), [players]);

  useEffect(() => {
    try { settings.current = normalizeRaceSettings(JSON.parse(localStorage.getItem('exg-racing-settings-v1') ?? 'null')); } catch { /* defaults */ }
    game.current.car = localStorage.getItem('exg-racing-car') === 'sedan' ? 'sedan' : 'coupe';
    setQuality(settings.current.quality);
    const gesture = () => { if (!audio.current && amPlayer) audio.current = createRaceAudio(settings.current.engineVolume, settings.current.effectsVolume); };
    window.addEventListener('pointerdown', gesture);
    return () => { window.removeEventListener('pointerdown', gesture); audio.current?.dispose(); audio.current = null; };
  }, [amPlayer]);

  useEffect(() => {
    if (!amPlayer && !watch.current && players[0]) { watch.current = players[0].user_id; setWatching(players[0].user_id); }
  }, [amPlayer, players]);

  useEffect(() => () => { if (finishPhotoUrl.current) URL.revokeObjectURL(finishPhotoUrl.current); }, []);

  useEffect(() => {
    if (!amPlayer || hud.phase !== 'won' || captureStarted.current) return;
    captureStarted.current = true;
    const canvas = wrapper.current?.querySelector('canvas');
    if (!(canvas instanceof HTMLCanvasElement)) return;
    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      finishPhotoUrl.current = url;
      setFinishPhoto(url);
      void (async () => {
        const finishedResult = await finishRequest.current;
        if (finishedResult?.data !== 'ok') return;
        const { data: latestRoom } = await supabase.from('race_rooms').select('winner_id').eq('id', room.id).single();
        if (latestRoom?.winner_id !== userId || !room.starts_at) return;
        const form = new FormData();
        form.set('roomId', room.id);
        form.set('startsAt', room.starts_at);
        form.set('photo', blob, 'ex-finish.jpg');
        await uploadFinishPhoto({ data: form });
      })().catch(error => console.error('Race finish photo upload failed', error));
    }, 'image/jpeg', 0.9);
  }, [amPlayer, hud.phase, room.id, room.starts_at, uploadFinishPhoto, userId]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.add(e.code);
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // Live positions travel over a broadcast channel; only the finish is recorded on the server.
  useEffect(() => {
    const ch = supabase.channel(`race-pos-${room.id}`, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'pos' }, ({ payload }) => {
      const p = payload as { u: string; p: number; l: number; h: number; s: number };
      if (typeof p?.u === 'string' && names.has(p.u)) remotes.current.set(p.u, { p: p.p, l: p.l, h: p.h, s: p.s, at: performance.now() });
    }).subscribe();
    const timer = amPlayer ? setInterval(() => {
      const s = game.current;
      void ch.send({ type: 'broadcast', event: 'pos', payload: { u: userId, p: +s.progress.toFixed(2), l: +s.lateral.toFixed(2), h: +s.heading.toFixed(3), s: +s.speed.toFixed(2) } });
    }, 100) : null;
    return () => { if (timer) clearInterval(timer); supabase.removeChannel(ch); };
  }, [room.id, amPlayer, userId, names]);

  useEffect(() => {
    const toBot = (id: number, r: Remote, dt: number): BotState => {
      const age = Math.min(0.4, (performance.now() - r.at) / 1000);
      const progress = Math.min(TRACK_LENGTH, r.p + Math.cos(r.h) * r.s * age);
      const lateral = r.l + Math.sin(r.h) * r.s * age;
      void dt;
      return { id, progress, lateral, speed: r.s, targetLateral: lateral + r.h * 4, pace: 0, decisionIn: 1 };
    };
    beforeStep.current = (state, dt) => {
      if (amPlayer) {
        if (state.phase === 'ready' && !intro.current && Date.now() >= startsAt) startRace(state);
        state.bots = others.map((o, i) => {
          const r = remotes.current.get(o.user_id);
          if (r) return toBot(i, r, dt);
          const start = grid[players.findIndex(player => player.user_id === o.user_id)] ?? versusGridPosition(i, players.length);
          return { id: i, ...start, speed: 0, targetLateral: start.lateral, pace: 0, decisionIn: 1 };
        });
      } else {
        const target = watch.current ? remotes.current.get(watch.current) : undefined;
        if (target) {
          const b = toBot(0, target, dt);
          state.progress = b.progress; state.lateral = b.lateral; state.heading = target.h; state.speed = target.s;
        }
        state.bots = players.filter(p => p.user_id !== watch.current).map((o, i) => {
          const r = remotes.current.get(o.user_id);
          if (r) return toBot(i, r, dt);
          const start = grid[players.findIndex(player => player.user_id === o.user_id)] ?? versusGridPosition(i, players.length);
          return { id: i, ...start, speed: 0, targetLateral: start.lateral, pace: 0, decisionIn: 1 };
        });
      }
    };
    return () => { beforeStep.current = null; };
  }, [amPlayer, others, players, room.id, startsAt, grid]);

  const onHud = useCallback((next: RaceHud) => {
    if (amPlayer) finishRequest.current = confirmFinish(next.phase);
    setHud(next);
  }, [amPlayer, confirmFinish]);
  useEffect(() => {
    if (!amPlayer) return;
    const ending = finishCinematic(hud.phase, 0, true, room.winner_id, userId);
    if (!ending || finishPlayed.current) return;
    finishPlayed.current = true;
    setClip(ending);
  }, [amPlayer, hud.phase, room.winner_id, userId]);
  const noop = useCallback(() => undefined, []);
  const place = 1 + others.filter(o => (remotes.current.get(o.user_id)?.p ?? 0) > hud.progress).length;
  const speed = Math.round(hud.speed * 3.6);
  const secs = Math.max(0, Math.ceil(hud.timeLeft));
  const controls = <RaceControls input={input} steering={settings.current.steering} layout={controlLayout.layout} lang={lang} />;
  const order = [...players].sort((a, b) => (b.user_id === userId ? hud.progress : remotes.current.get(b.user_id)?.p ?? 0) - (a.user_id === userId ? hud.progress : remotes.current.get(a.user_id)?.p ?? 0));

  return <main ref={wrapper} className={`racing-game ${winter ? 'is-winter' : ''}`} data-scene-ready="false">
    <DiamondScene game={game} input={input} keys={keys} settings={settings} audio={audio} quality={quality} winter={winter} onHud={onHud} onReady={noop} wrapper={wrapper} beforeStep={beforeStep} intro={intro} onIntroDone={() => setIntroActive(false)} />
    {clip && <RaceVideo key={clip} clip={clip} lang={lang} deadline={clip === 'friends' ? startsAt : undefined} onDone={() => setClip(null)} />}
    <div className="race-topbar">
      <div className="race-top-left"><span className="race-brand">EX <b>VERSUS</b> DEMO</span></div>
      <div className="ml-auto flex gap-2">
        <button className="race-icon-button" onClick={onBack} aria-label={L('Înapoi în cameră', 'Назад в комнату')}>⌂</button>
        {isHost && <button className="race-icon-button" onClick={() => void supabase.rpc('end_race_room', { _room: room.id })} aria-label={L('Oprește cursa', 'Остановить гонку')}>✕</button>}
      </div>
    </div>

    <div className="race-hud" aria-live="polite">
      {amPlayer ? <>
        <div className="race-hud-item"><span>{L('LOC', 'МЕСТО')}</span><strong>{place}<small> / {players.length}</small></strong></div>
        <div className="race-hud-item"><span>{L('TIMP', 'ВРЕМЯ')}</span><strong>{String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</strong></div>
        <div className="race-hud-item"><span>{L('VITEZĂ', 'СКОРОСТЬ')}</span><strong>{speed}<small> km/h</small></strong></div>
        {hud.boostTime > 0 && <div className="race-hud-item race-power is-boost">⚡ {hud.boostTime.toFixed(1)}s</div>}
      </> : <>
        <div className="race-hud-item"><span><Eye className="inline h-3 w-3" /> {L('PRIVEȘTI', 'СМОТРИШЬ')}</span><strong>{watching ? names.get(watching) : '—'}</strong></div>
        <div className="race-hud-item"><span>{L('VITEZĂ', 'СКОРОСТЬ')}</span><strong>{speed}<small> km/h</small></strong></div>
      </>}
      <div className="race-progress"><span style={{ width: `${Math.min(100, Math.max(0, hud.progress) / TRACK_LENGTH * 100)}%` }} /></div>
    </div>

    <ol className="race-standings">
      {order.map((p, i) => <li key={p.user_id} className={p.user_id === userId ? 'is-me' : p.user_id === watching ? 'is-watched' : ''}><b>{i + 1}</b>{p.nickname ?? '—'}{members.find(m => m.user_id === p.user_id)?.finished_at ? ' 🏁' : ''}</li>)}
    </ol>

    {amPlayer && hud.phase === 'running' && controls}
    {!amPlayer && <div className="race-watch-bar" role="group" aria-label={L('Alege pe cine privești', 'Выбери, за кем смотреть')}>
      {players.map(p => <button key={p.user_id} type="button" aria-pressed={watching === p.user_id} className={watching === p.user_id ? 'is-active' : ''} onClick={() => { watch.current = p.user_id; setWatching(p.user_id); }}>👁 {p.nickname ?? '—'}</button>)}
    </div>}

    {room.winner_name && <div className="race-winner-banner">🏆 {room.winner_name} {L('a ajuns primul!', 'финишировал первым!')}</div>}
    {!clip && amPlayer && (hud.phase === 'won' || hud.phase === 'lost') && <section className="race-modal-backdrop">
      <div className="race-result" role="dialog" aria-modal="true">
        <h2>{room.winner_id === userId ? L('AI CÂȘTIGAT!', 'ТЫ ПОБЕДИЛ!') : hud.phase === 'won' ? L('FINIȘ!', 'ФИНИШ!') : L('TIMP EXPIRAT!', 'ВРЕМЯ ВЫШЛО!')}</h2>
        {finishPhoto && <figure className="race-finish-photo">
          <img src={finishPhoto} alt={L('Fotografia mașinii tale la finiș', 'Фото твоей машины на финише')} />
          <figcaption>{room.winner_id === userId ? `👑 ${L('FOTO FINIȘ · CÂȘTIGĂTOR', 'ФОТО ФИНИША · ПОБЕДИТЕЛЬ')}` : `🏁 ${L('FOTO FINIȘ', 'ФОТО ФИНИША')}`}</figcaption>
        </figure>}
        <p>{room.winner_name ? `🏆 ${room.winner_name}` : L('Așteptăm ceilalți piloți…', 'Ждём остальных пилотов…')}</p>
        <span>{L('Cursă DEMO gratuită — fără diamante și fără premii.', 'Бесплатная ДЕМО-гонка — без алмазов и призов.')}</span>
        <div><button className="kw-room-start !text-base" onClick={() => { if (isHost) void supabase.rpc('end_race_room', { _room: room.id }); onBack(); }}>{L('ÎNAPOI ÎN CAMERĂ', 'В КОМНАТУ')}</button></div>
      </div>
    </section>}
  </main>;
}

function ChatDrawer({ roomId, userId, onClose, onProfile, L }: { roomId: string; userId: string; onClose: () => void; onProfile: (p: { user_id: string; nickname: string | null; avatar: string | null }) => void; L: LFn }) {
  const [msgs, setMsgs] = useState<RaceMsg[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    supabase.from('race_messages').select('*').eq('room_id', roomId).order('created_at').limit(300).then(({ data }) => { if (alive) setMsgs(data ?? []); });
    const live = supabase.channel(`race-chat-${roomId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'race_messages', filter: `room_id=eq.${roomId}` }, payload => {
        const message = payload.new as RaceMsg;
        setMsgs(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      })
      .subscribe();
    return () => { alive = false; supabase.removeChannel(live); };
  }, [roomId]);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [msgs]);

  return <>
    <div className="absolute inset-0 z-10 bg-background/40" onClick={onClose} />
    <div className="kw-room-chat absolute inset-y-0 left-0 z-20 flex w-[47%] flex-col pl-[env(safe-area-inset-left)]">
      <div className="flex shrink-0 items-center border-b border-gold/40 px-3 py-2">
        <span className="rounded-sm bg-foreground px-3 py-1 font-display text-sm text-background">EX VERSUS DEMO</span>
        <span className="ml-3 truncate text-xs text-muted-foreground">{L('Chatul camerei', 'Чат комнаты')}</span>
        <button onClick={onClose} aria-label={L('Închide', 'Закрыть')} className="ml-auto text-gold">‹</button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-2">
        {msgs.length === 0 && <p className="pt-4 text-center text-xs text-muted-foreground">{L('Niciun mesaj încă. Scrie primul!', 'Сообщений пока нет. Напиши первым!')}</p>}
        {msgs.map(message => {
          const mine = message.user_id === userId;
          return <div key={message.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
            <button type="button" onClick={() => onProfile({ user_id: message.user_id, nickname: message.author_name, avatar: null })} className={`text-[10px] ${mine ? 'text-gold' : 'text-secondary'}`}>
              {message.author_name ?? '—'} · {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </button>
            <p className={`max-w-[85%] whitespace-pre-wrap break-words px-2.5 py-1.5 text-xs ${mine ? 'border-l-2 border-gold bg-gold/20' : 'bg-card'}`}>{message.body}</p>
          </div>;
        })}
      </div>
      <form className="flex shrink-0 items-center gap-2 border-t border-border bg-background/80 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" onSubmit={async event => {
        event.preventDefault();
        const body = text.trim();
        if (!body || sending) return;
        setSending(true);
        try {
          const { data, error } = await supabase.rpc('send_race_message', { _room: roomId, _body: body });
          if (error || data !== 'ok') toast.error(L('Mesajul nu a fost trimis', 'Сообщение не отправлено'));
          else setText('');
        } finally { setSending(false); }
      }}>
        <input value={text} onChange={event => setText(event.target.value)} maxLength={1000} placeholder={L('Scrie un mesaj…', 'Напиши сообщение…')} aria-label={L('Mesaj pentru cameră', 'Сообщение в комнату')} className="min-w-0 flex-1 rounded-sm border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-gold" />
        <button disabled={sending} className="kw-room-send">{L('TRIMITE', 'ОТПРАВИТЬ')}</button>
      </form>
    </div>
  </>;
}
