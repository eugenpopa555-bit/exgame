import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, KeyRound, Trash2, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { fmtDate } from "@/lib/data";
import { adminAddFfKey, adminDeleteFfKey, adminListFfKeys, adminTestFfKey, adminUseFfKey } from "@/lib/ff-keys.functions";
import { FF_KEY_LIMIT, normalizeFfKey } from "@/lib/ff-keys";
import { ReadFailure } from "@/components/exg/ReadFailure";
import { btnGhost, btnSm, field } from "@/components/exg/ui";

type Probe = { profile: boolean; stats: boolean; guild: boolean | null };

export function FfKeysAdmin() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const client = useQueryClient();
  const list = useServerFn(adminListFfKeys);
  const add = useServerFn(adminAddFfKey);
  const use = useServerFn(adminUseFfKey);
  const del = useServerFn(adminDeleteFfKey);
  const test = useServerFn(adminTestFfKey);
  const q = useQuery({ queryKey: ["admin-ff-keys"], queryFn: () => list() });
  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [probes, setProbes] = useState<Record<string, Probe>>({});
  const refresh = () => client.invalidateQueries({ queryKey: ["admin-ff-keys"] });
  const failed = () => toast.error(ru ? "Не удалось сохранить, попробуйте ещё раз" : "Nu s-a putut salva, încearcă din nou");

  const addKey = useMutation({
    mutationFn: () => add({ data: { label, key } }),
    onSuccess: async (r) => {
      if (!r.ok) {
        toast.error(r.error === "limit" ? (ru ? `Максимум ${FF_KEY_LIMIT} ключей` : `Maximum ${FF_KEY_LIMIT} chei`) : r.error === "duplicate" ? (ru ? "Этот ключ уже сохранён" : "Cheia aceasta este deja salvată") : ru ? "Ключ выглядит неверно" : "Cheia nu pare corectă");
        return;
      }
      setLabel("");
      setKey("");
      await refresh();
      toast.success(ru ? "Ключ сохранён и используется" : "Cheia a fost salvată și este folosită");
    },
    onError: failed,
  });
  const useKey = useMutation({ mutationFn: (id: string) => use({ data: { id } }), onSuccess: refresh, onError: failed });
  const delKey = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: refresh, onError: failed });
  const testKey = useMutation({
    mutationFn: (id: string) => test({ data: { id } }),
    onSuccess: (r, id) => {
      if (r.ok) setProbes((p) => ({ ...p, [id]: { profile: r.profile, stats: r.stats, guild: r.guild } }));
      else toast.error(r.error === "no_account" ? (ru ? "Сначала привяжите свой Free Fire ID в профиле" : "Leagă mai întâi Free Fire ID-ul tău în profil") : ru ? "Ключ не найден" : "Cheia nu a fost găsită");
    },
    onError: () => toast.error(ru ? "Проверка не удалась" : "Verificarea nu a reușit"),
  });
  const busy = addKey.isPending || useKey.isPending || delKey.isPending;
  const keys = q.data?.keys ?? [];
  const secretInUse = !!q.data?.secretSet && keys.length === 0;

  const probeView = (id: string) => {
    const p = probes[id];
    if (!p) return null;
    const row = (name: string, ok: boolean | null) => (
      <span className={`inline-flex items-center gap-1 ${ok ? "text-secondary" : ok === false ? "text-destructive" : "text-muted-foreground"}`}>
        {ok ? <Check className="h-3.5 w-3.5" /> : ok === false ? <X className="h-3.5 w-3.5" /> : "–"} {name}
      </span>
    );
    return (
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs" role="status">
        {row(ru ? "Профиль" : "Profil", p.profile)}
        {row(ru ? "Статистика" : "Statistici", p.profile ? p.stats : null)}
        {row(ru ? "Клан" : "Clan", p.guild)}
      </div>
    );
  };
  const testButton = (id: string) => (
    <button className={btnGhost} disabled={testKey.isPending} onClick={() => testKey.mutate(id)}>
      {testKey.isPending && testKey.variables === id ? "…" : ru ? "Проверить" : "Verifică"}
    </button>
  );

  return (
    <div className="space-y-3">
      <form className="glass-card space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); if (!normalizeFfKey(key)) { toast.error(ru ? "Ключ выглядит неверно" : "Cheia nu pare corectă"); return; } addKey.mutate(); }}>
        <h2 className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5 text-primary" />{ru ? "Новый ключ Free Fire" : "Cheie Free Fire nouă"}</h2>
        <p className="text-xs text-muted-foreground">{ru ? "Новый ключ сразу начинает использоваться. Сохранённый ключ больше не показывается на экране." : "Cheia nouă începe să fie folosită imediat. După salvare, cheia nu mai este afișată pe ecran."}</p>
        <input className={field} aria-label={ru ? "Название" : "Nume"} placeholder={ru ? "Название (напр. Ключ 2)" : "Nume (ex. Cheia 2)"} maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} />
        <input className={field} type="password" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={ru ? "Ключ" : "Cheie"} placeholder={ru ? "Вставьте ключ" : "Lipește cheia"} value={key} onChange={(e) => setKey(e.target.value)} />
        <button type="submit" className={btnSm} disabled={busy || !key.trim()}>{ru ? "Сохранить ключ" : "Salvează cheia"}</button>
      </form>

      {q.isPending ? null : q.isError ? <ReadFailure onRetry={() => q.refetch()} /> : (
        <>
          {keys.map((k) => (
            <div key={k.id} className="glass-card p-4 text-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{k.label}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(k.createdAt, lang)}</p>
                </div>
                {k.inUse
                  ? <span className="shrink-0 rounded-full bg-secondary/20 px-2.5 py-1 text-xs font-semibold text-secondary">{ru ? "Используется" : "În folosință"}</span>
                  : <button className={btnSm} disabled={busy} onClick={() => useKey.mutate(k.id)}>{ru ? "Использовать" : "Folosește"}</button>}
              </div>
              <div className="mt-3 flex items-center gap-2">
                {testButton(k.id)}
                <button className={`${btnGhost} ml-auto inline-flex items-center gap-1 text-destructive`} disabled={busy} aria-label={`${ru ? "Удалить" : "Șterge"} ${k.label}`} onClick={() => { if (confirm(ru ? `Удалить ключ «${k.label}»?` : `Ștergi cheia „${k.label}”?`)) delKey.mutate(k.id); }}>
                  <Trash2 className="h-3.5 w-3.5" />{ru ? "Удалить" : "Șterge"}
                </button>
              </div>
              {probeView(k.id)}
            </div>
          ))}
          {q.data.secretSet && (
            <div className="glass-card p-4 text-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{ru ? "Резервный ключ проекта" : "Cheia de rezervă a proiectului"}</p>
                  <p className="text-xs text-muted-foreground">{ru ? "Используется, когда в списке нет ключей" : "Se folosește când lista de mai sus este goală"}</p>
                </div>
                {secretInUse && <span className="shrink-0 rounded-full bg-secondary/20 px-2.5 py-1 text-xs font-semibold text-secondary">{ru ? "Используется" : "În folosință"}</span>}
              </div>
              <div className="mt-3">{testButton("")}</div>
              {probeView("")}
            </div>
          )}
          {!keys.length && !q.data.secretSet && <p className="glass-card p-4 text-sm text-muted-foreground">{ru ? "Ключей нет: данные Free Fire недоступны." : "Nu există nicio cheie: datele Free Fire nu sunt disponibile."}</p>}
        </>
      )}
    </div>
  );
}
