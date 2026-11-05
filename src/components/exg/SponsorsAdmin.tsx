import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { field } from "./ui";
import { SOCIALS, SOCIAL_LABEL, SocialIcon, useSponsors, useInformationCategories, type Social } from "./Sponsors";
import { SOCIAL_BASE, socialUrl } from "@/lib/sponsor-links";
import { Button } from "@/components/ui/button";
import { Pencil, Save, Trash2, X, Plus } from "lucide-react";

type Form = { id?: string; category_id: string; name: string; role: string; description: string } & Record<Social, string>;
const empty: Form = { category_id: "", name: "", role: "", description: "", tiktok: "", instagram: "", facebook: "", telegram: "", vk: "" };

export function SponsorsAdmin() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const q = useSponsors();
  const categories = useInformationCategories();
  const [categoryForm, setCategoryForm] = useState({ id: "", name: "" });
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [f, setF] = useState<Form>(empty);
  const [busy, setBusy] = useState(false);
  const saveCategory = async () => {
    const name = categoryForm.name.trim();
    if (!name) { toast.error(ru ? "Введите название категории" : "Scrie numele categoriei"); return; }
    setCategoryBusy(true);
    try {
      const result = categoryForm.id
        ? await supabase.from("information_categories").update({ name }).eq("id", categoryForm.id).select().single()
        : await supabase.from("information_categories").insert({ name }).select().single();
      if (result.error) throw result.error;
      setCategoryForm({ id: "", name: "" });
      if (!f.id) setF({ ...f, category_id: result.data.id });
      await categories.refetch();
      toast.success(ru ? "Сохранено" : "Salvat");
    } catch { toast.error(ru ? "Не удалось сохранить категорию" : "Categoria nu a putut fi salvată"); }
    finally { setCategoryBusy(false); }
  };
  const save = async () => {
    if (!f.name.trim()) { toast.error(ru ? "Введите имя" : "Scrie numele"); return; }
    if (!f.category_id) { toast.error(ru ? "Выберите категорию" : "Alege categoria"); return; }
    const invalid = SOCIALS.find((k) => f[k].trim() && !socialUrl(k, f[k]));
    if (invalid) { toast.error(`${SOCIAL_LABEL[invalid]}: ${ru ? "неверное имя аккаунта или ссылка" : "nume de cont sau link invalid"}`); return; }
    setBusy(true);
    const row = { category_id: f.category_id, name: f.name.trim(), role: f.role.trim() || null, description: f.description.trim() || null, ...Object.fromEntries(SOCIALS.map((k) => [k, socialUrl(k, f[k])])) };
    const { error } = f.id ? await supabase.from("sponsors").update(row).eq("id", f.id) : await supabase.from("sponsors").insert(row);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(ru ? "Сохранено" : "Salvat");
    setF({ ...empty, category_id: f.category_id });
    q.refetch();
  };
  return (
    <div className="space-y-4">
      <section className="space-y-3 border-b border-border pb-4">
        <h2 className="text-lg">{ru ? "Категории" : "Categorii"}</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void saveCategory(); }}>
          <input className={field} aria-label={ru ? "Название категории" : "Numele categoriei"} placeholder={ru ? "Название категории" : "Numele categoriei"} value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required />
          <Button size="icon" disabled={categoryBusy} title={ru ? "Сохранить категорию" : "Salvează categoria"} aria-label={ru ? "Сохранить категорию" : "Salvează categoria"}>{categoryForm.id ? <Save /> : <Plus />}</Button>
          {categoryForm.id && <Button type="button" variant="ghost" size="icon" aria-label={ru ? "Отмена" : "Anulează"} onClick={() => setCategoryForm({ id: "", name: "" })}><X /></Button>}
        </form>
        {categories.isError && <p className="text-sm text-destructive">{ru ? "Категории недоступны" : "Categoriile nu sunt disponibile"}</p>}
        {(categories.data ?? []).map((c) => (
          <div key={c.id} className="flex items-center gap-2 border-b border-border py-2 text-sm">
            <span className="min-w-0 flex-1 break-words font-semibold">{c.name}</span>
            <Button variant="ghost" size="icon" title={ru ? "Изменить категорию" : "Editează categoria"} aria-label={`${ru ? "Изменить" : "Editează"} ${c.name}`} onClick={() => setCategoryForm({ id: c.id, name: c.name })}><Pencil /></Button>
            <Button variant="ghost" size="icon" className="text-destructive" title={ru ? "Удалить пустую категорию" : "Șterge categoria goală"} aria-label={`${ru ? "Удалить" : "Șterge"} ${c.name}`} disabled={categoryBusy || q.isPending || q.isError} onClick={async () => {
              if (q.data?.some((entry) => entry.category_id === c.id)) { toast.error(ru ? "Сначала переместите или удалите записи категории" : "Mută sau șterge mai întâi persoanele din categorie"); return; }
              if (!confirm(ru ? "Удалить категорию?" : "Ștergi categoria?")) return;
              setCategoryBusy(true);
              const { error } = await supabase.from("information_categories").delete().eq("id", c.id);
              setCategoryBusy(false);
              if (error) { toast.error(ru ? "Не удалось удалить категорию" : "Categoria nu a putut fi ștearsă"); return; }
              if (f.category_id === c.id) setF({ ...f, category_id: "" });
              if (categoryForm.id === c.id) setCategoryForm({ id: "", name: "" });
              await categories.refetch();
            }}><Trash2 /></Button>
          </div>
        ))}
      </section>
      <div className="glass-card space-y-2 p-4">
        <h2 className="text-lg">{f.id ? (ru ? "Редактировать запись" : "Editează persoana") : ru ? "Новая запись" : "Persoană nouă"}</h2>
        <select className={field} aria-label={ru ? "Категория" : "Categorie"} value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
          <option value="">{ru ? "Выберите категорию" : "Alege categoria"}</option>
          {(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input className={field} aria-label={ru ? "Имя" : "Nume"} placeholder={ru ? "Имя" : "Nume"} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className={field} placeholder={ru ? "Чем занимается (напр. Призы турнира)" : "Ce funcție îndeplinește (ex. Premii turneu)"} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} />
        <textarea className={field} rows={3} placeholder={ru ? "Описание" : "Descriere"} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        {SOCIALS.map((k) => (
          <label key={k} className="flex items-start gap-2">
            <SocialIcon kind={k} className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="mb-1 block text-xs text-muted-foreground">{SOCIAL_BASE[k]}</span>
              <input className={field} aria-label={SOCIAL_LABEL[k]} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={ru ? "@аккаунт или https://…" : "@cont sau https://…"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </span>
          </label>
        ))}
        <div className="flex gap-2">
          <Button size="sm" disabled={busy || categories.isPending || categories.isError} onClick={save}><Save />{ru ? "Сохранить" : "Salvează"}</Button>
          {f.id && <Button variant="ghost" size="icon" aria-label={ru ? "Отмена" : "Anulează"} onClick={() => setF({ ...empty, category_id: f.category_id })}><X /></Button>}
        </div>
      </div>
      {(q.data ?? []).map((s) => (
        <div key={s.id} className="glass-card flex items-center gap-3 p-4 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{s.name}</p>
            <p className="text-xs text-gold">{categories.data?.find((c) => c.id === s.category_id)?.name ?? (ru ? "Другое" : "Altele")}</p>
            {s.role && <p className="text-xs text-muted-foreground">{s.role}</p>}
            <div className="mt-1 flex gap-2 text-muted-foreground">{SOCIALS.filter((k) => s[k]).map((k) => <SocialIcon key={k} kind={k} className="h-4 w-4" />)}</div>
          </div>
          <Button variant="ghost" size="icon" title={ru ? "Изменить" : "Editează"} aria-label={`${ru ? "Изменить" : "Editează"} ${s.name}`} onClick={() => setF({ id: s.id, category_id: s.category_id ?? "", name: s.name, role: s.role ?? "", description: s.description ?? "", ...Object.fromEntries(SOCIALS.map((k) => [k, s[k] ?? ""])) } as Form)}><Pencil /></Button>
          <Button variant="ghost" size="icon" className="text-destructive" title={ru ? "Удалить" : "Șterge"} aria-label={`${ru ? "Удалить" : "Șterge"} ${s.name}`} onClick={async () => {
            if (!confirm(ru ? "Удалить?" : "Ștergi?")) return;
            const { error } = await supabase.from("sponsors").delete().eq("id", s.id);
            error ? toast.error(error.message) : q.refetch();
          }}><Trash2 /></Button>
        </div>
      ))}
    </div>
  );
}
