import { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { verifyAdminCode } from '@/lib/admin-code.functions';
import { LangSwitch } from '@/components/exg/AppFrame';
import { ExaiAdmin } from '@/components/exg/ExaiAdmin';
import { btnSm, field } from '@/components/exg/ui';
import logo from '@/assets/ex-ai-logo.webp.asset.json';

/** The owner's separate admin for EX AI; the game admin stays as it is. Every read and change is checked again on the server. */
export const Route = createFileRoute('/admin_/exai')({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: 'Admin EX AI' }, { name: 'description', content: 'Administrarea EX AI: mesaje primite, conturi și servicii.' }, { name: 'robots', content: 'noindex, nofollow' }, { property: 'og:title', content: 'Admin EX AI' }, { property: 'og:description', content: 'Administrarea EX AI: mesaje primite, conturi și servicii.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: ExaiAdminPage,
});

function ExaiAdminPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { ready, isAdmin, userId } = useAuth();
  const verify = useServerFn(verifyAdminCode);
  const [unlocked, setUnlocked] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  // The same unlock as the game admin: entering the code in either one opens both until the tab closes.
  useEffect(() => setUnlocked(!!userId && sessionStorage.getItem('exg-admin-ok') === userId), [userId]);
  return <div className="mx-auto w-full max-w-3xl px-4 pb-10">
    <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3">
      <Link to="/admin" className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card" aria-label={ru ? 'Назад в админ игры' : 'Înapoi la adminul jocului'}><ArrowLeft className="h-5 w-5" /></Link>
      <span className="flex min-w-0 items-center gap-2"><img src={logo.url} alt="" width={720} height={252} className="h-7 w-auto shrink-0" /><h1 className="truncate text-xl">Admin EX AI</h1></span>
      <LangSwitch />
    </header>
    {!ready ? null : !userId ? <Link to="/auth" search={{ next: '/admin/exai' }} className="glass-card block p-6 text-center text-primary">{ru ? 'Сначала войдите' : 'Conectează-te mai întâi'}</Link>
      : !isAdmin || !unlocked ? <form className="glass-card mx-auto max-w-[320px] space-y-3 p-5 text-center" onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          const reply = await verify({ data: { code } });
          if (reply.ok) { sessionStorage.setItem('exg-admin-ok', userId); setUnlocked(true); }
          else toast.error(reply.error === 'not_admin' ? (ru ? 'Этот аккаунт не админ.' : 'Contul acesta nu e admin.') : ru ? 'Неверный код' : 'Cod greșit');
        } catch { toast.error(ru ? 'Ошибка' : 'Eroare'); } finally { setBusy(false); }
      }}>
        <h2 className="text-xl">{ru ? 'Вход в админ' : 'Intrare în admin'}</h2>
        <input className={`${field} text-center tracking-[0.4em]`} inputMode="numeric" autoFocus maxLength={12} placeholder="••••••" aria-label={ru ? 'Код админа' : 'Codul de admin'} value={code} onChange={(event) => setCode(event.target.value)} />
        <button className={`${btnSm} w-full`} disabled={busy || !code}>{ru ? 'Войти' : 'Intră'}</button>
      </form>
      : <ExaiAdmin />}
  </div>;
}
