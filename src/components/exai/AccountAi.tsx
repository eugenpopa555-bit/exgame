import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { exaiAppStart, exaiMe } from '@/lib/exai-account.functions';
import { APP_AGENT, GOOGLE_PATH } from '@/lib/exai-account';
import face from '@/assets/ex-ai-logo.webp.asset.json';
import { AccountChat } from './AccountChat';
import type { Words } from './GuestAi';
import { EXAI_PRIVACY_PATH, EXAI_TERMS_PATH } from '@/lib/exai-legal';
import { OfflinePanel } from './OfflinePanel';
import { offline } from '@/lib/exai-offline';
import { registerExaiOffline } from '@/lib/exai-offline-register';
import { useExaiLang } from './ExaiLegal';

const PROBLEMS: Record<string, [string, string, string]> = {
  blocked: ['Acest cont nu poate folosi EX AI.', 'Этот аккаунт не может пользоваться EX AI.', 'This account cannot use EX AI.'],
  code: ['Conectarea a expirat. Încearcă din nou.', 'Вход истёк. Попробуй ещё раз.', 'The sign-in expired. Try again.'],
  google: ['Conectarea cu Google nu a reușit. Încearcă din nou.', 'Не удалось войти через Google. Попробуй ещё раз.', 'Google sign-in did not work. Try again.'],
};

/** Google's own mark, unchanged, as its branding rules require. */
function GoogleMark() {
  return <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" /><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" /><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" /><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" /></svg>;
}

/**
 * EX AI for people who sign in with Google: its own accounts, apart from the game. This is the
 * sign-in gate; once signed in, the chat itself is `AccountChat`.
 */
export function AccountAi({ problem }: { problem?: string }) {
  const me = useServerFn(exaiMe), appStart = useServerFn(exaiAppStart);
  const client = useQueryClient();
  const { ui, choice, choose } = useExaiLang();
  const [inApp, setInApp] = useState(false);
  const [online, setOnline] = useState(true);
  const [local, setLocal] = useState(false);
  useEffect(() => {
    const check = () => setOnline(navigator.onLine); check();
    window.addEventListener('online', check); window.addEventListener('offline', check);
    void registerExaiOffline();
    return () => { window.removeEventListener('online', check); window.removeEventListener('offline', check); };
  }, []);
  const T: Words = (ro, ru, en) => (ui === 'ru' ? ru : ui === 'en' ? en : ro);

  useEffect(() => { setInApp(navigator.userAgent.includes(APP_AGENT)); }, []);

  const who = useQuery({ queryKey: ['exai-me'], queryFn: () => me(), enabled: online, staleTime: 60_000, retry: 1 });
  const account = who.data?.account ?? null;
  // Inside the app, the sign-in is tied to this phone before the button can be pressed.
  const proof = useQuery({ queryKey: ['exai-app-proof'], queryFn: () => appStart(), enabled: inApp && who.isSuccess && !account, staleTime: 5 * 60_000, refetchInterval: 5 * 60_000, retry: 2 });

  useEffect(() => {
    const lock = () => { if (who.isSuccess && !account && online) void offline({ op: 'lock' }).catch(() => undefined); };
    lock(); window.addEventListener('exai-offline-ready', lock);
    return () => window.removeEventListener('exai-offline-ready', lock);
  }, [who.isSuccess, account, online]);
  if ((!online && !account) || local) return <OfflinePanel T={T} {...(online ? { onClose: () => setLocal(false) } : {})} />;

  if (who.isPending) return <div className="exai"><p className="exai-note" role="status">{T('Se deschide…', 'Открываю…', 'Opening…')}</p></div>;
  if (who.isError) return <div className="exai guest-ai-closed"><p className="exai-note" role="alert">{T('Nu am putut deschide pagina. Verifică internetul.', 'Не удалось открыть страницу. Проверь интернет.', 'The page could not open. Check your internet connection.')}</p><button type="button" className="exai-new" onClick={() => void who.refetch()}>{T('Încearcă iar', 'Ещё раз', 'Try again')}</button><button type="button" className="exai-new" onClick={() => setLocal(true)}>{T('Salvate offline', 'Сохранено офлайн', 'Saved offline')}</button></div>;

  if (!account) {
    const reason = problem ? PROBLEMS[problem] : undefined;
    return <main className="exai exai-signin" lang={ui}>
      <img src={face.url} alt="EX AI" width={720} height={252} className="exai-face" />
      <h1 className="sr-only">EX AI</h1>
      <p>{T('Conectează-te ca să vorbești cu EX AI și să-ți păstrezi conversațiile.', 'Войди, чтобы говорить с EX AI и сохранять свои чаты.', 'Sign in to talk with EX AI and keep your conversations.')}</p>
      {reason && <p role="alert" className="exai-signin-error">{T(...reason)}</p>}
      {/* A plain address: in the EX AI app it opens in the phone browser, where Google allows sign-in. */}
      {inApp && !proof.data
        ? proof.isError ? <button type="button" className="exai-new" onClick={() => void proof.refetch()}>{T('Încearcă iar', 'Ещё раз', 'Try again')}</button> : <p className="exai-note" role="status">{T('Se pregătește conectarea…', 'Готовлю вход…', 'Preparing sign-in…')}</p>
        : <a className="exai-google" href={`${GOOGLE_PATH}?start=1${inApp && proof.data ? `&app=${proof.data.proof}` : ''}`}><GoogleMark />{T('Continuă cu Google', 'Продолжить с Google', 'Continue with Google')}</a>}
      <small>{T('Continuând, accepți ', 'Продолжая, ты принимаешь ', 'By continuing you accept the ')}<a href={EXAI_TERMS_PATH}>{T('Termenii', 'Условия', 'Terms')}</a>{T(' și ', ' и ', ' and the ')}<a href={EXAI_PRIVACY_PATH}>{T('Politica de confidențialitate', 'Политику конфиденциальности', 'Privacy Policy')}</a>.</small>
    </main>;
  }

  return <AccountChat account={account} ui={ui} lang={choice} onLang={choose} onLeft={() => { client.removeQueries({ queryKey: ['exai-app-proof'] }); void client.invalidateQueries({ queryKey: ['exai-me'] }); }} />;
}
