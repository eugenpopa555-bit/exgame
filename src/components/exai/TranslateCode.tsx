import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, Link2 } from 'lucide-react';
import { translateRoomStatus } from '@/lib/translate-room.functions';
import { formatRoomCode, roomJoinPath } from '@/lib/translate-room';

export type TranslateRoom = { code: string; secret: string };
export type RoomCreated = TranslateRoom | { error: 'closed' | 'limit' | 'failed' };
type Ui = 'ro' | 'ru' | 'en';

function Waiting({ room, ui }: { room: TranslateRoom; ui: Ui }) {
  const status = useServerFn(translateRoomStatus);
  const [copied, setCopied] = useState(false);
  const T = (ro: string, ru: string, en: string) => (ui === 'ru' ? ru : ui === 'en' ? en : ro);
  const state = useQuery({
    queryKey: ['translate-room', room.code],
    queryFn: () => status({ data: room }),
    refetchInterval: (query) => (query.state.data?.joined || query.state.data?.alive === false ? false : 3000),
    retry: 2,
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${roomJoinPath(room.code)}`);
      setCopied(true);
    } catch { setCopied(false); }
  };
  return <div className="translate-code" data-joined={state.data?.joined === true}>
    <small>{T('Codul conversației', 'Код разговора', 'Conversation code')}</small>
    <strong aria-label={T('Cod', 'Код', 'Code')}>{formatRoomCode(room.code)}</strong>
    <p role="status">{state.data?.joined
      ? <><Check />{T('Persoana s-a conectat. Puneți căștile și apasă Începe.', 'Собеседник подключился. Наденьте наушники и нажми «Начать».', 'The other person has joined. Put your headphones on and press Start.')}</>
      : state.data?.alive === false
        ? T('Codul a expirat. Cere unul nou.', 'Код истёк. Запроси новый.', 'The code has expired. Ask for a new one.')
        : T('Persoana deschide exgame.app/traducator/cod pe telefonul ei și scrie codul. Aștept…', 'Собеседник открывает exgame.app/traducator/cod на своём телефоне и вводит код. Жду…', 'The other person opens exgame.app/traducator/cod on their phone and types the code. Waiting…')}</p>
    <button type="button" className="exai-voice-switch" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? T('Link copiat', 'Ссылка скопирована', 'Link copied') : T('Copiază linkul cu cod', 'Скопировать ссылку с кодом', 'Copy the link with the code')}</button>
  </div>;
}

/**
 * Lets the player hand a short code to the person they talk with: that person enters it on
 * their own phone, with their own headphones, and both hear the other in their own language.
 */
export function TranslateCodeHost({ ui, room, onRoom, create }: { ui: Ui; room: TranslateRoom | null; onRoom: (room: TranslateRoom) => void; create: () => Promise<RoomCreated> }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const T = (ro: string, ru: string, en: string) => (ui === 'ru' ? ru : ui === 'en' ? en : ro);
  const ask = async () => {
    if (busy) return;
    setBusy(true); setProblem(null);
    try {
      const reply = await create();
      if ('error' in reply) setProblem(reply.error === 'closed'
        ? T('Conectarea prin cod este oprită acum.', 'Подключение по коду сейчас выключено.', 'Connecting by code is switched off right now.')
        : reply.error === 'limit' ? T('Ai cerut prea multe coduri azi. Încearcă mâine.', 'Слишком много кодов за сегодня. Попробуй завтра.', 'Too many codes today. Try again tomorrow.')
          : T('Nu am putut face codul. Încearcă din nou.', 'Не удалось создать код. Попробуй ещё раз.', 'The code could not be made. Try again.'));
      else onRoom(reply);
    } catch {
      setProblem(T('Nu am putut face codul. Verifică internetul.', 'Не удалось создать код. Проверь интернет.', 'The code could not be made. Check your internet connection.'));
    } finally { setBusy(false); }
  };
  if (room) return <Waiting room={room} ui={ui} />;
  return <>
    <button type="button" className="exai-voice-switch translate-code-ask" disabled={busy} onClick={() => void ask()}><Link2 />{busy ? T('Fac codul…', 'Создаю код…', 'Making the code…') : T('Conectare prin cod', 'Подключение по коду', 'Connect by code')}</button>
    {problem && <p role="alert" className="exai-voice-error">{problem}</p>}
  </>;
}
