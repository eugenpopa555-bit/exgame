import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { btnGhost, btnSm, field } from "./ui";
import { SOCIALS, SOCIAL_LABEL, SocialIcon, useSponsors, type Social } from "./Sponsors";
import { SOCIAL_BASE, socialUrl } from "@/lib/sponsor-links";

type Form = { id?: string; name: string; role: string; description: string } & Record<Social, string>;
const empty: Form = { name: "", role: "", description: "", tiktok: "", instagram: "", facebook: "", telegram: "", vk: "" };

export function SponsorsAdmin() {
  const { lang } = useI18n();
  const ru = lang === "ru";
  const q = useSponsors();
  const [f, setF] = useState<Form>(empty);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!f.name.trim()) { toast.error(ru ? "Введите имя" : "Scrie numele"); return; }
    const invalid = SOCIALS.find((k) => f[k].trim() && !socialUrl(k, f[k]));
    if (invalid) { toast.error(`${SOCIAL_LABEL[invalid]}: ${ru ? "неверное имя аккаунта или ссылка" : "nume de cont sau link invalid"}`); return; }
    setBusy(true);
    const row = { name: f.name.trim(), role: f.role.trim() || null, description: f.description.trim() || null, ...Object.fromEntries(SOCIALS.map((k) => [k, socialUrl(k, f[k])])) };
    const { error } = f.id ? await supabase.from("sponsors").update(row).eq("id", f.id) : await supabase.from("sponsors").insert(row);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(ru ? "Сохранено" : "Salvat");
    setF(empty);
    q.refetch();
  };
  return (
    <div className="space-y-4">
      <div className="glass-card space-y-2 p-4">
        <h2 className="text-lg">{f.id ? (ru ? "Редактировать спонсора" : "Editează sponsor") : ru ? "Новый спонсор" : "Sponsor nou"}</h2>
        <input className={field} placeholder={ru ? "Имя спонсора" : "Numele sponsorului"} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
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
          <button className={btnSm} disabled={busy} onClick={save}>{ru ? "Сохранить" : "Salvează"}</button>
          {f.id && <button className={btnGhost} onClick={() => setF(empty)}>{ru ? "Отмена" : "Anulează"}</button>}
        </div>
      </div>
      {(q.data ?? []).map((s) => (
        <div key={s.id} className="glass-card flex items-center gap-3 p-4 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{s.name}</p>
            {s.role && <p className="text-xs text-muted-foreground">{s.role}</p>}
            <div className="mt-1 flex gap-2 text-muted-foreground">{SOCIALS.filter((k) => s[k]).map((k) => <SocialIcon key={k} kind={k} className="h-4 w-4" />)}</div>
          </div>
          <button className={btnGhost} onClick={() => setF({ id: s.id, name: s.name, role: s.role ?? "", description: s.description ?? "", ...Object.fromEntries(SOCIALS.map((k) => [k, s[k] ?? ""])) } as Form)}>{ru ? "Изменить" : "Editează"}</button>
          <button className="text-destructive" onClick={async () => {
            if (!confirm(ru ? "Удалить?" : "Ștergi?")) return;
            const { error } = await supabase.from("sponsors").delete().eq("id", s.id);
            error ? toast.error(error.message) : q.refetch();
          }}>×</button>
        </div>
      ))}
    </div>
  );
}
