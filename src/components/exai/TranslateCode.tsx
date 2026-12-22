import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, Link2, Share2 } from 'lucide-react';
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
  const [qr, setQr] = useState<{ size: number; path: string } | null>(null);
  // The square the other person scans with the phone camera: it opens the page with the code already filled in.
  useEffect(() => {
    let live = true;
    void import('qrcode').then((loaded) => {
      const lib = ('default' in loaded && loaded.default ? loaded.default : loaded) as typeof import('qrcode');
      const { modules } = lib.create(`${window.location.origin}${roomJoinPath(room.code)}`, { errorCorrectionLevel: 'M' });
      let path = '';
      for (let row = 0; row < modules.size; row++) for (let col = 0; col < modules.size; col++) if (modules.get(row, col)) path += `M${col} ${row}h1v1h-1z`;
      if (live) setQr({ size: modules.size, path });
    }).catch(() => { /* The typed code still works without the square. */ });
    return () => { live = false; };
  }, [room.code]);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const send = async () => {
    const url = `${window.location.origin}${roomJoinPath(room.code)}`;
    if (canShare) {
      try {
        await navigator.share({ title: 'EX AI', text: T(`Intră în traducătorul EX AI ca să vorbim. Cod: ${formatRoomCode(room.code)}`, `Зайди в переводчик EX AI, чтобы поговорить. Код: ${formatRoomCode(room.code)}`, `Join the EX AI translator so we can talk. Code: ${formatRoomCode(room.code)}`), url });
        return;
      } catch (error) {
        // Closing the share sheet is not a failure; anything else falls back to copying.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch { setCopied(false); }
  };
  const joined = state.data?.joined === true;
  const expired = state.data?.alive === false;
  return <div className="translate-code" data-joined={joined}>
    <small>{T('Codul conversației', 'Код разговора', 'Conversation code')}</small>
    <strong aria-label={T('Cod', 'Код', 'Code')}>{formatRoomCode(room.code)}</strong>
    {!joined && !expired && <>
      {qr && <svg className="translate-code-qr" viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`} role="img" aria-label={T('Pătrat de scanat cu camera telefonului', 'Квадрат для сканирования камерой телефона', 'Square to scan with the phone camera')} shapeRendering="crispEdges"><rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" /><path d={qr.path} fill="#000" /></svg>}
      <ol className="translate-steps">
        <li>{T('Persoana scanează pătratul cu camera telefonului sau deschide în browser ', 'Собеседник сканирует квадрат камерой телефона или открывает в браузере ', 'The other person scans the square with the phone camera or opens in a browser ')}<b>exgame.app/cod</b></li>
        <li>{T('Scrie codul de mai sus și apasă Intră.', 'Вводит код выше и нажимает «Войти».', 'They type the code above and press Join.')}</li>
        <li>{T('Puneți căștile, apoi tu apeși Începe.', 'Наденьте наушники, затем ты нажимаешь «Начать».', 'Both put your headphones on, then you press Start.')}</li>
      </ol>
    </>}
    <p role="status">{joined
      ? <><Check />{T('Persoana s-a conectat. Puneți căștile și apasă Începe.', 'Собеседник подключился. Наденьте наушники и нажми «Начать».', 'The other person has joined. Put your headphones on and press Start.')}</>
      : expired
        ? T('Codul a expirat. Cere unul nou.', 'Код истёк. Запроси новый.', 'The code has expired. Ask for a new one.')
        : T('Aștept persoana…', 'Жду собеседника…', 'Waiting for the other person…')}</p>
    {!joined && !expired && <button type="button" className="exai-voice-switch" onClick={() => void send()}>{copied ? <Check /> : canShare ? <Share2 /> : <Copy />}{copied ? T('Link copiat', 'Ссылка скопирована', 'Link copied') : canShare ? T('Trimite linkul persoanei', 'Отправить ссылку собеседнику', 'Send the link to the person') : T('Copiază linkul cu cod', 'Скопировать ссылку с кодом', 'Copy the link with the code')}</button>}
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
